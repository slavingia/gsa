// HPKE and JWE against the worked examples in RFC 9180 and OpenID4VP 1.0, and round trips through both.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex } from '../chip/bytes';
import { b64u, fromUtf8, unb64u, utf8 } from './b64';
import { hpkeOpen, hpkeSeal } from './hpke';
import { jweDecrypt, jweEncrypt } from './jwe';
import { fromJwk, newKeyPair } from './keys';
import { thumbprint } from './openid4vp';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

// RFC 9180, A.3.1: DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-128-GCM, base mode, sequence number 0.
const A31 = {
  info: unhex('4f6465206f6e2061204772656369616e2055726e'),
  pkEm: unhex('04a92719c6195d5085104f469a8b9814d5838ff72b60501e2c4466e5e67b325ac98536d7b61a1af4b78e5b7f951c0900be863c403ce65c9bfcb9382657222d18c4'),
  skEm: unhex('4995788ef4b9d6132b249ce59a77281493eb39af373d236a1fe415cb0c2d7beb'),
  pkRm: unhex('04fe8c19ce0905191ebc298a9245792531f26f0cece2460639e8bc39cb7f706a826a779b4cf969b8a0e539c7f62fb3d30ad6aa8f80e30f1d128aafd68a2ce72ea0'),
  skRm: unhex('f3ce7fdae57e1a310d87f1ebbde6f328be0a99cdbcadf4d6589cf29de4b8ffd2'),
  pt: unhex('4265617574792069732074727574682c20747275746820626561757479'),
  aad: unhex('436f756e742d30'),
  ct: '5ad590bb8baa577f8619db35a36311226a896e7342a6d836d8b7bcd2f20b6c7f9076ac232e3ab2523f39513434',
};

test('HPKE seals the RFC 9180 test vector byte for byte', () => {
  const { enc, cipherText } = hpkeSeal(A31.pkRm, A31.info, A31.aad, A31.pt, { secret: A31.skEm, publicKey: A31.pkEm });
  assert.equal(hex(enc), hex(A31.pkEm));
  assert.equal(hex(cipherText), A31.ct);
});

test('HPKE opens the RFC 9180 test vector', () => {
  const pt = hpkeOpen({ secret: A31.skRm, publicKey: A31.pkRm }, A31.pkEm, A31.info, A31.aad, unhex(A31.ct));
  assert.equal(hex(pt), hex(A31.pt));
});

test('HPKE round trip, and a changed info or ciphertext does not open', () => {
  const page = newKeyPair();
  const info = utf8('session transcript');
  const sealed = hpkeSeal(page.publicKey, info, new Uint8Array(), utf8('device response'));
  assert.equal(fromUtf8(hpkeOpen(page, sealed.enc, info, new Uint8Array(), sealed.cipherText)), 'device response');
  assert.throws(() => hpkeOpen(page, sealed.enc, utf8('another transcript'), new Uint8Array(), sealed.cipherText));
  const bent = sealed.cipherText.slice();
  bent[0] ^= 1;
  assert.throws(() => hpkeOpen(page, sealed.enc, info, new Uint8Array(), bent));
});

// OpenID4VP 1.0, section 8.3: the encrypted response example and the key that opens it.
const VERIFIER = { kty: 'EC', crv: 'P-256', x: 'YO4epjifD-KWeq1sL2tNmm36BhXnkJ0He-WqMYrp9Fk', y: 'Hekpm0zfK7C-YccH5iBjcIXgf6YdUvNUac_0At55Okk', d: 'Et-3ce0omz8_TuZ96Df9lp0GAaaDoUnDe6X-CRO7Aww' };
const RESPONSE = `eyJhbGciOiJFQ0RILUVTIiwiZW5jIjoiQTEyOEdDTSIsImtpZCI6ImFjIiwiZXBrIjp7Imt
    0eSI6IkVDIiwieCI6Im5ubVZwbTNWM2piaGNhZlFhUkJrU1ZOSGx3Wkh3dC05ck9wSnVmeVlJdWsiLCJ5I
    joicjRmakRxd0p5czlxVU9QLV9iM21SNVNaRy0tQ3dPMm1pYzVWU05UWU45ZyIsImNydiI6IlAtMjU2In1
    9..uAYcHRUSSn2X0WPX.yVzlGSYG4qbg0bq18JcUiDRw56yVnbKR8E7S7YlEtzT00RqE3Pw5oTpUG3hdLN
    4taHZ9gC1kwak8JOnJgQ.1wR024_3-qtAlx1oFIUpQQ`;

test('JWE opens the OpenID4VP 1.0 encrypted response example', () => {
  const { header, payload } = jweDecrypt({ secret: unb64u(VERIFIER.d), publicKey: fromJwk(VERIFIER) }, RESPONSE);
  assert.equal(header.alg, 'ECDH-ES');
  assert.equal(header.enc, 'A128GCM');
  assert.equal(header.kid, 'ac');
  assert.deepEqual(payload, { vp_token: { example_credential_id: ['eyJhb...YMetA'] } });
});

test('JWE round trip in A128GCM and A256GCM, and a changed header does not open', () => {
  const page = newKeyPair();
  for (const enc of ['A128GCM', 'A256GCM']) {
    const compact = jweEncrypt(page.publicKey, { vp_token: { mdl: ['abc'] } }, { kid: '1', enc });
    assert.deepEqual(jweDecrypt(page, compact).payload, { vp_token: { mdl: ['abc'] } });
    const [h, ...rest] = compact.split('.');
    const header = JSON.parse(fromUtf8(unb64u(h)));
    const forged = [b64u(utf8(JSON.stringify({ ...header, kid: '2' }))), ...rest].join('.');
    assert.throws(() => jweDecrypt(page, forged));
  }
});

test('JWK thumbprint matches the OpenID4VP 1.0 handover example', () => {
  const jwk = { kty: 'EC' as const, crv: 'P-256' as const, x: 'DxiH5Q4Yx3UrukE2lWCErq8N8bqC9CHLLrAwLz5BmE0', y: 'XtLM4-3h5o3HUH0MHVJV0kyq0iBlrBwlh8qEDMZ4-Pc' };
  assert.equal(hex(thumbprint(jwk)), '4283ec927ae0f208daaa2d026a814f2b22dca52cf85ffa8f3f8626c6bd669047');
});

test('base64url round trips every length', () => {
  for (let n = 0; n < 40; n++) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 0xff);
    assert.equal(hex(unb64u(b64u(b))), hex(b));
    assert.equal(b64u(b), Buffer.from(b).toString('base64url'));
  }
});
