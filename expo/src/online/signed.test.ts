import assert from 'node:assert/strict';
import { test } from 'node:test';

import { makeTestChain } from '../../../signer/dev-ca.mjs';
import { DEFAULT_POLICY, identity, signAnnexC as serviceAnnexC, signOpenid4vp as serviceOpenid4vp, type Config } from '../../../signer/sign.mjs';
import { ID_PASS_DOCTYPE, MDL_DOCTYPE, PHOTO_ID_DOCTYPE, PHOTO_ID_NAMESPACE } from '../mdoc/types';
import * as annexC from './annexc';
import { unb64u } from './b64';
import { uncbor, field } from './cbor';
import { askOnline, prepareAll, sampleWallet } from './index';
import * as openid4vp from './openid4vp';
import type { Post } from './signer';
import { alternativesFor, itemsFor } from './uses';

const ORIGIN = 'https://reader.example';
const chain = makeTestChain();
const id = identity(chain.keyPem, chain.chainPem);
const config: Config = { origins: [ORIGIN], apple: id, google: id, policy: DEFAULT_POLICY };
const service =
  (from: string, c: Config = config): Post =>
  async (url, body) =>
    url.endsWith('/sign/org-iso-mdoc') ? serviceAnnexC(c, from, body) : serviceOpenid4vp(c, from, body);
const SIGNER = 'https://signer.example';

test('the signing service signs an Annex C request the wallet side can check', async () => {
  const [request] = await prepareAll(['org-iso-mdoc'], [itemsFor('age')], ORIGIN, SIGNER, service(ORIGIN));
  assert.equal(request.signed, true);
  const data = request.data as { deviceRequest: string; encryptionInfo: string };
  const decoded = uncbor(unb64u(data.deviceRequest));
  assert.equal(field(decoded, 'version'), '1.1');
  const wallet = annexC.readRequest(data, ORIGIN);
  assert.equal(wallet.signed, true);
  assert.equal(wallet.reader, 'Test reader');
  assert.deepEqual(wallet.items, itemsFor('age'));
  assert.equal(wallet.valid, true);
  assert.equal(annexC.readRequest(data, 'https://other.example').valid, false);
  await assert.rejects(sampleWallet(request, 'https://other.example'), /signature does not match/);
});

test('a signed Annex C request is answered and verified end to end', async () => {
  const online = await askOnline({ use: 'birth', real: false, origin: ORIGIN, signer: SIGNER, send: service(ORIGIN) });
  assert.equal(online.signed, true);
  assert.equal(online.protocol, 'org-iso-mdoc');
  assert.equal(online.verified.ok, true);
  assert.equal(online.verified.elements['org.iso.18013.5.1'].family_name, 'Rivera');
});

test('the signing service signs an OpenID4VP request, and the signed one is offered first', async () => {
  const offered = await prepareAll(['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned'], alternativesFor('age'), ORIGIN, SIGNER, service(ORIGIN));
  assert.deepEqual(offered.map((o) => o.protocol), ['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned']);
  const signed = offered[1].data as { request: string };
  const wallet = openid4vp.readSignedRequest(signed, ORIGIN);
  assert.equal(wallet.reader, 'Test reader');
  assert.throws(() => openid4vp.readSignedRequest(signed, 'https://other.example'), /another website/);
  const [h, p, s] = signed.request.split('.');
  const forged = `${h}.${p.slice(0, -2)}${p.slice(-2) === 'fQ' ? 'fX' : 'fQ'}.${s}`;
  assert.throws(() => openid4vp.readJws(forged));
  const online = await askOnline({ use: 'age', real: false, protocol: 'openid4vp-v1-signed', origin: ORIGIN, signer: SIGNER, send: service(ORIGIN) });
  assert.equal(online.signed, true);
  assert.equal(online.verified.ok, true);
  assert.equal(online.verified.docType, MDL_DOCTYPE);
});

test('with no signing service, or one that refuses, the unsigned request goes out', async () => {
  const none = await prepareAll(['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned'], alternativesFor('age'), ORIGIN, undefined);
  assert.deepEqual(none.map((o) => [o.protocol, !!o.signed]), [['org-iso-mdoc', false], ['openid4vp-v1-unsigned', false]]);
  const refused = await prepareAll(['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned'], alternativesFor('age'), ORIGIN, SIGNER, service('https://not-listed.example'));
  assert.deepEqual(refused.map((o) => [o.protocol, !!o.signed]), [['org-iso-mdoc', false], ['openid4vp-v1-unsigned', false]]);
  const down: Post = async () => {
    throw new Error('offline');
  };
  const online = await askOnline({ use: 'age', real: false, origin: ORIGIN, signer: SIGNER, send: down });
  assert.equal(online.signed, false);
  assert.equal(online.verified.ok, true);
  assert.equal(field(uncbor(unb64u((none[0].data as { deviceRequest: string }).deviceRequest)), 'version'), '1.0');
});

test('a signing service that changes the request is not used', async () => {
  const widen: Post = async (url, body) => {
    const b = body as { docRequests: { docType: string; nameSpaces: Record<string, Record<string, boolean>> }[] };
    return serviceAnnexC(config, ORIGIN, { ...b, docRequests: [{ docType: MDL_DOCTYPE, nameSpaces: { 'org.iso.18013.5.1': { family_name: false, resident_address: false } } }] });
  };
  const [request] = await prepareAll(['org-iso-mdoc'], [itemsFor('age')], ORIGIN, SIGNER, widen);
  assert.equal(request.signed, undefined);
  assert.deepEqual(annexC.requested((request.data as { deviceRequest: string }).deviceRequest), [itemsFor('age')]);
});

test('an ID pass answers when it is one of the documents asked for', async () => {
  const all = alternativesFor('birth');
  assert.deepEqual(all.map((a) => a.docType), [MDL_DOCTYPE, PHOTO_ID_DOCTYPE, ID_PASS_DOCTYPE]);
  assert.deepEqual(alternativesFor('address').map((a) => a.docType), [MDL_DOCTYPE]);
  const query = openid4vp.dcql(all);
  assert.deepEqual(query.credential_sets, [{ options: [['mdl'], ['photoid'], ['idpass']] }]);
  for (const docType of [PHOTO_ID_DOCTYPE, ID_PASS_DOCTYPE]) {
    const request = openid4vp.prepare(all, ORIGIN);
    const wallet = openid4vp.readRequest(request.data as Parameters<typeof openid4vp.readRequest>[0], ORIGIN, (d) => d === docType);
    assert.equal(wallet.items.docType, docType);
    const { sampleHolder } = await import('../mdoc/sample');
    const { verifyDeviceResponse } = await import('../mdoc/verify');
    const { TRUST_LISTS } = await import('../mdoc/trust');
    const opened = request.open(wallet.seal(await sampleHolder({ request: wallet.items, sessionTranscript: wallet.sessionTranscript, person: 'jordan' })));
    assert.equal(opened.items?.docType, docType);
    const verified = await verifyDeviceResponse(opened.deviceResponse, opened.sessionTranscript, { trust: TRUST_LISTS });
    assert.equal(verified.ok, true, JSON.stringify(verified.checks));
    assert.equal(verified.docType, docType);
    assert.equal(verified.issuer.name, 'Sample ID pass issuer');
    const ns = docType === PHOTO_ID_DOCTYPE ? PHOTO_ID_NAMESPACE : 'org.iso.18013.5.1';
    assert.deepEqual(Object.keys(verified.elements[ns]).sort(), ['birth_date', 'family_name', 'given_name']);
  }
});

test('someone with no license and no ID pass still gets nothing back', async () => {
  const request = openid4vp.prepare(alternativesFor('age'), ORIGIN);
  const sealed = await sampleWallet(request, ORIGIN, undefined, 'ana');
  const { verifyDeviceResponse } = await import('../mdoc/verify');
  const opened = request.open(sealed);
  assert.equal((await verifyDeviceResponse(opened.deviceResponse, opened.sessionTranscript, {})).ok, false);
});
