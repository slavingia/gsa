import { b64u, concat, random, same, sha256, unb64u } from './bytes.mjs';
import { decode, embed, encode, Tag } from './cbor.mjs';
import { importPublic, sign, thumbprint, verify } from './jose.mjs';
import { verifyChain } from './x509.mjs';

export const MSO_MDOC = 'mso_mdoc';
export const MDL = 'org.iso.18013.5.1.mDL';
export const MDL_NS = 'org.iso.18013.5.1';
export const AAMVA_NS = 'org.iso.18013.5.1.aamva';

const PROTECTED = encode(new Map([[1, -7]]));
const sigStructure = (payload) => encode(['Signature1', PROTECTED, new Uint8Array(0), payload]);

export const fullDate = (iso) => new Tag(1004, iso);
const tdate = (d) => new Tag(0, d.toISOString().replace(/\.\d{3}Z$/, 'Z'));

const coseKey = (jwk) => new Map([[1, 2], [-1, 1], [-2, unb64u(jwk.x)], [-3, unb64u(jwk.y)]]);
const jwkFrom = (key) => ({ kty: 'EC', crv: 'P-256', x: b64u(key.get(-2)), y: b64u(key.get(-3)) });

export async function issueMdoc({ docType, namespaces, deviceJwk, signer, signed = new Date(), until, status }) {
  const nameSpaces = new Map();
  const valueDigests = new Map();
  let digestID = 0;
  for (const [ns, elements] of Object.entries(namespaces)) {
    const items = [];
    const digests = new Map();
    for (const [elementIdentifier, elementValue] of Object.entries(elements)) {
      const item = embed(new Map([['digestID', digestID], ['random', random(16)], ['elementIdentifier', elementIdentifier], ['elementValue', elementValue]]));
      digests.set(digestID, await sha256(encode(item)));
      items.push(item);
      digestID++;
    }
    nameSpaces.set(ns, items);
    valueDigests.set(ns, digests);
  }
  const mso = new Map([
    ['version', '1.0'],
    ['digestAlgorithm', 'SHA-256'],
    ['valueDigests', valueDigests],
    ['deviceKeyInfo', new Map([['deviceKey', coseKey(deviceJwk)]])],
    ['docType', docType],
    ['validityInfo', new Map([['signed', tdate(signed)], ['validFrom', tdate(signed)], ['validUntil', tdate(until)]])],
  ]);
  if (status) mso.set('status', new Map([['status_list', new Map([['idx', status.idx], ['uri', status.uri]])]]));
  const payload = encode(embed(mso));
  const issuerAuth = [PROTECTED, new Map([[33, signer.chain.length === 1 ? signer.chain[0] : signer.chain]]), payload, await sign(signer.privateKey, sigStructure(payload))];
  return encode(new Map([['nameSpaces', nameSpaces], ['issuerAuth', issuerAuth]]));
}

const plain = (v) => {
  if (v instanceof Tag) return v.tag === 0 || v.tag === 1004 ? v.value : plain(v.value);
  if (v instanceof Uint8Array) return v;
  if (Array.isArray(v)) return v.map(plain);
  if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [k, plain(x)]));
  return v;
};

async function readIssuerSigned(issuerSigned, { roots, now }) {
  const [protectedBytes, unprotected, payload, signature] = issuerSigned.get('issuerAuth');
  if (!same(protectedBytes, PROTECTED)) throw new Error('Only ES256 is accepted');
  const x5 = unprotected.get(33);
  const trust = await verifyChain(Array.isArray(x5) ? x5 : [x5], roots, now);
  if (!(await verify(await importPublic(trust.jwk), signature, sigStructure(payload)))) throw new Error('The issuer signature does not verify');
  const mso = decode(decode(payload).value);
  const validity = mso.get('validityInfo');
  const from = new Date(validity.get('validFrom').value);
  const until = new Date(validity.get('validUntil').value);
  if (now < from || now > until) throw new Error('The document is outside its dates');
  const namespaces = {};
  for (const [ns, items] of issuerSigned.get('nameSpaces') ?? []) {
    const digests = mso.get('valueDigests').get(ns);
    namespaces[ns] = {};
    for (const item of items) {
      const fields = decode(item.value);
      const expected = digests?.get(fields.get('digestID'));
      if (!expected || !same(expected, await sha256(encode(item)))) throw new Error('An element does not match what the issuer signed');
      namespaces[ns][fields.get('elementIdentifier')] = plain(fields.get('elementValue'));
    }
  }
  const status = mso.get('status')?.get('status_list');
  return {
    docType: mso.get('docType'),
    namespaces,
    deviceJwk: jwkFrom(mso.get('deviceKeyInfo').get('deviceKey')),
    until,
    issuer: trust.subject,
    root: trust.root,
    status: status ? { idx: status.get('idx'), uri: status.get('uri') } : undefined,
  };
}

export const verifyMdoc = (bytes, { roots, now = new Date() }) => readIssuerSigned(decode(bytes), { roots, now });

export async function handover({ clientId, nonce, responseUri, jwk }) {
  const info = encode([clientId, nonce, jwk ? unb64u(await thumbprint(jwk)) : null, responseUri]);
  return [null, null, ['OpenID4VPHandover', await sha256(info)]];
}

const deviceAuthentication = (transcript, docType, deviceNameSpaces) => encode(embed(['DeviceAuthentication', transcript, docType, deviceNameSpaces]));

export async function presentMdoc(bytes, wanted, { transcript, privateKey }) {
  const issuerSigned = decode(bytes);
  const [, , payload] = issuerSigned.get('issuerAuth');
  const docType = decode(decode(payload).value).get('docType');
  const nameSpaces = new Map();
  for (const [ns, items] of issuerSigned.get('nameSpaces')) {
    const kept = items.filter((item) => wanted[ns]?.includes(decode(item.value).get('elementIdentifier')));
    if (kept.length) nameSpaces.set(ns, kept);
  }
  const deviceNameSpaces = embed(new Map());
  const signature = await sign(privateKey, sigStructure(deviceAuthentication(transcript, docType, deviceNameSpaces)));
  const document = new Map([
    ['docType', docType],
    ['issuerSigned', new Map([['nameSpaces', nameSpaces], ['issuerAuth', issuerSigned.get('issuerAuth')]])],
    ['deviceSigned', new Map([['nameSpaces', deviceNameSpaces], ['deviceAuth', new Map([['deviceSignature', [PROTECTED, new Map(), null, signature]]])]])],
  ]);
  return encode(new Map([['version', '1.0'], ['documents', [document]], ['status', 0]]));
}

export async function verifyPresentation(bytes, { roots, transcript, now = new Date() }) {
  const response = decode(bytes);
  const documents = response.get('documents');
  if (response.get('status') !== 0 || !Array.isArray(documents) || documents.length !== 1) throw new Error('Expected one document');
  const document = documents[0];
  const read = await readIssuerSigned(document.get('issuerSigned'), { roots, now });
  if (read.docType !== document.get('docType')) throw new Error('The document type does not match what the issuer signed');
  const deviceSigned = document.get('deviceSigned');
  const [protectedBytes, , , signature] = deviceSigned.get('deviceAuth').get('deviceSignature');
  if (!same(protectedBytes, PROTECTED)) throw new Error('Only ES256 is accepted');
  const signedBytes = sigStructure(deviceAuthentication(transcript, read.docType, deviceSigned.get('nameSpaces')));
  if (!(await verify(await importPublic(read.deviceJwk), signature, signedBytes))) throw new Error('The device signature does not verify');
  return read;
}

export const mdocToString = (bytes) => b64u(bytes);
export const mdocFromString = (s) => unb64u(s);
export const joined = concat;
