import { createHash, generateKeyPairSync, sign } from 'node:crypto';

import { encode } from '../signer/cbor.mjs';

const len = (n) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]);
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => Buffer.from(p)));
  return Buffer.concat([Buffer.from([...(Array.isArray(tag) ? tag : [tag]), ...len(body.length)]), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const octets = (b) => tlv(0x04, b);
const int = (n) => tlv(0x02, [n]);
const enumerated = (n) => tlv(0x0a, [n]);
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const bytes = [a * 40 + b];
  for (let n of rest) {
    const chunk = [n & 0x7f];
    while ((n = Math.floor(n / 128))) chunk.unshift((n & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return tlv(0x06, bytes);
};
const high = (number) => [0xbf, 0x80 | (number >> 7), number & 0x7f];
const utc = (d) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const name = (cn) => seq(set(seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(cn)))));
const ext = (id, value, critical = false) => seq(oid(id), ...(critical ? [tlv(0x01, [0xff])] : []), octets(value));

function certificate({ serial, subject, issuer, publicKey, signer, ca, extensions = [], from, to }) {
  const all = [...(ca ? [ext('2.5.29.19', seq(tlv(0x01, [0xff])), true)] : []), ...extensions];
  const tbs = seq(tlv(0xa0, int(2)), int(serial), ECDSA_SHA256, name(issuer), seq(utc(from), utc(to)), name(subject), publicKey.export({ type: 'spki', format: 'der' }), tlv(0xa3, seq(...all)));
  return seq(tbs, ECDSA_SHA256, tlv(0x03, [0], sign('sha256', tbs, signer)));
}

const pem = (der) => `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts.map((p) => Buffer.from(p)))).digest();
const point = (publicKey) => {
  const jwk = publicKey.export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
};

function authority(label, now) {
  const root = pair();
  const from = new Date(now.getTime() - 3_600_000);
  const to = new Date(now.getTime() + 30 * 86_400_000);
  const der = certificate({ serial: 1, subject: label, issuer: label, publicKey: root.publicKey, signer: root.privateKey, ca: true, from, to });
  return { root, der, pem: pem(der), from, to, label };
}

export function testApple({ appId = 'TESTTEAM00.example.login', now = new Date(), development = false } = {}) {
  const ca = authority('Test only App Attest root', now);
  const device = pair();
  const keyId = sha256(point(device.publicKey));
  let counter = 0;
  const authData = (count, attested) =>
    Buffer.concat([sha256(Buffer.from(appId)), Buffer.from([attested ? 0x40 : 0x00]), Buffer.from([0, 0, 0, count]), ...(attested ? [development ? Buffer.from('appattestdevelop') : Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]), Buffer.from([0, keyId.length]), keyId] : [])]);
  return {
    appId,
    roots: [ca.pem],
    keyId: keyId.toString('base64'),
    attest(clientData) {
      return this.attestHash(sha256(clientData));
    },
    attestHash(clientDataHash) {
      const data = authData(0, true);
      const nonce = sha256(data, clientDataHash);
      const leaf = certificate({ serial: 2, subject: 'Test only App Attest key', issuer: ca.label, publicKey: device.publicKey, signer: ca.root.privateKey, extensions: [ext('1.2.840.113635.100.8.2', seq(tlv(0xa1, octets(nonce))))], from: ca.from, to: ca.to });
      return encode({ fmt: 'apple-appattest', attStmt: { x5c: [new Uint8Array(leaf), new Uint8Array(ca.der)], receipt: new Uint8Array(4) }, authData: new Uint8Array(data) });
    },
    assert(clientData) {
      const data = authData(++counter, false);
      return encode({ signature: new Uint8Array(sign('sha256', sha256(data, sha256(clientData)), device.privateKey)), authenticatorData: new Uint8Array(data) });
    },
  };
}

export function testAndroid({ packageName = 'example.login', signingDigest = 'ab'.repeat(32), now = new Date(), level = 1, locked = true, boot = 0 } = {}) {
  const ca = authority('Test only hardware attestation root', now);
  return {
    packageName,
    signingDigests: [signingDigest],
    roots: [ca.pem],
    create(challenge, device = pair()) {
      const application = seq(set(seq(octets(Buffer.from(packageName)), int(1))), set(octets(Buffer.from(signingDigest, 'hex'))));
      const description = seq(
        int(100),
        enumerated(level),
        int(100),
        enumerated(level),
        octets(challenge),
        octets([]),
        seq(tlv(high(709), octets(application))),
        seq(tlv(high(704), seq(octets(Buffer.alloc(32)), tlv(0x01, [locked ? 0xff : 0]), enumerated(boot), octets(Buffer.alloc(32))))),
      );
      const leaf = certificate({ serial: 3, subject: 'Android Keystore Key', issuer: ca.label, publicKey: device.publicKey, signer: ca.root.privateKey, extensions: [ext('1.3.6.1.4.1.11129.2.1.17', description)], from: ca.from, to: ca.to });
      return {
        certificates: [leaf, ca.der],
        keyId: sha256(device.publicKey.export({ type: 'spki', format: 'der' })).toString('base64'),
        publicPoint: point(device.publicKey),
        sign: (data) => sign('sha256', Buffer.from(data), device.privateKey),
      };
    },
  };
}
