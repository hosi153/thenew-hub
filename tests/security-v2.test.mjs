// Security v2 (2026-12-17): password hashes and private checklist items stay
// out of public documents. The full rules/client behaviour is tested against
// the Firestore emulator in tests/emulator/security-v2.emu.mjs; these checks
// run in CI without it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { splitForStorage, computeProofs } from '../web/src/security/secure-rest.js';
import { createPasswordFields, derivePwHash, hashPwLegacy, ADMIN_PW_SALT } from '../web/src/security/password.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('public part of a document never carries the hash', () => {
  const { publicData, pwHash } = splitForStorage('hallSchedule', { code: 'A', pwHash: 'h', pwSalt: 's' });
  assert.equal(pwHash, 'h');
  assert.deepEqual(publicData, { code: 'A', pwSalt: 's' });
});

test('private checklist items are split out, public ones stay', () => {
  const priv = splitForStorage('prepChecklist', { ownerId: 'a', isPublic: false, items: { dress: 'x' } });
  assert.equal('items' in priv.publicData, false);
  assert.deepEqual(priv.privateItems, { dress: 'x' });
  const pub = splitForStorage('prepChecklist', { ownerId: 'a', isPublic: true, items: { dress: 'x' } });
  assert.deepEqual(pub.publicData.items, { dress: 'x' });
  assert.equal(pub.privateItems, null);
});

test('proofs match what the vault stores for new, legacy and admin passwords', async () => {
  const fields = await createPasswordFields('pw-1');
  const p = await computeProofs({ pwSalt: fields.pwSalt, pwIterations: fields.pwIterations, pwVersion: 2 }, 'pw-1');
  assert.equal(p.proof, fields.pwHash);
  assert.equal(p.adminProof, await derivePwHash('pw-1', ADMIN_PW_SALT));
  const legacy = await computeProofs({}, 'old');
  assert.equal(legacy.proof, await hashPwLegacy('old'));
});

test('committed rules keep the admin hash out of the repository', () => {
  const rules = read('firestore.rules');
  assert.match(rules, /ADMIN_HASH_PLACEHOLDER/);
  assert.doesNotMatch(rules, /'[0-9a-f]{64}'/);
  assert.match(rules, /match \/pwVault\/\{c\}\/h\/\{id\}[\s\S]*?allow read: if false;/);
  assert.match(rules, /match \/privateItems\/\{id\}[\s\S]*?allow list: if false;/);
});

test('every password check names its collection so the server can verify it', () => {
  const dir = new URL('../web/src/features/', import.meta.url);
  for(const feature of readdirSync(dir)){
    let src;
    try{ src = readFileSync(new URL(`${feature}/view.js`, dir), 'utf8'); }catch{ continue; }
    for(const m of src.matchAll(/await verify\(([^)]*)\)/g)){
      assert.match(m[1], /,\s*'(hallSchedule|matchingCodes|prepChecklist|instaShares|trialCampaigns)'/, `${feature}: verify(${m[1]})`);
    }
  }
});

test('writes switch to the secure path when the v2 rules are live', () => {
  const repo = read('web/src/data/collection-repository.js');
  assert.match(repo, /secureSave\(collectionName, id, data\)/);
  assert.match(repo, /secureDelete\(collectionName, id\)/);
});

test('accent is sage green, with dark text on accent buttons in dark mode', () => {
  const css = read('web/src/style.css');
  assert.match(css, /--accent:#3F7357;/);
  assert.match(css, /\[data-theme="dark"\]\{[\s\S]*?--accent:#8FC4A6;[\s\S]*?--on-accent:#0F1A14;/);
  assert.doesNotMatch(css, /var\(--accent-deep\)\);\s*\n\s*color:#fff/);
  assert.match(css, /\.hall-tag\.hall-renove\{/);
});
