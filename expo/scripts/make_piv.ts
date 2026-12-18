// Writes src/piv/sample.ts: two sample cards for the browser and the tests, a PIV card and a CAC. A sample root
// issues one sample CA for each. Each CA issues the card's Card Authentication certificate, the content signing
// certificate that signs the card's CHUID, and the certificate of a responder that answers for the CA's revocations.
// The root, CA and content signing keys are thrown away. The card keys and the responder keys are written out,
// because the card and the responder in software need them to answer. None of it is real.
//
//     npm run piv
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import forge from 'node-forge';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { concat, fromBinary, hex, tlv, toBinary } from '../src/chip/bytes';
import { encodeFascn, type Fascn } from '../src/piv/chuid';
import { cvcBody, cvcOf, keyIdOf } from '../src/piv/sm';
import { uuidText } from '../src/piv/x509';

const { asn1, pki } = forge;
const U = asn1.Class.UNIVERSAL;
const T = asn1.Type;
const CTX = asn1.Class.CONTEXT_SPECIFIC;
type A = forge.asn1.Asn1;
const seq = (...v: A[]) => asn1.create(U, T.SEQUENCE, true, v);
const set = (...v: A[]) => asn1.create(U, T.SET, true, v);
const oid = (o: string) => asn1.create(U, T.OID, false, asn1.oidToDer(o).getBytes());
const octets = (s: string) => asn1.create(U, T.OCTETSTRING, false, s);
const int = (hexDigits: string) => asn1.create(U, T.INTEGER, false, forge.util.hexToBytes(hexDigits));
const nul = () => asn1.create(U, T.NULL, false, '');

type Party = { name: { shortName: string; value: string }[]; key: forge.pki.rsa.KeyPair };

const party = (units: string[], cn?: string): Party => ({
  name: [
    { shortName: 'C', value: 'US' },
    { shortName: 'O', value: 'Design concept, sample data' },
    ...units.map((u) => ({ shortName: 'OU', value: u })),
    ...(cn ? [{ shortName: 'CN', value: cn }] : []),
  ],
  key: pki.rsa.generateKeyPair(2048),
});

function certificate(subject: Party, issuer: Party, serial: string, years: number, extensions: object[]) {
  const c = pki.createCertificate();
  c.publicKey = subject.key.publicKey;
  c.serialNumber = serial;
  c.validity.notBefore = new Date('2026-01-01T00:00:00Z');
  c.validity.notAfter = new Date(Date.UTC(2026 + years, 0, 1));
  c.setSubject(subject.name);
  c.setIssuer(issuer.name);
  c.setExtensions(extensions);
  c.sign(issuer.key.privateKey, forge.md.sha256.create());
  return c;
}

const der = (c: forge.pki.Certificate) => Buffer.from(asn1.toDer(pki.certificateToAsn1(c)).getBytes(), 'binary');
const b64 = (c: forge.pki.Certificate) => der(c).toString('base64');

const POLICY = { cardAuth: '2.16.840.1.101.3.2.1.3.17', authentication: '2.16.840.1.101.3.2.1.3.13', contentSigning: '2.16.840.1.101.3.2.1.3.39' };
const EKU = { cardAuth: '2.16.840.1.101.3.6.8', contentSigning: '2.16.840.1.101.3.6.7', ocspSigning: '1.3.6.1.5.5.7.3.9' };
const policies = (...ids: string[]) => ({ id: '2.5.29.32', value: asn1.toDer(seq(...ids.map((id) => seq(oid(id))))).getBytes() });
const eku = (id: string) => ({ id: '2.5.29.37', critical: true, value: asn1.toDer(seq(oid(id))).getBytes() });
const ocspAt = (url: string) => ({
  id: '1.3.6.1.5.5.7.1.1',
  value: asn1.toDer(seq(seq(oid('1.3.6.1.5.5.7.48.1'), asn1.create(CTX, 6, false, url)))).getBytes(),
});
const leaf = [
  { name: 'basicConstraints', cA: false, critical: true },
  { name: 'keyUsage', digitalSignature: true, critical: true },
];
const caExtensions = [
  { name: 'basicConstraints', cA: true, critical: true },
  { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
];

function ecCertificate(issuer: Party, issuerCert: forge.pki.Certificate, serial: string, subject: Party['name'], point: Uint8Array, extensions: A[]): Buffer {
  const issuerTbs = ((pki.certificateToAsn1(issuerCert).value as A[])[0].value as A[]);
  const name = seq(...subject.map((n) => set(seq(oid({ C: '2.5.4.6', O: '2.5.4.10', OU: '2.5.4.11', CN: '2.5.4.3' }[n.shortName]!), asn1.create(U, n.shortName === 'C' ? T.PRINTABLESTRING : T.UTF8, false, n.value)))));
  const time = (d: string) => asn1.create(U, T.UTCTIME, false, asn1.dateToUtcTime(new Date(d)));
  const rsaSha256 = seq(oid('1.2.840.113549.1.1.11'), nul());
  const tbs = seq(
    asn1.create(CTX, 0, true, [int('02')]),
    int(serial),
    rsaSha256,
    issuerTbs[5],
    seq(time('2026-01-01T00:00:00Z'), time('2034-01-01T00:00:00Z')),
    name,
    seq(seq(oid('1.2.840.10045.2.1'), oid('1.2.840.10045.3.1.7')), asn1.create(U, T.BITSTRING, false, '\x00' + toBinary(point))),
    asn1.create(CTX, 3, true, [seq(...extensions)]),
  );
  const signature = issuer.key.privateKey.sign(forge.md.sha256.create().update(asn1.toDer(tbs).getBytes()));
  return Buffer.from(asn1.toDer(seq(tbs, rsaSha256, asn1.create(U, T.BITSTRING, false, '\x00' + signature))).getBytes(), 'binary');
}
const extension = (id: string, critical: boolean, value: A) => seq(oid(id), ...(critical ? [asn1.create(U, T.BOOLEAN, false, '\xff')] : []), octets(asn1.toDer(value).getBytes()));

const ascii = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));

function signedChuid(fields: Uint8Array, signer: Party, signerCert: forge.pki.Certificate): Uint8Array {
  const digest = forge.md.sha256.create().update(toBinary(fields)).digest().getBytes();
  const attributes = [
    seq(oid('1.2.840.113549.1.9.3'), set(oid('2.16.840.1.101.3.6.1'))),
    seq(oid('1.2.840.113549.1.9.4'), set(octets(digest))),
  ];
  const toSign = forge.md.sha256.create().update(asn1.toDer(set(...attributes)).getBytes());
  const signature = signer.key.privateKey.sign(toSign);
  const certAsn1 = pki.certificateToAsn1(signerCert);
  const tbs = (certAsn1.value as A[])[0].value as A[];
  const sha256Id = seq(oid('2.16.840.1.101.3.4.2.1'), nul());
  const signerInfo = seq(
    int('01'),
    seq(tbs[3], tbs[1]),
    sha256Id,
    asn1.create(CTX, 0, true, attributes),
    seq(oid('1.2.840.113549.1.1.11'), nul()),
    octets(signature),
  );
  const signedData = seq(int('03'), set(sha256Id), seq(oid('2.16.840.1.101.3.6.1')), asn1.create(CTX, 0, true, [certAsn1]), set(signerInfo));
  const cms = seq(oid('1.2.840.113549.1.7.2'), asn1.create(CTX, 0, true, [signedData]));
  return concat(fields, tlv(0x3e, fromBinary(asn1.toDer(cms).getBytes())), Uint8Array.of(0xfe, 0x00));
}

const root = party(['Certification Authorities'], 'Sample Federal Root CA');
const rootCert = certificate(root, root, '01', 20, caExtensions);
let serial = 1;
const next = () => (++serial).toString(16).padStart(2, '0');

function card(kind: 'piv' | 'cac', caName: string, organization: string, commonName: string, fascnFields: Fascn, expires: string, pin: string) {
  const ca = party(['Certification Authorities', caName]);
  const caCert = certificate(ca, root, next(), 10, caExtensions);
  const holder = party([organization]);
  const signer = party([organization], `${organization} content signing`);
  const responder = party(['Certification Authorities'], `${caName} status responder`);
  const fascn = encodeFascn(fascnFields);
  const guid = new Uint8Array(randomBytes(16));
  guid[6] = (guid[6] & 0x0f) | 0x40;
  guid[8] = (guid[8] & 0x3f) | 0x80;
  const san = seq(
    asn1.create(CTX, 0, true, [oid('2.16.840.1.101.3.6.6'), asn1.create(CTX, 0, true, [octets(toBinary(fascn))])]),
    asn1.create(CTX, 6, false, `urn:uuid:${uuidText(guid)}`),
  );
  const url = `http://status.sample.invalid/${kind}`;
  const cardCert = certificate(holder, ca, next(), 6, [...leaf, policies(POLICY.cardAuth), eku(EKU.cardAuth), { id: '2.5.29.17', value: asn1.toDer(san).getBytes() }, ocspAt(url)]);
  const signerCert = certificate(signer, ca, next(), 8, [...leaf, policies(POLICY.contentSigning), eku(EKU.contentSigning)]);
  const responderCert = certificate(responder, ca, next(), 8, [...leaf, eku(EKU.ocspSigning), { id: '1.3.6.1.5.5.7.48.1.5', value: asn1.toDer(nul()).getBytes() }]);
  const person = party([organization], commonName);
  const authCert = certificate(person, ca, next(), 6, [...leaf, policies(POLICY.authentication), { id: '2.5.29.17', value: asn1.toDer(san).getBytes() }, ocspAt(url)]);
  const smSignerKey = p256.utils.randomSecretKey();
  const smSignerPoint = p256.getPublicKey(smSignerKey, false);
  const smSigner = ecCertificate(ca, caCert, next(), party([organization], `${organization} secure messaging signing`).name, smSignerPoint, [
    extension('2.5.29.15', true, asn1.create(U, T.BITSTRING, false, '\x07\x80')),
    extension('2.5.29.14', false, octets(toBinary(keyIdOf(smSignerPoint)))),
    extension('2.5.29.32', false, seq(seq(oid(POLICY.contentSigning)))),
    extension('2.5.29.37', true, seq(oid(EKU.contentSigning))),
  ]);
  const smKey = p256.utils.randomSecretKey();
  const body = cvcBody(keyIdOf(smSignerPoint).subarray(0, 8), guid, p256.getPublicKey(smKey, false));
  const cvc = cvcOf(body, p256.sign(sha256(body), smSignerKey, { prehash: false, format: 'der' }));
  const fields = concat(tlv(0x30, fascn), tlv(0x34, guid), tlv(0x35, ascii(expires)));
  return {
    ca: b64(caCert),
    certificate: b64(cardCert),
    chuid: hex(signedChuid(fields, signer, signerCert)),
    key: pki.privateKeyToPem(holder.key.privateKey).trim(),
    auth: { certificate: b64(authCert), key: pki.privateKeyToPem(person.key.privateKey).trim() },
    secure: { signer: smSigner.toString('base64'), key: hex(smKey), cvc: hex(cvc) },
    pin,
    responder: { url, certificate: b64(responderCert), key: pki.privateKeyToPem(responder.key.privateKey).trim() },
  };
}

const cards = {
  piv: card('piv', 'Sample Agency PIV CA', 'Internal Revenue Service', 'JORDAN RIVERA', { agency: '2050', system: '9999', credential: '000001', series: '0', issue: '1', person: '0000000001', category: '1', organization: '2050', association: '1' }, '20311231', '482913'),
  cac: card('cac', 'Sample DoD ID CA', 'Department of Defense', 'MORGAN.CASEY.0000000002', { agency: '9700', system: '9999', credential: '000002', series: '0', issue: '1', person: '0000000002', category: '1', organization: '9700', association: '4' }, '20291130', '730164'),
};

const out = join(dirname(fileURLToPath(import.meta.url)), '../src/piv/sample.ts');
writeFileSync(
  out,
  `// Generated by scripts/make_piv.ts. Two made-up cards, a PIV card and a CAC, and the made-up CAs that issued them.\n` +
    `// Each card's keys, its invented PIN and each responder's key are here because the card and the responder in\n` +
    `// software need them to answer. They sign nothing else. Do not edit by hand.\n` +
    `export const SAMPLE_PIV = ${JSON.stringify({ root: b64(rootCert), cards }, null, 2)};\n`,
);
console.log(`Wrote ${out}`);
