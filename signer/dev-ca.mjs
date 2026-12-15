#!/usr/bin/env node
import { createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const len = (n) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]);
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => Buffer.from(p)));
  return Buffer.concat([Buffer.from([tag, ...len(body.length)]), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const bytes = [a * 40 + b];
  for (let n of rest) {
    const chunk = [n & 0x7f];
    while ((n >>= 7)) chunk.unshift((n & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return tlv(0x06, bytes);
};
const utf8 = (s) => tlv(0x0c, Buffer.from(s, 'utf8'));
const int = (n) => tlv(0x02, [n]);
const utc = (d) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const bits = (b) => tlv(0x03, [0], b);
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const name = (o, cn) => seq(set(seq(oid('2.5.4.10'), utf8(o))), set(seq(oid('2.5.4.3'), utf8(cn))));
const ext = (id, critical, value) => seq(oid(id), ...(critical ? [tlv(0x01, [0xff])] : []), tlv(0x04, value));

function certificate({ serial, subject, issuer, publicKey, signer, ca, dns, from, to }) {
  const extensions = ca
    ? [ext('2.5.29.19', true, seq(tlv(0x01, [0xff]))), ext('2.5.29.15', true, tlv(0x03, [1, 0x06]))]
    : [ext('2.5.29.15', true, tlv(0x03, [7, 0x80])), ...(dns ? [ext('2.5.29.17', false, seq(tlv(0x82, Buffer.from(dns))))] : [])];
  const tbs = seq(tlv(0xa0, int(2)), int(serial), ECDSA_SHA256, issuer, seq(utc(from), utc(to)), subject, publicKey.export({ type: 'spki', format: 'der' }), tlv(0xa3, seq(...extensions)));
  const der = seq(tbs, ECDSA_SHA256, bits(sign('sha256', tbs, signer)));
  return `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
}

export function makeTestChain({ dns = 'reader.example', now = new Date(), days = 30 } = {}) {
  const ca = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const reader = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const from = new Date(now.getTime() - 3_600_000);
  const to = new Date(now.getTime() + days * 86_400_000);
  const caName = name('Test only, trusted by no wallet', 'Test reader CA');
  const readerName = name('Test only, trusted by no wallet', 'Test reader');
  const root = certificate({ serial: 1, subject: caName, issuer: caName, publicKey: ca.publicKey, signer: ca.privateKey, ca: true, from, to });
  const leaf = certificate({ serial: 2, subject: readerName, issuer: caName, publicKey: createPublicKey(reader.privateKey), signer: ca.privateKey, ca: false, dns, from, to });
  return { keyPem: reader.privateKey.export({ type: 'pkcs8', format: 'pem' }), leafPem: leaf, rootPem: root, chainPem: leaf + root };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? join(homedir(), '.reader-signer-test'));
  const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
  if ((out + sep).startsWith(repo + sep)) {
    console.error('Choose a folder outside the repository, so the test key cannot be committed.');
    process.exit(1);
  }
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const chain = makeTestChain({ dns: process.argv[3] ?? 'localhost' });
  writeFileSync(join(out, 'reader-key.pem'), chain.keyPem, { mode: 0o600 });
  writeFileSync(join(out, 'reader-chain.pem'), chain.chainPem);
  writeFileSync(join(out, 'test-ca.pem'), chain.rootPem);
  console.log(`Wrote a test reader key and chain to ${out}. No wallet trusts them.`);
}
