// Writes src/chip/sample.ts: the files of a sample passport chip and of a sample identity card chip, signed by a
// sample document signer whose certificate was issued by a sample country signing certificate, with the keys the
// software chip needs to answer the checks for a copy. None of it belongs to a real country or person.
//
//     npm run chip
import forge from 'node-forge';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ascii, concat, fromBinary, hex, tlv, toBinary } from '../src/chip/bytes';
import { sha256 } from '../src/chip/crypto';
import { randomBytes } from '../src/chip/crypto';
import { privateKey, standardGroup } from '../src/chip/group';
import { buildCardMrz, buildMrz } from '../src/chip/mrz';

const { asn1, pki } = forge;
const U = asn1.Class.UNIVERSAL;
const T = asn1.Type;
const seq = (...v: forge.asn1.Asn1[]) => asn1.create(U, T.SEQUENCE, true, v);
const set = (...v: forge.asn1.Asn1[]) => asn1.create(U, T.SET, true, v);
const oid = (o: string) => asn1.create(U, T.OID, false, asn1.oidToDer(o).getBytes());
const octets = (b: string) => asn1.create(U, T.OCTETSTRING, false, b);
const int = (n: number) => asn1.create(U, T.INTEGER, false, String.fromCharCode(n));
const nul = () => asn1.create(U, T.NULL, false, '');
const ctx = (n: number, v: forge.asn1.Asn1[]) => asn1.create(asn1.Class.CONTEXT_SPECIFIC, n, true, v);
const SHA256 = '2.16.840.1.101.3.4.2.1';

const KEY = { documentNumber: 'XS0000000', birthDate: '910217', expiryDate: '340531' };
const zone = buildMrz({ issuingState: 'BRA', surname: 'LIMA', givenNames: 'ANA', nationality: 'BRA', sex: '<', ...KEY });

const dg1 = tlv(0x61, concat(Uint8Array.of(0x5f, 0x1f, zone.length), ascii(zone)));
const dg2 = tlv(0x75, ascii('SAMPLE. A real chip holds the face image here. This one holds no photo of anyone. '.repeat(6)));
const com = tlv(0x60, concat(Uint8Array.of(0x5f, 0x01, 0x04), ascii('0107'), Uint8Array.of(0x5f, 0x36, 0x06), ascii('040000'), Uint8Array.of(0x5c, 0x06, 0x61, 0x75, 0x6b, 0x6c, 0x6e, 0x6f)));

function cert(subject: string, key: forge.pki.rsa.KeyPair, issuer: { name: string; key: forge.pki.rsa.KeyPair }, ca: boolean, serial: string) {
  const c = pki.createCertificate();
  const attrs = (cn: string) => [
    { name: 'commonName', value: cn },
    { name: 'organizationName', value: 'Design concept, sample data' },
  ];
  c.publicKey = key.publicKey;
  c.serialNumber = serial;
  c.validity.notBefore = new Date('2026-01-01T00:00:00Z');
  c.validity.notAfter = new Date('2046-01-01T00:00:00Z');
  c.setSubject(attrs(subject));
  c.setIssuer(attrs(issuer.name));
  c.setExtensions([{ name: 'basicConstraints', cA: ca, critical: true }]);
  c.sign(issuer.key.privateKey, forge.md.sha256.create());
  return c;
}

const cscaKey = pki.rsa.generateKeyPair(2048);
const dsKey = pki.rsa.generateKeyPair(2048);
const CSCA = 'Sample Country Signing CA';
const csca = cert(CSCA, cscaKey, { name: CSCA, key: cscaKey }, true, '01');
const ds = cert('Sample Document Signer', dsKey, { name: CSCA, key: cscaKey }, false, '02');

const printable = (v: string) => asn1.create(U, T.PRINTABLESTRING, false, v);
const bits = (b: Uint8Array) => asn1.create(U, T.BITSTRING, false, '\0' + toBinary(b));
const field = (tag: number, value: string) => concat(Uint8Array.of(0x5f, tag, value.length), ascii(value));
const scalar = (v: bigint) => v.toString(16);

const OID = {
  ecPublicKey: '1.2.840.10045.2.1',
  brainpoolP256r1: '1.3.36.3.3.2.8.1.1.7',
  p256: '1.2.840.10045.3.1.7',
  chipKeyEcdh: '0.4.0.127.0.7.2.2.1.2',
  chipAuthenticationEcdhAes128: '0.4.0.127.0.7.2.2.3.2.2',
  activeAuthentication: '2.23.136.1.1.5',
  ecdsaPlainSha256: '0.4.0.127.0.7.1.1.4.1.3',
  ldsSecurityObject: '2.23.136.1.1.1',
  cardSecurityObject: '0.4.0.127.0.7.3.2.1',
};

/** A CMS SignedData by the sample document signer over content of the given type. */
function signed(contentType: string, content: string): Uint8Array {
  const attrs = [
    seq(oid('1.2.840.113549.1.9.3'), set(oid(contentType))),
    seq(oid('1.2.840.113549.1.9.4'), set(octets(forge.md.sha256.create().update(content).digest().getBytes()))),
  ];
  const signature = dsKey.privateKey.sign(forge.md.sha256.create().update(asn1.toDer(set(...attrs)).getBytes()));
  const signerInfo = seq(
    int(1),
    seq(pki.distinguishedNameToAsn1(ds.issuer), asn1.create(U, T.INTEGER, false, forge.util.hexToBytes(ds.serialNumber))),
    seq(oid(SHA256), nul()),
    ctx(0, attrs),
    seq(oid('1.2.840.113549.1.1.11'), nul()),
    octets(signature),
  );
  const signedData = seq(int(3), set(seq(oid(SHA256), nul())), seq(oid(contentType), ctx(0, [octets(content)])), ctx(0, [pki.certificateToAsn1(ds)]), set(signerInfo));
  return fromBinary(asn1.toDer(seq(oid('1.2.840.113549.1.7.2'), ctx(0, [signedData]))).getBytes());
}

/** A security object over the given data groups. Version 1 declares the logical data structure version, as 1.8 documents do. */
function securityObject(groups: Record<number, Uint8Array>, ldsVersion?: string): Uint8Array {
  const entries = Object.entries(groups).map(([n, file]) => seq(int(Number(n)), octets(toBinary(sha256(file)))));
  const lds = seq(int(ldsVersion ? 1 : 0), seq(oid(SHA256), nul()), seq(...entries), ...(ldsVersion ? [seq(printable(ldsVersion), printable('150000'))] : []));
  return tlv(0x77, signed(OID.ldsSecurityObject, asn1.toDer(lds).getBytes()));
}

/** A chip's own keys: one on Brainpool P256r1 for Chip Authentication, and the SecurityInfos that publish it. */
function chipKeys(activeAuthentication: boolean) {
  const group = standardGroup(13);
  const key = privateKey(group, randomBytes);
  const spki = seq(seq(oid(OID.ecPublicKey), oid(OID.brainpoolP256r1)), bits(group.power(group.generator, key)));
  const infos = set(
    seq(oid(OID.chipKeyEcdh), spki, int(13)),
    seq(oid(OID.chipAuthenticationEcdhAes128), int(1), int(13)),
    ...(activeAuthentication ? [seq(oid(OID.activeAuthentication), int(1), oid(OID.ecdsaPlainSha256))] : []),
  );
  return { key, infos: asn1.toDer(infos).getBytes() };
}

// The passport: opened with the zone, Chip Authentication, and Active Authentication with ECDSA on P-256.
const passportKeys = chipKeys(true);
const p256 = standardGroup(12);
const activeKey = privateKey(p256, randomBytes);
const dg11 = tlv(0x6b, concat(Uint8Array.of(0x5c, 0x04, 0x5f, 0x0e, 0x5f, 0x11), field(0x0e, 'LIMA<<ANA'), field(0x11, 'SAMPLE CITY')));
const dg12 = tlv(0x6c, concat(Uint8Array.of(0x5c, 0x04, 0x5f, 0x19, 0x5f, 0x26), field(0x19, 'SAMPLE PASSPORT OFFICE'), field(0x26, '20240531')));
const dg14 = tlv(0x6e, fromBinary(passportKeys.infos));
const dg15 = tlv(0x6f, fromBinary(asn1.toDer(seq(seq(oid(OID.ecPublicKey), oid(OID.p256)), bits(p256.power(p256.generator, activeKey)))).getBytes()));
const sod = securityObject({ 1: dg1, 2: dg2, 11: dg11, 12: dg12, 14: dg14, 15: dg15 });

// The identity card: three lines on the back, a card access number on the front, opened by PACE with the Chip
// Authentication mapping, and Active Authentication with RSA.
const CARD_KEY = { documentNumber: 'XC0000001', birthDate: '880430', expiryDate: '330930' };
const CARD_CAN = '482913';
const cardZone = buildCardMrz({ issuingState: 'UTO', surname: 'OKAFOR', givenNames: 'NIA', nationality: 'UTO', sex: '<', ...CARD_KEY });
const cardKeys = chipKeys(false);
const cardRsa = pki.rsa.generateKeyPair(2048);
const cardDg1 = tlv(0x61, concat(Uint8Array.of(0x5f, 0x1f, cardZone.length), ascii(cardZone)));
const cardDg14 = tlv(0x6e, fromBinary(cardKeys.infos));
const cardDg15 = tlv(0x6f, fromBinary(asn1.toDer(pki.publicKeyToAsn1(cardRsa.publicKey)).getBytes()));
const cardSod = securityObject({ 1: cardDg1, 2: dg2, 14: cardDg14, 15: cardDg15 }, '0108');
const cardSecurity = signed(OID.cardSecurityObject, cardKeys.infos);

const filesOf = (files: Record<number, Uint8Array>) =>
  Object.entries(files)
    .map(([id, file]) => `  0x${Number(id).toString(16).padStart(4, '0')}: '${hex(file)}',`)
    .join('\n');

const out = `// Generated by scripts/make_chip.ts (npm run chip). Do not edit by hand.
// The files of a sample passport chip and a sample identity card chip. The signer and the country certificate are
// made up for this concept: they belong to no real country, and the chips hold no real person's details and no
// photo. The private keys below are the sample chips' own, which the software chip needs to answer the checks
// for a copy. They protect nothing.

/** What is printed on the sample passport's photo page, which is the key to its chip. */
export const SAMPLE_KEY = ${JSON.stringify(KEY)};

/** The chip's files, in hex, by file identifier. */
export const SAMPLE_FILES: Record<number, string> = {
${filesOf({ 0x011e: com, 0x0101: dg1, 0x0102: dg2, 0x010b: dg11, 0x010c: dg12, 0x010e: dg14, 0x010f: dg15, 0x011d: sod })}
};

/** The sample passport chip's private keys: for Chip Authentication on Brainpool P256r1, and Active Authentication on P-256. */
export const SAMPLE_CHIP_KEY = { parameterId: 13, privateKey: '${scalar(passportKeys.key)}' };
export const SAMPLE_ACTIVE_KEY = { curve: '${OID.p256}', d: '${scalar(activeKey)}' };

/** The sample identity card: its zone's key, the card access number on its front, its files and its private keys. */
export const SAMPLE_CARD = {
  key: ${JSON.stringify(CARD_KEY)},
  can: '${CARD_CAN}',
  files: {
${filesOf({ 0x0101: cardDg1, 0x0102: dg2, 0x010e: cardDg14, 0x010f: cardDg15, 0x011d: cardSod })}
  } as Record<number, string>,
  cardSecurity: '${hex(cardSecurity)}',
  chipKey: { parameterId: 13, privateKey: '${scalar(cardKeys.key)}' },
  activeKey: { n: '${cardRsa.privateKey.n.toString(16)}', d: '${cardRsa.privateKey.d.toString(16)}' },
};

/** The sample country signing certificate. A real reader would hold the certificates of real countries here. */
export const SAMPLE_ANCHOR = \`${pki.certificateToPem(csca).replace(/\r/g, '').trim()}\`;
`;
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'chip', 'sample.ts'), out);
console.log(zone.slice(0, 44));
console.log(zone.slice(44));
console.log(cardZone.match(/.{30}/g)!.join('\n'));
