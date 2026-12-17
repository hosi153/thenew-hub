/* Security v2 data migration (run once, AFTER the v2 rules are published).
   For every entry that still has pwHash in its public document:
     - copy pwHash to pwVault/{collection}/h/{id}
     - for private checklists, copy items to privateItems/{id}
     - rewrite the public document without pwHash (and without private items)
   all in one batch per document, with an updateTime precondition so an edit
   made in the meantime is never overwritten. The v2 rules only allow this
   exact move (nothing new can be written this way).

   Usage:
     node scripts/migrate-security-v2.mjs --dry-run
     node scripts/migrate-security-v2.mjs --apply
   Env: FIRESTORE_BASE (default https://firestore.googleapis.com/v1),
        FIRESTORE_PROJECT (default thenew-hub), FIRESTORE_KEY (web API key). */
import { fromFirestoreFields } from '../web/src/data/rest-codec.js';

const base = process.env.FIRESTORE_BASE || 'https://firestore.googleapis.com/v1';
const project = process.env.FIRESTORE_PROJECT || 'thenew-hub';
const key = process.env.FIRESTORE_KEY || '';
const apply = process.argv.includes('--apply');
const db = `projects/${project}/databases/(default)/documents`;
const q = (sep) => key ? `${sep}key=${encodeURIComponent(key)}` : '';
const COLLECTIONS = ['hallSchedule', 'matchingCodes', 'prepChecklist', 'instaShares'];

async function listRaw(collection){
  const docs = [];
  let pageToken = '';
  do{
    const params = new URLSearchParams({ pageSize: '300' });
    if(key) params.set('key', key);
    if(pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${base}/${db}/${collection}?${params}`);
    if(!res.ok) throw new Error(`list ${collection}: ${res.status} ${await res.text()}`);
    const json = await res.json();
    docs.push(...(json.documents || []));
    pageToken = json.nextPageToken || '';
  }while(pageToken);
  return docs;
}

export async function migrateDoc(collection, raw){
  const id = raw.name.split('/').pop();
  const data = fromFirestoreFields(raw.fields || {});
  const hasHash = typeof data.pwHash === 'string' && data.pwHash.length > 0;
  const privateChecklist = collection === 'prepChecklist' && data.isPublic !== true && 'items' in data;
  if(!hasHash && !privateChecklist) return { id, action: 'skip' };
  const writes = [];
  if(hasHash) writes.push({ update: { name: `${db}/pwVault/${collection}/h/${id}`, fields: { pwHash: raw.fields.pwHash } }, currentDocument: { exists: false } });
  if(privateChecklist){
    writes.push({ update: { name: `${db}/privateItems/${id}`, fields: { items: raw.fields.items } }, currentDocument: { exists: false } });
  }
  /* Keep the original field encodings for everything we don't touch. */
  const fields = { ...(raw.fields || {}) };
  delete fields.pwHash;
  if(privateChecklist) delete fields.items;
  writes.push({ update: { name: raw.name, fields }, currentDocument: { updateTime: raw.updateTime } });
  if(!apply) return { id, action: 'would-migrate', hash: hasHash, items: privateChecklist };
  const res = await fetch(`${base}/${db}:commit${q('?')}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }),
  });
  if(!res.ok) return { id, action: 'failed', status: res.status, error: (await res.text()).slice(0, 200) };
  return { id, action: 'migrated', hash: hasHash, items: privateChecklist };
}

export async function migrateAll(log = console.log){
  const summary = {};
  for(const collection of COLLECTIONS){
    const docs = await listRaw(collection);
    const counts = { total: docs.length };
    for(const raw of docs){
      const r = await migrateDoc(collection, raw);
      counts[r.action] = (counts[r.action] || 0) + 1;
      if(r.action === 'failed') log(`FAILED ${collection}/${r.id}: ${r.status} ${r.error}`);
    }
    summary[collection] = counts;
    log(collection, JSON.stringify(counts));
  }
  return summary;
}

if(import.meta.url === `file://${process.argv[1]}`){
  migrateAll().catch(e=>{ console.error(e); process.exit(1); });
}
