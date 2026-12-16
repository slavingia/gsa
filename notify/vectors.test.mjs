import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { b64u, canonical, digest, importBoxKey, noteDigest, open, openFile, publicJwk, seal, sealFile, unb64u, verifyNote } from './envelope.mjs';
import { PATH } from './vectors.mjs';

const v = JSON.parse(readFileSync(PATH, 'utf8'));
const signer = publicJwk(v.keys.signer);

test('the service reads the checked-in vectors byte for byte', async () => {
  const { context, sealed, body } = v.envelope;
  const privateKey = await importBoxKey(v.keys.recipient);
  assert.equal(await digest(v.digest.of), v.digest.sha256);
  assert.equal(canonical(v.note.signed.note), v.note.canonical);
  assert.equal(await verifyNote(v.note.signed, signer), true);
  assert.equal(await noteDigest(v.note.signed), v.note.digest);
  assert.deepEqual(await open({ envelope: sealed, context, privateKey, agencyJwk: signer }), body);
  const again = await seal({ body, context, deviceJwk: publicJwk(v.keys.recipient), signingJwk: v.keys.signer, fixed: { once: v.keys.once, salt: unb64u(v.envelope.salt), iv: unb64u(v.envelope.iv) } });
  assert.deepEqual([again.epk, again.salt, again.iv, again.ct], [sealed.epk, sealed.salt, sealed.iv, sealed.ct]);
  const file = await sealFile(unb64u(v.file.plain), { key: unb64u(v.file.key), iv: unb64u(v.file.iv) });
  assert.deepEqual([b64u(file.ct), file.sha256, file.size], [v.file.ct, v.file.sha256, v.file.size]);
  assert.equal(b64u(await openFile({ lock: { key: v.file.key, iv: v.file.iv }, size: v.file.size, sha256: v.file.sha256 }, unb64u(v.file.ct))), v.file.plain);
});
