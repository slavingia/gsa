#!/usr/bin/env node
// Makes what a gateway needs before it can run, so nobody has to know an openssl command: the key and certificate
// for the Login.gov Partner Portal, the key that signs what the site is told, and the secret that seals the cookie.
// makeKeys uses only Web Crypto, so it also runs in a browser.

const bytes = (...parts) => {
  const all = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const len = (n) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]);
const tlv = (tag, ...parts) => {
  const body = bytes(...parts);
  return bytes([tag, ...len(body.length)], body);
};
const seq = (...p) => tlv(0x30, ...p);
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const out = [a * 40 + b];
  for (let n of rest) {
    const chunk = [n & 0x7f];
    while ((n = Math.floor(n / 128))) chunk.unshift((n & 0x7f) | 0x80);
    out.push(...chunk);
  }
  return tlv(0x06, out);
};
const text = (s) => new TextEncoder().encode(s);
const int = (b) => tlv(0x02, b[0] & 0x80 ? [0, ...b] : b);
const stamp = (d) => d.toISOString().replace(/[-:T]/g, '').slice(0, 14);
// X.509 writes years before 2050 with two digits and later ones with four.
const time = (d) => (d.getUTCFullYear() < 2050 ? tlv(0x17, text(`${stamp(d).slice(2)}Z`)) : tlv(0x18, text(`${stamp(d)}Z`)));
const RSA_SHA256 = seq(oid('1.2.840.113549.1.1.11'), tlv(0x05));

const base64 = (b) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
export const pem = (label, der) => `-----BEGIN ${label}-----\n${base64(new Uint8Array(der)).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;

// A self-signed certificate, the same kind `openssl req -x509` makes: the Partner Portal reads the public key out
// of it and nothing depends on who signed it.
export async function selfSigned({ publicKey, privateKey, name, from, to }) {
  const who = seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(0x0c, text(name)))));
  const serial = crypto.getRandomValues(new Uint8Array(16));
  serial[0] = (serial[0] & 0x7f) | 0x01;
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey));
  const tbs = seq(tlv(0xa0, tlv(0x02, [2])), int(serial), RSA_SHA256, who, seq(time(from), time(to)), who, spki);
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, tbs));
  return pem('CERTIFICATE', seq(tbs, RSA_SHA256, tlv(0x03, [0], signature)));
}

export async function makeKeys({ name = 'Login.gov gateway', days = 365, now = new Date() } = {}) {
  const client = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const assertion = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  let secret = '';
  for (const b of crypto.getRandomValues(new Uint8Array(32))) secret += String.fromCharCode(b);
  return {
    clientKey: pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', client.privateKey)),
    certificate: await selfSigned({ ...client, name, from: new Date(now.getTime() - 3_600_000), to: new Date(now.getTime() + days * 86_400_000) }),
    assertionKey: pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', assertion.privateKey)),
    secret: btoa(secret).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  };
}

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href;
if (isMain) {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { homedir } = await import('node:os');
  const { join, resolve, sep } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const out = resolve(process.argv[2] ?? join(homedir(), '.login-gateway'));
  const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
  if ((out + sep).startsWith(repo + sep)) {
    console.error('Choose a folder outside the repository, so the keys cannot be committed.');
    process.exit(1);
  }
  const keys = await makeKeys({ name: process.argv[3] ?? 'Login.gov gateway' });
  mkdirSync(out, { recursive: true, mode: 0o700 });
  writeFileSync(join(out, 'client-key.pem'), keys.clientKey, { mode: 0o600 });
  writeFileSync(join(out, 'assertion-key.pem'), keys.assertionKey, { mode: 0o600 });
  writeFileSync(join(out, 'secret.txt'), `${keys.secret}\n`, { mode: 0o600 });
  writeFileSync(join(out, 'certificate.pem'), keys.certificate);
  console.log(`Wrote the gateway's keys to ${out}.

Upload this one file to the configuration in the Login.gov Partner Portal. It is public:
  ${join(out, 'certificate.pem')}

Give the gateway the rest. They are secret:
  GATEWAY_CLIENT_KEY_FILE=${join(out, 'client-key.pem')}
  GATEWAY_ASSERTION_KEY_FILE=${join(out, 'assertion-key.pem')}
  GATEWAY_SECRET_FILE=${join(out, 'secret.txt')}

The certificate lasts one year. Run this again before then and add the new certificate in the Partner Portal.`);
}
