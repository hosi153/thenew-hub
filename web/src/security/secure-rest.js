/* ============ SECURITY v2: PASSWORD PROOFS OVER FIRESTORE REST ============
   Before v2 every entry's password hash sat in its public document and the
   browser compared it locally, so anyone could download every hash (and the
   private checklists' contents). In v2:
     - the hash lives in pwVault/{collection}/h/{id}, which nobody can read;
     - to edit or delete, the browser writes a "proof" (the hash it computed
       from the typed password) to pwProofs/{collection}/p/{id} in the SAME
       batch as the change. The rules only accept the proof when it equals the
       vault hash (or the admin hash), and only accept the change when that
       proof was written in this very batch;
     - private checklist items live in privateItems/{id}, readable only right
       after a valid proof was written.
   This module has no Firebase SDK dependency so it can be tested in Node
   against the Firestore emulator. */
import { classifyRestError, fromFirestoreFields, toFirestoreFields, withAbortTimeout } from '../data/rest-codec.js';
import { ADMIN_PW_SALT, PW_ITERATIONS, derivePwHash, hashPwLegacy } from './password.js';

let config = { projectId: '', apiKey: '', base: 'https://firestore.googleapis.com/v1' };
export function configureSecureRest(next){
  config = { ...config, ...next };
  securityMode = null;
  credentials.clear();
}

const WRITE_MS = 9000;
const PROBE_MS = 5000;
const CREDENTIAL_TTL_MS = 30 * 60 * 1000;

const dbPath = () => `projects/${config.projectId}/databases/(default)/documents`;
const keyParam = (sep='?') => config.apiKey ? `${sep}key=${encodeURIComponent(config.apiKey)}` : '';
const docName = (collection, id) => `${dbPath()}/${collection}/${id}`;
const vaultName = (collection, id) => `${dbPath()}/pwVault/${collection}/h/${id}`;
const proofName = (collection, id) => `${dbPath()}/pwProofs/${collection}/p/${id}`;
const privateName = id => `${dbPath()}/privateItems/${id}`;
const url = name => `${config.base}/${name}`;

async function request(method, name, body, ms=WRITE_MS){
  const { signal, clear } = withAbortTimeout(ms);
  try{
    const res = await fetch(url(name) + keyParam(name.includes('?') ? '&' : '?'), {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
      cache: 'no-store',
    });
    return res;
  }finally{ clear(); }
}

async function commit(writes){
  const res = await request('POST', `${dbPath()}:commit`, { writes });
  if(!res.ok){
    const text = await res.text().catch(()=> '');
    throw classifyRestError(res.status, text);
  }
}

/* ---- which rules are live? ----
   v2 rules allow reading securityMode/* (the document doesn't need to exist,
   so a v2 server answers 404); the old rules deny it (403). Cached once a
   definite answer comes back. */
let securityMode = null;
export async function detectSecurityMode(){
  if(securityMode) return securityMode;
  try{
    const res = await request('GET', `${dbPath()}/securityMode/v2`, null, PROBE_MS);
    if(res.status === 404 || res.ok) securityMode = 'v2';
    else if(res.status === 403) securityMode = 'legacy';
    else return 'unknown';
    return securityMode;
  }catch(e){
    return 'unknown';
  }
}

/* ---- proofs kept for the rest of the edit (never the password itself) ---- */
const credentials = new Map();
const credKey = (collection, id) => `${collection}/${id}`;
export function rememberCredential(collection, id, proofs){
  credentials.set(credKey(collection, id), { ...proofs, at: Date.now() });
}
export function getCredential(collection, id){
  const cred = credentials.get(credKey(collection, id));
  if(!cred) return null;
  if(Date.now() - cred.at > CREDENTIAL_TTL_MS){ credentials.delete(credKey(collection, id)); return null; }
  return cred;
}
export function forgetCredential(collection, id){ credentials.delete(credKey(collection, id)); }

export async function computeProofs(item, password){
  const proof = (item && item.pwVersion === 2 && item.pwSalt)
    ? await derivePwHash(password, item.pwSalt, item.pwIterations || PW_ITERATIONS)
    : await hashPwLegacy(password);
  const adminProof = await derivePwHash(password, ADMIN_PW_SALT);
  return { proof, adminProof };
}

function proofWrite(collection, id, proofs){
  return {
    update: { name: proofName(collection, id), fields: toFirestoreFields({ proof: proofs.proof, adminProof: proofs.adminProof }) },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
  };
}

async function clearProof(collection, id){
  try{ await request('DELETE', proofName(collection, id), null, 4000); }catch(e){ /* best effort */ }
}

/* Checks the password with the server by writing only the proof.
   Returns {ok:true} | {ok:false, denied:true} (wrong password) | {ok:false, error}. */
export async function proveOnServer(collection, id, proofs){
  try{
    await commit([proofWrite(collection, id, proofs)]);
    return { ok: true };
  }catch(e){
    if(e && e.code === 'permission-denied') return { ok: false, denied: true };
    return { ok: false, error: (e && e.message) || String(e), code: e && e.code };
  }
}

/* Reads a private checklist's items. Call right after proveOnServer()
   succeeded (the rules allow the read for two minutes after a proof).
   Returns the items map, or null if this checklist has none stored. */
export async function fetchPrivateItems(id){
  const res = await request('GET', privateName(id), null, WRITE_MS);
  if(res.status === 404){ await clearProof('prepChecklist', id); return null; }
  if(!res.ok){ const text = await res.text().catch(()=> ''); throw classifyRestError(res.status, text); }
  const json = await res.json();
  await clearProof('prepChecklist', id);
  const data = fromFirestoreFields(json.fields || {});
  return data.items || {};
}

/* Splits a feature's full document into what may be public and what must
   stay private, the way the v2 rules expect. */
export function splitForStorage(collection, data){
  const { pwHash, ...publicData } = data || {};
  let privateItems;  /* undefined: nothing to do, null: delete, object: store */
  if(collection === 'prepChecklist'){
    if(publicData.isPublic === true){
      privateItems = null;
    }else{
      privateItems = publicData.items || {};
      delete publicData.items;
    }
  }
  return { pwHash, publicData, privateItems };
}

/* Collections whose entries carry no password of their own: anyone may add
   one (the rules check its shape), and only the admin password can edit or
   delete it. They have no vault document. */
export const ADMIN_ONLY_COLLECTIONS = new Set(['trialCampaigns']);

/* Create (no credential for this id) or update (credential from verify()). */
export async function secureSave(collection, id, data){
  const cred = getCredential(collection, id);
  const { pwHash, publicData, privateItems } = splitForStorage(collection, data);
  if(!cred && !pwHash && !ADMIN_ONLY_COLLECTIONS.has(collection)){
    /* Every new entry carries password fields, so this is an edit whose
       password check has expired (or never happened). */
    const err = new Error('password-required');
    err.code = 'permission-denied';
    throw err;
  }
  const writes = [];
  if(cred){
    writes.push(proofWrite(collection, id, cred));
    writes.push({ update: { name: docName(collection, id), fields: toFirestoreFields(publicData) } });
    if(collection === 'prepChecklist'){
      if(privateItems === null) writes.push({ delete: privateName(id) });
      else writes.push({ update: { name: privateName(id), fields: toFirestoreFields({ items: privateItems }) } });
    }
  }else{
    writes.push({ update: { name: docName(collection, id), fields: toFirestoreFields(publicData) }, currentDocument: { exists: false } });
    if(pwHash) writes.push({ update: { name: vaultName(collection, id), fields: toFirestoreFields({ pwHash }) }, currentDocument: { exists: false } });
    if(collection === 'prepChecklist' && privateItems){
      writes.push({ update: { name: privateName(id), fields: toFirestoreFields({ items: privateItems }) }, currentDocument: { exists: false } });
    }
  }
  await commit(writes);
  if(cred){
    await clearProof(collection, id);
    forgetCredential(collection, id);
  }
}

export async function secureDelete(collection, id){
  const cred = getCredential(collection, id);
  if(!cred){
    const err = new Error('password-required');
    err.code = 'permission-denied';
    throw err;
  }
  const writes = [
    proofWrite(collection, id, cred),
    { delete: docName(collection, id) },
  ];
  if(!ADMIN_ONLY_COLLECTIONS.has(collection)) writes.push({ delete: vaultName(collection, id) });
  if(collection === 'prepChecklist') writes.push({ delete: privateName(id) });
  await commit(writes);
  await clearProof(collection, id);
  forgetCredential(collection, id);
}
