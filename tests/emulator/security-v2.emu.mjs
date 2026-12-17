/* Security v2 rules + client test against the local Firestore emulator.
   Not part of `npm test` (CI has no emulator). Run:
     FIRESTORE_EMULATOR=127.0.0.1:8080 EMU_PROJECT=demo-thenew node --test tests/emulator/security-v2.emu.mjs
   The emulator must be started with rules whose admin hash is the one for
   the test admin password below (see tests/emulator/README.md). */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  configureSecureRest, detectSecurityMode, computeProofs, proveOnServer, rememberCredential,
  secureSave, secureDelete, fetchPrivateItems, forgetCredential,
} from '../../web/src/security/secure-rest.js';
import { createPasswordFields, hashPwLegacy } from '../../web/src/security/password.js';
import { toFirestoreFields, fromFirestoreFields } from '../../web/src/data/rest-codec.js';

const host = process.env.FIRESTORE_EMULATOR || '127.0.0.1:8080';
const project = process.env.EMU_PROJECT || 'demo-thenew';
const base = `http://${host}/v1`;
const db = `projects/${project}/databases/(default)/documents`;
export const TEST_ADMIN_PW = 'admin-test-pw';

/* Node's fetch doesn't implement the cache option the browser code passes. */
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => { const { cache, ...rest } = o; return realFetch(u, rest); };

configureSecureRest({ projectId: project, apiKey: '', base });

const owner = { Authorization: 'Bearer owner' };
async function ownerSet(path, data){
  const res = await realFetch(`${base}/${db}/${path}`, { method: 'PATCH', headers: { ...owner, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: toFirestoreFields(data) }) });
  assert.ok(res.ok, `owner set ${path}: ${res.status}`);
}
async function ownerGet(path){
  const res = await realFetch(`${base}/${db}/${path}`, { headers: owner });
  if(res.status === 404) return null;
  return fromFirestoreFields((await res.json()).fields || {});
}
async function anonGet(path){ return realFetch(`${base}/${db}/${path}`); }
async function anonCommit(writes){
  return realFetch(`${base}/${db}:commit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) });
}
const name = p => `${db}/${p}`;

let pbkdfFields;
const PW = 'couple-pw-1234';
test('setup: wipe and seed legacy-format data', async () => {
  await realFetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
  pbkdfFields = await createPasswordFields(PW);
  await ownerSet('hallSchedule/s1', { code: 'A1', hall: '제니스홀', datetime: '2027-03-01T11:00', ...pbkdfFields });
  await ownerSet('matchingCodes/m1', { code: 'CODE1', memo: 'hi', pwHash: await hashPwLegacy('legacy-pw') });
  await ownerSet('matchingCodes/m2', { code: 'NOPW', memo: 'no password' });
  await ownerSet('instaShares/i1', { nickname: 'n', instaId: 'someone', createdAt: '2026-12-01', ...pbkdfFields });
  await ownerSet('prepChecklist/c1', { ownerId: 'privy', isPublic: false, items: { dress: '비밀 드레스', hall: '발산' }, ...pbkdfFields });
  await ownerSet('prepChecklist/c2', { ownerId: 'open', isPublic: true, items: { dress: '공개 드레스' }, ...pbkdfFields });
});

test('v2 rules are detected', async () => {
  assert.equal(await detectSecurityMode(), 'v2');
});

test('before migration, an attacker cannot plant a vault or strip a hash on its own', async () => {
  let r = await anonCommit([{ update: { name: name('pwVault/hallSchedule/h/s1'), fields: toFirestoreFields({ pwHash: 'f'.repeat(64) }) } }]);
  assert.equal(r.status, 403, 'vault with a different hash');
  const cur = await ownerGet('hallSchedule/s1');
  const { pwHash, ...rest } = cur;
  r = await anonCommit([{ update: { name: name('hallSchedule/s1'), fields: toFirestoreFields(rest) } }]);
  assert.equal(r.status, 403, 'stripping pwHash without moving it');
});

test('migration moves hashes and private items, keeps everything else', async () => {
  process.env.FIRESTORE_BASE = base; process.env.FIRESTORE_PROJECT = project;
  process.argv.push('--apply');
  const { migrateAll } = await import('../../scripts/migrate-security-v2.mjs');
  const summary = await migrateAll(() => {});
  assert.equal(summary.hallSchedule.migrated, 1);
  assert.equal(summary.matchingCodes.migrated, 1);
  assert.equal(summary.matchingCodes.skip, 1);
  assert.equal(summary.prepChecklist.migrated, 2);
  assert.equal(summary.instaShares.migrated, 1);
  const s1 = await ownerGet('hallSchedule/s1');
  assert.equal(s1.pwHash, undefined);
  assert.equal(s1.pwSalt, pbkdfFields.pwSalt);
  assert.equal(s1.code, 'A1');
  assert.equal((await ownerGet('pwVault/hallSchedule/h/s1')).pwHash, pbkdfFields.pwHash);
  const c1 = await ownerGet('prepChecklist/c1');
  assert.equal(c1.items, undefined, 'private items left the public doc');
  assert.deepEqual((await ownerGet('privateItems/c1')).items, { dress: '비밀 드레스', hall: '발산' });
  const c2 = await ownerGet('prepChecklist/c2');
  assert.deepEqual(c2.items, { dress: '공개 드레스' }, 'public checklist keeps its items');
  /* running it again is a no-op */
  const again = await migrateAll(() => {});
  assert.equal(again.hallSchedule.migrated, undefined);
});

test('public reads no longer expose hashes; vault and private items are unreadable', async () => {
  for(const c of ['hallSchedule', 'matchingCodes', 'prepChecklist', 'instaShares']){
    const res = await anonGet(c);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(!text.includes('pwHash'), `${c} list has no pwHash`);
  }
  assert.ok(!(await (await anonGet('prepChecklist')).text()).includes('비밀 드레스'));
  assert.equal((await anonGet('pwVault/hallSchedule/h/s1')).status, 403);
  assert.equal((await anonGet('privateItems/c1')).status, 403);
  assert.equal((await anonGet('pwProofs/hallSchedule/p/s1')).status, 403);
});

test('wrong password is refused, right password and admin password pass', async () => {
  const item = await ownerGet('hallSchedule/s1');
  let r = await proveOnServer('hallSchedule', 's1', await computeProofs(item, 'wrong'));
  assert.equal(r.denied, true);
  r = await proveOnServer('hallSchedule', 's1', await computeProofs(item, PW));
  assert.equal(r.ok, true);
  r = await proveOnServer('hallSchedule', 's1', await computeProofs(item, TEST_ADMIN_PW));
  assert.equal(r.ok, true);
  const legacy = await ownerGet('matchingCodes/m1');
  assert.equal((await proveOnServer('matchingCodes', 'm1', await computeProofs(legacy, 'legacy-pw'))).ok, true);
  const nopw = await ownerGet('matchingCodes/m2');
  assert.equal((await proveOnServer('matchingCodes', 'm2', await computeProofs(nopw, 'anything'))).denied, true);
  assert.equal((await proveOnServer('matchingCodes', 'm2', await computeProofs(nopw, TEST_ADMIN_PW))).ok, true);
});

test('edit works with a proof and fails without one', async () => {
  const item = await ownerGet('hallSchedule/s1');
  const { pwHash, ...rest } = item;
  let r = await anonCommit([{ update: { name: name('hallSchedule/s1'), fields: toFirestoreFields({ ...rest, memo: 'hacked' }) } }]);
  assert.equal(r.status, 403, 'no proof');
  r = await anonCommit([
    { update: { name: name('pwProofs/hallSchedule/p/s1'), fields: toFirestoreFields({ proof: 'x'.repeat(64), adminProof: 'y' }) }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] },
    { update: { name: name('hallSchedule/s1'), fields: toFirestoreFields({ ...rest, memo: 'hacked' }) } },
  ]);
  assert.equal(r.status, 403, 'bad proof');
  rememberCredential('hallSchedule', 's1', await computeProofs(item, PW));
  await secureSave('hallSchedule', 's1', { ...rest, memo: '수정됨' });
  assert.equal((await ownerGet('hallSchedule/s1')).memo, '수정됨');
  assert.equal(await ownerGet('pwProofs/hallSchedule/p/s1'), null, 'proof cleaned up');
  /* the proof can't be reused by a later request */
  r = await anonCommit([{ update: { name: name('hallSchedule/s1'), fields: toFirestoreFields({ ...rest, memo: 'later' }) } }]);
  assert.equal(r.status, 403);
  /* even with a valid proof, a hash can't be put back in the public doc */
  rememberCredential('hallSchedule', 's1', await computeProofs(item, PW));
  r = await anonCommit([
    { update: { name: name('pwProofs/hallSchedule/p/s1'), fields: toFirestoreFields(await computeProofs(item, PW)) }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] },
    { update: { name: name('hallSchedule/s1'), fields: toFirestoreFields({ ...rest, pwHash: 'a'.repeat(64) }) } },
  ]);
  assert.equal(r.status, 403);
  forgetCredential('hallSchedule', 's1');
});

test('new entries are stored without a public hash and verify afterwards', async () => {
  const fields = await createPasswordFields('new-pw');
  await secureSave('instaShares', 'i2', { nickname: 'new', instaId: 'newid', createdAt: '2026-12-17', ...fields });
  const pub = await ownerGet('instaShares/i2');
  assert.equal(pub.pwHash, undefined);
  assert.equal((await ownerGet('pwVault/instaShares/h/i2')).pwHash, fields.pwHash);
  assert.equal((await proveOnServer('instaShares', 'i2', await computeProofs(pub, 'new-pw'))).ok, true);
  /* an old client that still sends pwHash is refused */
  const r = await anonCommit([{ update: { name: name('instaShares/i3'), fields: toFirestoreFields({ nickname: 'x', ...fields }) } }]);
  assert.equal(r.status, 403);
  /* nobody can create a vault for an entry that already exists */
  const r2 = await anonCommit([{ update: { name: name('pwVault/matchingCodes/h/m2'), fields: toFirestoreFields({ pwHash: 'b'.repeat(64) }) } }]);
  assert.equal(r2.status, 403);
});

test('private checklist: items stay private, open with password, toggle public/private', async () => {
  const fields = await createPasswordFields('ck-pw');
  await secureSave('prepChecklist', 'c3', { ownerId: 'new', isPublic: false, items: { dress: 'secret' }, ...fields });
  const pub = await ownerGet('prepChecklist/c3');
  assert.equal(pub.items, undefined);
  assert.equal((await anonGet('privateItems/c3')).status, 403);
  /* a private checklist can't be created with its items in public */
  const r = await anonCommit([{ update: { name: name('prepChecklist/c4'), fields: toFirestoreFields({ ownerId: 'x', isPublic: false, items: { a: 'b' } }) } }]);
  assert.equal(r.status, 403);
  /* open it */
  assert.equal((await proveOnServer('prepChecklist', 'c3', await computeProofs(pub, 'wrong'))).denied, true);
  assert.equal((await anonGet('privateItems/c3')).status, 403, 'wrong password grants nothing');
  const proofs = await computeProofs(pub, 'ck-pw');
  assert.equal((await proveOnServer('prepChecklist', 'c3', proofs)).ok, true);
  assert.deepEqual(await fetchPrivateItems('c3'), { dress: 'secret' });
  assert.equal((await anonGet('privateItems/c3')).status, 403, 'closed again after reading');
  /* make it public */
  rememberCredential('prepChecklist', 'c3', proofs);
  await secureSave('prepChecklist', 'c3', { ...pub, isPublic: true, items: { dress: 'now public' } });
  assert.deepEqual((await ownerGet('prepChecklist/c3')).items, { dress: 'now public' });
  assert.equal(await ownerGet('privateItems/c3'), null);
  /* and private again */
  rememberCredential('prepChecklist', 'c3', proofs);
  await secureSave('prepChecklist', 'c3', { ...pub, isPublic: false, items: { dress: 'private again' } });
  assert.equal((await ownerGet('prepChecklist/c3')).items, undefined);
  assert.deepEqual((await ownerGet('privateItems/c3')).items, { dress: 'private again' });
  /* migrated checklist opens too */
  const c1 = await ownerGet('prepChecklist/c1');
  assert.equal((await proveOnServer('prepChecklist', 'c1', await computeProofs(c1, PW))).ok, true);
  assert.deepEqual(await fetchPrivateItems('c1'), { dress: '비밀 드레스', hall: '발산' });
});

test('delete needs the password and removes the vault and private items', async () => {
  let r = await anonCommit([{ delete: name('prepChecklist/c3') }]);
  assert.equal(r.status, 403);
  r = await anonCommit([{ delete: name('pwVault/prepChecklist/h/c3') }]);
  assert.equal(r.status, 403, 'vault stays while the entry exists');
  await assert.rejects(secureDelete('prepChecklist', 'c3'), /password-required/);
  const pub = await ownerGet('prepChecklist/c3');
  rememberCredential('prepChecklist', 'c3', await computeProofs(pub, 'ck-pw'));
  await secureDelete('prepChecklist', 'c3');
  assert.equal(await ownerGet('prepChecklist/c3'), null);
  assert.equal(await ownerGet('pwVault/prepChecklist/h/c3'), null);
  assert.equal(await ownerGet('privateItems/c3'), null);
  /* admin can delete an entry with no password */
  const m2 = await ownerGet('matchingCodes/m2');
  rememberCredential('matchingCodes', 'm2', await computeProofs(m2, TEST_ADMIN_PW));
  await secureDelete('matchingCodes', 'm2');
  assert.equal(await ownerGet('matchingCodes/m2'), null);
});

test('collections outside the list stay closed', async () => {
  const r = await anonCommit([{ update: { name: name('randomStuff/x'), fields: toFirestoreFields({ a: 1 }) } }]);
  assert.equal(r.status, 403);
  assert.equal((await anonGet('randomStuff/x')).status, 403);
  assert.equal((await anonGet('meta/x')).status, 404);
});

/* 체험단 모음 (trialCampaigns): 누구나 형식에 맞게 추가, 수정·삭제는 관리자만 */
const TRIAL = { category: '아이폰스냅', name: '테스트스냅', summary: '무료 촬영', link: 'https://www.threads.com/@x/post/abc', collectedAt: '2026-12-17', createdAt: '2026-12-17T00:00:00.000Z', addedBy: '뮤즈', source: 'threads' };

test('trialCampaigns: anyone can read and add a well-formed item', async () => {
  await secureSave('trialCampaigns', 't1', TRIAL);
  const got = await ownerGet('trialCampaigns/t1');
  assert.equal(got.name, '테스트스냅');
  const res = await anonGet('trialCampaigns/t1');
  assert.equal(res.status, 200);
  const list = await realFetch(`${base}/${db}/trialCampaigns`);
  assert.equal(list.status, 200);
});

test('trialCampaigns: malformed items are refused', async () => {
  const bad = [
    { ...TRIAL, link: 'javascript:alert(1)' },
    { ...TRIAL, link: 'http://insecure.example' },
    { ...TRIAL, name: '' },
    { ...TRIAL, category: 'x'.repeat(21) },
    { ...TRIAL, deadline: '내일' },
    { ...TRIAL, pwHash: 'a'.repeat(64) },
    { ...TRIAL, extra: 'nope' },
  ];
  for(const [i, data] of bad.entries()){
    const r = await anonCommit([{ update: { name: name(`trialCampaigns/bad${i}`), fields: toFirestoreFields(data) }, currentDocument: { exists: false } }]);
    assert.equal(r.status, 403, `bad item ${i} should be refused`);
  }
});

test('trialCampaigns: edit and delete need the admin password', async () => {
  let r = await anonCommit([{ update: { name: name('trialCampaigns/t1'), fields: toFirestoreFields({ ...TRIAL, name: 'hacked' }) } }]);
  assert.equal(r.status, 403, 'edit without proof');
  r = await anonCommit([{ delete: name('trialCampaigns/t1') }]);
  assert.equal(r.status, 403, 'delete without proof');
  const wrong = await computeProofs({}, 'not-admin');
  assert.equal((await proveOnServer('trialCampaigns', 't1', wrong)).denied, true);
  const admin = await computeProofs({}, TEST_ADMIN_PW);
  assert.equal((await proveOnServer('trialCampaigns', 't1', admin)).ok, true);
  rememberCredential('trialCampaigns', 't1', admin);
  await secureSave('trialCampaigns', 't1', { ...TRIAL, summary: '마감' });
  assert.equal((await ownerGet('trialCampaigns/t1')).summary, '마감');
  rememberCredential('trialCampaigns', 't1', admin);
  await secureDelete('trialCampaigns', 't1');
  assert.equal(await ownerGet('trialCampaigns/t1'), null);
});

test('trialCampaigns: no vault can be planted for it', async () => {
  await secureSave('trialCampaigns', 't2', TRIAL);
  const r = await anonCommit([{ update: { name: name('pwVault/trialCampaigns/h/t2'), fields: toFirestoreFields({ pwHash: 'c'.repeat(64) }) } }]);
  assert.equal(r.status, 403);
});
