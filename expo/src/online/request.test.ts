// Requests for each use, and the SessionTranscript each protocol builds, against the examples in the specs.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sha256 } from '@noble/hashes/sha2.js';

import { MDL_DOCTYPE, MDL_NAMESPACE } from '../mdoc/types';
import * as annexC from './annexc';
import { b64u, unb64u } from './b64';
import { cbor, field, uncbor } from './cbor';
import * as openid4vp from './openid4vp';
import { itemsFor, USES } from './uses';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

test('each use asks for its elements and nothing else, keeping none', () => {
  assert.deepEqual(itemsFor('age'), { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { age_over_21: false } } });
  assert.deepEqual(Object.keys(itemsFor('birth').nameSpaces[MDL_NAMESPACE]), ['family_name', 'given_name', 'birth_date']);
  assert.ok(Object.keys(itemsFor('address').nameSpaces[MDL_NAMESPACE]).includes('resident_postal_code'));
  for (const u of USES) assert.ok(Object.values(itemsFor(u.id).nameSpaces[MDL_NAMESPACE]).every((retain) => retain === false));
});

test('Annex C request: DeviceRequest carries the ItemsRequest in tag 24, EncryptionInfo carries the page key', () => {
  const items = itemsFor('birth');
  const request = annexC.prepare(items, 'https://example.com');
  assert.equal(request.protocol, 'org-iso-mdoc');
  const data = request.data as { deviceRequest: string; encryptionInfo: string };
  const device = uncbor(unb64u(data.deviceRequest));
  assert.equal(field(device, 'version'), '1.0');
  const wallet = annexC.readRequest(data, 'https://example.com');
  assert.deepEqual(wallet.items, items);
  const [kind, info] = uncbor(unb64u(data.encryptionInfo)) as [string, Map<string, unknown>];
  assert.equal(kind, 'dcapi');
  assert.equal((info.get('nonce') as Uint8Array).length, 32);
  assert.equal((info.get('recipientPublicKey') as Map<number, unknown>).get(-1), 1);
});

// Apple's sample request, from "Requesting a mobile document on the web" (Apple Developer, checked 2026-12-14).
const APPLE = {
  deviceRequest:
    'pGd2ZXJzaW9uYzEuMWtkb2NSZXF1ZXN0c4GhbGl0ZW1zUmVxdWVzdNgYWG6iZ2RvY1R5cGV1b3JnLmlzby4xODAxMy41LjEubURMam5hbWVTcGFjZXOhcW9yZy5pc28uMTgwMTMuNS4xpGhwb3J0cmFpdPVqZ2l2ZW5fbmFtZfVrYWdlX292ZXJfMjH0a2ZhbWlseV9uYW1l9W1yZWFkZXJBdXRoQWxsgYRDoQEmoRghWQF9MIIBeTCCASACCQCdvhptTdV7cDAKBggqhkjOPQQDAjBFMRowGAYDVQQKDBFUZXN0IE9yZ2FuaXphdGlvbjEnMCUGA1UEAwweVGVzdCBSZXF1ZXN0IEF1dGhlbnRpY2F0aW9uIENBMB4XDTI1MDUyNzIwNDgwMFoXDTM1MDUyNTIwNDgwMFowRTEaMBgGA1UECgwRVGVzdCBPcmdhbml6YXRpb24xJzAlBgNVBAMMHlRlc3QgUmVxdWVzdCBBdXRoZW50aWNhdGlvbiBDQTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABIt9TGoAW2u25Yi_Czptq21xNUqolJdfvpBDRVBYdMXSsdwxsbl2JH3gF3YiP6VldwYI0UxF0-CtkgUCoJ-LjaMwCgYIKoZIzj0EAwIDRwAwRAIgR8Pa4-6_xvHi5m7SLckA0QmdjVhUEzeam_SHkpmM4AECIH5H7lgKOw0C0mFIvgGG8cyS7IUuk6wGIsmc7JjtX9em9lhApChXUdkLtAgRXpmq_RGHLXpfazSUYQ3mi5nXDYw73R9yqw_gyOSDvxpjwEeSKkHEdYt777Wu8OskvwjqAiPahXFkZXZpY2VSZXF1ZXN0SW5mb9gYWCehaHVzZUNhc2VzgaJpbWFuZGF0b3J59Wxkb2N1bWVudFNldHOBgQA',
  encryptionInfo: 'gmVkY2FwaaJlbm9uY2VYIPlv505ZK3Y93ZZhO-Wi4HqqHWHismrehHtGtNx3fxOxcnJlY2lwaWVudFB1YmxpY0tleaQBAiABIVggrlztqHsaR_OK3Npf8eTvG6AZWNxJsb69ZTFIPJcUR-0iWCCbWR3FyNPy2ysLKoiTysxI7LjxvcRnfNsB-JLDNmZdDw',
};

test('Annex C: the wallet side reads Apple’s sample request, so the page writes the same shapes', () => {
  const wallet = annexC.readRequest(APPLE, 'https://example.com');
  assert.deepEqual(wallet.items, { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { portrait: true, given_name: true, age_over_21: false, family_name: true } } });
  // Our EncryptionInfo has the same layout as Apple's: same CBOR prefix up to the nonce bytes.
  const ours = unb64u(annexC.encryptionInfo(new Uint8Array(32).fill(0xf9), unb64u('BK5c7ah7GkfzitzaX_Hk7xugGVjcSbG-vWUxSDyXFEftm1kdxcjT8tsrCyqIk8rMSOy48b3EZ3zbAfiSwzZmXQ8')));
  const apple = unb64u(APPLE.encryptionInfo);
  assert.equal(hex(ours.slice(0, 17)), hex(apple.slice(0, 17)));
  assert.equal(hex(ours.slice(49)), hex(apple.slice(49)));
});

test('Annex C SessionTranscript is [null, null, ["dcapi", sha256([info, origin])]] and binds the origin', () => {
  const t = annexC.transcript(APPLE.encryptionInfo, 'https://example.com');
  const hash = sha256(cbor([APPLE.encryptionInfo, 'https://example.com']));
  assert.equal(hex(t), '83f6f68265646361706958 20'.replace(/ /g, '') + hex(hash));
  assert.notEqual(hex(t), hex(annexC.transcript(APPLE.encryptionInfo, 'https://evil.example')));
});

test('OpenID4VP SessionTranscript matches the example in OpenID4VP 1.0, B.2.6.2', () => {
  const thumb = Buffer.from('4283ec927ae0f208daaa2d026a814f2b22dca52cf85ffa8f3f8626c6bd669047', 'hex');
  const t = openid4vp.transcript('https://example.com', 'exc7gBkxjx1rdc9udRrveKvSsJIq80avlXeLHhGwqtA', new Uint8Array(thumb));
  assert.equal(hex(t), '83f6f682764f70656e4944345650444341504948616e646f7665725820fbece366f4212f9762c74cfdbf83b8c69e371d5d68cea09cb4c48ca6daab761a');
});

test('OpenID4VP request: DCQL for an mso_mdoc, encrypted answer, the page key with kid and alg', () => {
  const request = openid4vp.prepare(itemsFor('age'), 'https://example.com');
  const data = request.data as Record<string, any>;
  assert.equal(request.protocol, 'openid4vp-v1-unsigned');
  assert.equal(data.response_mode, 'dc_api.jwt');
  assert.deepEqual(data.dcql_query, { credentials: [{ id: 'mdl', format: 'mso_mdoc', meta: { doctype_value: MDL_DOCTYPE }, claims: [{ path: [MDL_NAMESPACE, 'age_over_21'], intent_to_retain: false }] }] });
  const [jwk] = data.client_metadata.jwks.keys;
  assert.deepEqual([jwk.kty, jwk.crv, jwk.use, jwk.alg, jwk.kid], ['EC', 'P-256', 'enc', 'ECDH-ES', '1']);
  assert.ok(unb64u(data.nonce).length >= 16);
  assert.equal(b64u(unb64u(data.nonce)), data.nonce);
  assert.deepEqual(openid4vp.readRequest(data as any, 'https://example.com').items, itemsFor('age'));
});

test('Annex C: a signer, when given, signs ReaderAuthenticationBytes over this request’s transcript', () => {
  let signed: Uint8Array | undefined;
  const items = itemsFor('age');
  const request = annexC.prepare(items, 'https://example.com', undefined, undefined, (bytes) => {
    signed = bytes;
    return [new Uint8Array([0xa1, 0x01, 0x26]), new Map(), null, new Uint8Array(64)];
  });
  const data = request.data as { deviceRequest: string; encryptionInfo: string };
  const docRequest = (field(uncbor(unb64u(data.deviceRequest)), 'docRequests') as unknown[])[0];
  assert.equal((field(docRequest, 'readerAuth') as unknown[]).length, 4);
  const [kind, transcriptInside] = uncbor((uncbor(signed!) as { value: Uint8Array }).value) as [string, unknown];
  assert.equal(kind, 'ReaderAuthentication');
  assert.equal(hex(cbor(transcriptInside)), hex(annexC.transcript(data.encryptionInfo, 'https://example.com')));
});
