import assert from 'node:assert/strict';
import { createHash, randomBytes, verify, X509Certificate } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';

import { decode, embed, encode, Tag } from './cbor.mjs';
import { handler } from './server.mjs';
import { configFrom, DEFAULT_POLICY, identity, ID_PASS, MDL, PHOTO_ID, Refused, signAnnexC, signOpenid4vp } from './sign.mjs';
import { makeTestChain } from './dev-ca.mjs';

const ORIGIN = 'https://reader.example';
const chain = makeTestChain();
const id = identity(chain.keyPem, chain.chainPem);
const config = { origins: [ORIGIN], apple: id, google: id, googleMetadata: 'bWV0YWRhdGE', policy: DEFAULT_POLICY };
const leafKey = new X509Certificate(chain.leafPem).publicKey;
const sha256 = (b) => createHash('sha256').update(b).digest();

const APPLE_SAMPLE =
  'pGd2ZXJzaW9uYzEuMWtkb2NSZXF1ZXN0c4GhbGl0ZW1zUmVxdWVzdNgYWG6iZ2RvY1R5cGV1b3JnLmlzby4xODAxMy41LjEubURMam5hbWVTcGFjZXOhcW9yZy5pc28uMTgwMTMuNS4xpGhwb3J0cmFpdPVqZ2l2ZW5fbmFtZfVrYWdlX292ZXJfMjH0a2ZhbWlseV9uYW1l9W1yZWFkZXJBdXRoQWxsgYRDoQEmoRghWQF9MIIBeTCCASACCQCdvhptTdV7cDAKBggqhkjOPQQDAjBFMRowGAYDVQQKDBFUZXN0IE9yZ2FuaXphdGlvbjEnMCUGA1UEAwweVGVzdCBSZXF1ZXN0IEF1dGhlbnRpY2F0aW9uIENBMB4XDTI1MDUyNzIwNDgwMFoXDTM1MDUyNTIwNDgwMFowRTEaMBgGA1UECgwRVGVzdCBPcmdhbml6YXRpb24xJzAlBgNVBAMMHlRlc3QgUmVxdWVzdCBBdXRoZW50aWNhdGlvbiBDQTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABIt9TGoAW2u25Yi_Czptq21xNUqolJdfvpBDRVBYdMXSsdwxsbl2JH3gF3YiP6VldwYI0UxF0-CtkgUCoJ-LjaMwCgYIKoZIzj0EAwIDRwAwRAIgR8Pa4-6_xvHi5m7SLckA0QmdjVhUEzeam_SHkpmM4AECIH5H7lgKOw0C0mFIvgGG8cyS7IUuk6wGIsmc7JjtX9em9lhApChXUdkLtAgRXpmq_RGHLXpfazSUYQ3mi5nXDYw73R9yqw_gyOSDvxpjwEeSKkHEdYt777Wu8OskvwjqAiPahXFkZXZpY2VSZXF1ZXN0SW5mb9gYWCehaHVzZUNhc2VzgaJpbWFuZGF0b3J59Wxkb2N1bWVudFNldHOBgQA';

const info = (nonce = randomBytes(32)) =>
  Buffer.from(encode(['dcapi', new Map([['nonce', new Uint8Array(nonce)], ['recipientPublicKey', new Map([[1, 2], [-1, 1], [-2, new Uint8Array(32).fill(1)], [-3, new Uint8Array(32).fill(2)]])]])])).toString('base64url');
const over21 = { docType: MDL, nameSpaces: { 'org.iso.18013.5.1': { age_over_21: false } } };
const refused = (fn, status, pattern) =>
  assert.throws(fn, (e) => {
    assert.ok(e instanceof Refused, e.message);
    assert.equal(e.status, status);
    assert.match(e.message, pattern);
    return true;
  });

test('the encoder round-trips through the decoder', () => {
  const value = new Map([['a', [1, -7, 300, 70000, true, false, null, 'é', new Uint8Array([1, 2])]], [33, new Tag(24, new Uint8Array([0xa0]))]]);
  const back = decode(encode(value));
  assert.deepEqual(back.get('a'), value.get('a'));
  assert.equal(back.get(33).tag, 24);
  assert.deepEqual(Buffer.from(encode(decode(Buffer.from(APPLE_SAMPLE, 'base64url')))).toString('base64url'), APPLE_SAMPLE);
});

test('an Annex C request is signed over the origin and the nonce, as readerAuthAll', () => {
  const encryptionInfo = info();
  const { deviceRequest } = signAnnexC(config, ORIGIN, { encryptionInfo, docRequests: [over21] });
  const request = decode(Buffer.from(deviceRequest, 'base64url'));
  const apple = decode(Buffer.from(APPLE_SAMPLE, 'base64url'));
  assert.deepEqual([...request.keys()], [...apple.keys()]);
  assert.equal(request.get('version'), '1.1');
  const [protectedBytes, unprotected, payload, signature] = request.get('readerAuthAll')[0];
  assert.deepEqual(protectedBytes, apple.get('readerAuthAll')[0][0]);
  assert.equal(payload, null);
  assert.deepEqual(Buffer.from(unprotected.get(33)), new X509Certificate(chain.leafPem).raw);
  const items = request.get('docRequests').map((d) => d.get('itemsRequest'));
  const transcript = (origin) => [null, null, ['dcapi', sha256(encode([encryptionInfo, origin]))]];
  const signedBytes = (origin, i = encryptionInfo) => encode(['Signature1', protectedBytes, new Uint8Array(0), encode(embed(['ReaderAuthenticationAll', origin === ORIGIN && i === encryptionInfo ? transcript(origin) : [null, null, ['dcapi', sha256(encode([i, origin]))]], items, request.get('deviceRequestInfo')]))]);
  const ok = (bytes) => verify('sha256', bytes, { key: leafKey, dsaEncoding: 'ieee-p1363' }, signature);
  assert.equal(ok(signedBytes(ORIGIN)), true);
  assert.equal(ok(signedBytes('https://other.example')), false);
  assert.equal(ok(signedBytes(ORIGIN, info())), false);
  assert.deepEqual(decode(request.get('deviceRequestInfo').value).get('useCases')[0].get('documentSets'), [[0]]);
});

test('several document types are offered as alternatives', () => {
  const { deviceRequest } = signAnnexC(config, ORIGIN, { encryptionInfo: info(), docRequests: [over21, { docType: PHOTO_ID, nameSpaces: { 'org.iso.23220.1': { age_over_21: false } } }] });
  const request = decode(Buffer.from(deviceRequest, 'base64url'));
  assert.equal(request.get('docRequests').length, 2);
  assert.deepEqual(decode(request.get('deviceRequestInfo').value).get('useCases')[0].get('documentSets'), [[0], [1]]);
});

test('an origin that is not on the list is refused, and so is a missing one', () => {
  refused(() => signAnnexC(config, 'https://evil.example', { encryptionInfo: info(), docRequests: [over21] }), 403, /origin/);
  refused(() => signAnnexC(config, undefined, { encryptionInfo: info(), docRequests: [over21] }), 403, /Origin/);
  refused(() => signOpenid4vp(config, 'https://evil.example', {}), 403, /origin/);
});

test('only what the policy allows is signed', () => {
  const ask = (nameSpaces, docType = MDL) => () => signAnnexC(config, ORIGIN, { encryptionInfo: info(), docRequests: [{ docType, nameSpaces }] });
  refused(ask({ 'org.iso.18013.5.1': { portrait: false } }), 400, /portrait is not allowed/);
  refused(ask({ 'org.iso.18013.5.1': { age_over_21: true } }), 400, /retain/);
  refused(ask({ 'org.iso.18013.5.1': {} }), 400, /Nothing/);
  refused(ask({ 'org.iso.18013.5.1': { age_over_21: false } }, 'org.example.other'), 400, /not allowed/);
  refused(() => signAnnexC(config, ORIGIN, { encryptionInfo: info(randomBytes(8)), docRequests: [over21] }), 400, /nonce/);
  refused(() => signAnnexC(config, ORIGIN, { encryptionInfo: 'AAAA', docRequests: [over21] }), 400, /encryptionInfo/);
  refused(() => signAnnexC({ ...config, apple: undefined }, ORIGIN, { encryptionInfo: info(), docRequests: [over21] }), 503, /No reader certificate/);
});

const jwk = { kty: 'EC', crv: 'P-256', x: 'pDe667JupOe9pXc8xQyf_H03jsQu24r5qXI25x_n1Zs', y: 'w-g0OrRBN7WFLX3zsngfCWD3zfor5-NLHxJPmzsSvqQ', use: 'enc', kid: '1', alg: 'ECDH-ES' };
const credential = (id, docType, ns) => ({ id, format: 'mso_mdoc', meta: { doctype_value: docType }, claims: [{ path: [ns, 'age_over_21'], intent_to_retain: false }] });
const vpRequest = (over = {}) => ({
  response_type: 'vp_token',
  response_mode: 'dc_api.jwt',
  nonce: randomBytes(32).toString('base64url'),
  dcql_query: { credentials: [credential('mdl', MDL, 'org.iso.18013.5.1'), credential('idpass', ID_PASS, 'org.iso.18013.5.1'), credential('photoid', PHOTO_ID, 'org.iso.23220.1')] },
  client_metadata: { jwks: { keys: [jwk] } },
  ...over,
});

test('an OpenID4VP request is signed as a JWS with the certificate, the origin and the nonce inside', () => {
  const asked = vpRequest();
  const { request } = signOpenid4vp(config, ORIGIN, { request: asked });
  const [h, p, s] = request.split('.');
  const header = JSON.parse(Buffer.from(h, 'base64url'));
  const payload = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(header.alg, 'ES256');
  assert.equal(header.typ, 'oauth-authz-req+jwt');
  assert.deepEqual(header.x5c, [new X509Certificate(chain.leafPem).raw.toString('base64')]);
  assert.equal(verify('sha256', Buffer.from(`${h}.${p}`), { key: leafKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), true);
  assert.equal(payload.client_id, `x509_hash:${sha256(new X509Certificate(chain.leafPem).raw).toString('base64url')}`);
  assert.deepEqual(payload.expected_origins, [ORIGIN]);
  assert.equal(payload.nonce, asked.nonce);
  assert.deepEqual(payload.dcql_query.credential_sets, [{ options: [['mdl'], ['idpass'], ['photoid']] }]);
  assert.equal(payload.client_metadata.gw_rp_metadata_bytes, 'bWV0YWRhdGE');
  assert.deepEqual(payload.client_metadata.jwks.keys, [jwk]);
});

test('an OpenID4VP request outside the policy is refused', () => {
  const ask = (over) => () => signOpenid4vp(config, ORIGIN, { request: vpRequest(over) });
  refused(ask({ response_mode: 'dc_api' }), 400, /encrypted/);
  refused(ask({ nonce: 'short' }), 400, /nonce/);
  refused(ask({ client_metadata: { jwks: { keys: [{ ...jwk, d: 'secret' }] } } }), 400, /public key/);
  refused(ask({ dcql_query: { credentials: [{ ...credential('a', MDL, 'org.iso.18013.5.1'), claims: [{ path: ['org.iso.18013.5.1', 'portrait'] }] }] } }), 400, /portrait/);
  refused(ask({ dcql_query: { credentials: [{ ...credential('a', MDL, 'org.iso.18013.5.1'), claims: [{ path: ['org.iso.18013.5.1', 'age_over_21'], intent_to_retain: true }] }] } }), 400, /retain/);
  refused(ask({ dcql_query: { credentials: [{ ...credential('a', MDL, 'org.iso.18013.5.1'), format: 'dc+sd-jwt' }] } }), 400, /mso_mdoc/);
  refused(() => signOpenid4vp({ ...config, google: undefined }, ORIGIN, { request: vpRequest() }), 503, /No reader certificate/);
});

test('a key that does not match its certificate, or an expired certificate, is not loaded', () => {
  const other = makeTestChain();
  assert.throws(() => identity(other.keyPem, chain.chainPem), /does not match/);
  assert.throws(() => identity(chain.keyPem, chain.chainPem, new Date(Date.now() + 90 * 86_400_000)), /outside its dates/);
  assert.equal(id.chain.length, 1);
});

test('the configuration reads keys from files named in the environment', () => {
  const files = { '/k': chain.keyPem, '/c': chain.chainPem };
  const c = configFrom({ READER_ORIGINS: 'https://Reader.example/, https://two.example', APPLE_READER_KEY_FILE: '/k', APPLE_READER_CERT_FILE: '/c' }, (p) => files[p]);
  assert.deepEqual(c.origins, ['https://reader.example', 'https://two.example']);
  assert.ok(c.apple);
  assert.equal(c.google, undefined);
});

test('over HTTP it answers allowed origins only', async () => {
  const server = createServer(handler(config)).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = (path, origin, body) => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const good = await post('/sign/org-iso-mdoc', ORIGIN, { encryptionInfo: info(), docRequests: [over21] });
    assert.equal(good.status, 200);
    assert.equal(good.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal(typeof (await good.json()).deviceRequest, 'string');
    const bad = await post('/sign/org-iso-mdoc', 'https://evil.example', { encryptionInfo: info(), docRequests: [over21] });
    assert.equal(bad.status, 403);
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
    assert.equal((await post('/sign/openid4vp', undefined, { request: vpRequest() })).status, 403);
    assert.equal((await post('/sign/openid4vp', ORIGIN, { request: vpRequest() })).status, 200);
    assert.equal((await post('/sign/openid4vp', ORIGIN, 'not json')).status, 400);
    assert.equal((await post('/sign/openid4vp', ORIGIN, { request: { pad: 'x'.repeat(20000) } })).status, 413);
    assert.equal((await fetch(url + '/sign/org-iso-mdoc', { method: 'OPTIONS', headers: { origin: ORIGIN } })).status, 204);
    assert.equal((await fetch(url + '/nothing')).status, 404);
    assert.deepEqual(await (await fetch(url + '/health')).json(), { ok: true, annexC: true, openid4vp: true });
  } finally {
    server.close();
  }
});
