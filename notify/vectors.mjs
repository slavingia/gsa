import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { b64u, canonical, contextOf, digest, importBoxKey, makeBoxKey, makeSigningKey, noteDigest, roomContext, seal, sealFile, signNote } from './envelope.mjs';

export const PATH = fileURLToPath(new URL('../expo/src/notify/vectors.json', import.meta.url));

const { subtle } = globalThis.crypto;
const text = new TextEncoder();

export async function make() {
  const [to, once] = [await makeBoxKey(), await makeBoxKey()];
  const pen = await makeSigningKey();
  const toPrivate = to.privateJwk;
  const oncePrivate = once.privateJwk;
  const strip = ({ kty, crv, x, y, d }) => ({ kty, crv, x, y, d });
  const context = roomContext({ room: 'room_AAAAAAAAAAAAAAAAAAAAAA', to: 'agency:utah-dws', from: 'agency:irs' });
  const note = { v: 1, room: 'room_AAAAAAAAAAAAAAAAAAAAAA', id: 'AAECAwQFBgcICQoLDA0ODw', kind: 'statement', from: 'agency:irs', at: '2026-12-16T12:00:00.000Z', template: 'income', fields: { tax_year: '2025', amount: '$41,200 to $41,299', for: 'utah-dws', program: 'Medicaid review', expires: '2027-03-31', basis: 'Wages employers reported for you' }, text: 'Año 2025 — “income”' };
  const signedNote = await signNote(note, pen.privateJwk);
  const salt = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
  const iv = Uint8Array.from({ length: 12 }, (_, i) => 255 - i);
  const envelope = await seal({ body: signedNote, context, deviceJwk: to.jwk, signingJwk: pen.privateJwk, fixed: { once: strip(oncePrivate), salt, iv } });
  const secret = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('jwk', once.jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, await importBoxKey(to.privateJwk), 256));
  const material = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const key = new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: text.encode(contextOf(context)) }, material, 256));
  const plain = text.encode('%PDF-1.4 test vector, not a document\n');
  const lock = { key: Uint8Array.from({ length: 32 }, (_, i) => (i * 7) % 256), iv: Uint8Array.from({ length: 12 }, (_, i) => i * 3) };
  const file = await sealFile(plain, lock);
  return {
    about: 'Test vectors for the message envelope. Every key here was made for this file and protects nothing.',
    keys: { recipient: strip(toPrivate), once: strip(oncePrivate), signer: strip(pen.privateJwk) },
    envelope: { context, salt: b64u(salt), iv: b64u(iv), secret: b64u(secret), key: b64u(key), sealed: envelope, body: signedNote },
    note: { canonical: canonical(note), signed: signedNote, digest: await noteDigest(signedNote) },
    file: { plain: b64u(plain), key: b64u(lock.key), iv: b64u(lock.iv), ct: b64u(file.ct), sha256: file.sha256, size: file.size },
    digest: { of: 'abc', sha256: await digest('abc') },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) make().then((made) => writeFileSync(PATH, `${JSON.stringify(made, null, 2)}\n`));
