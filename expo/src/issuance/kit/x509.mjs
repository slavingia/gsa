import { b64, concat, same, text, unb64, utf8 } from './bytes.mjs';
import { publicJwk, sign, verify } from './jose.mjs';

const len = (n) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]);
const tlv = (tag, ...parts) => {
  const body = concat(...parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p))));
  return concat(Uint8Array.from([tag, ...len(body.length)]), body);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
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
const str = (s) => tlv(0x0c, utf8(s));
const time = (d) => tlv(0x17, utf8(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const unsigned = (bytes) => {
  let at = 0;
  while (at < bytes.length - 1 && bytes[at] === 0) at++;
  const body = bytes.subarray(at);
  return tlv(0x02, body[0] & 0x80 ? concat(Uint8Array.of(0), body) : body);
};
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const name = (o, cn) => seq(set(seq(oid('2.5.4.10'), str(o))), set(seq(oid('2.5.4.3'), str(cn))));
const ext = (id, critical, value) => seq(oid(id), ...(critical ? [tlv(0x01, [0xff])] : []), tlv(0x04, value));

const derSignature = (raw) => seq(unsigned(raw.subarray(0, 32)), unsigned(raw.subarray(32)));

function read(bytes, at = 0) {
  const tag = bytes[at];
  let size = bytes[at + 1];
  let head = 2;
  if (size & 0x80) {
    const n = size & 0x7f;
    if (n < 1 || n > 3) throw new Error('Unsupported DER length');
    size = 0;
    for (let i = 0; i < n; i++) size = size * 256 + bytes[at + 2 + i];
    head = 2 + n;
  }
  const end = at + head + size;
  if (tag === undefined || end > bytes.length) throw new Error('Truncated DER');
  return { tag, start: at, body: bytes.subarray(at + head, end), whole: bytes.subarray(at, end), end };
}

function children(node) {
  const out = [];
  let at = 0;
  while (at < node.body.length) {
    const child = read(node.body, at);
    out.push(child);
    at = child.end;
  }
  return out;
}

const fixed = (int) => {
  let body = int.body;
  while (body.length > 32 && body[0] === 0) body = body.subarray(1);
  if (body.length > 32) throw new Error('Not a P-256 signature');
  const out = new Uint8Array(32);
  out.set(body, 32 - body.length);
  return out;
};

const when = (node) => {
  const s = text(node.body);
  const year = node.tag === 0x17 ? (Number(s.slice(0, 2)) < 50 ? '20' : '19') + s.slice(0, 2) : s.slice(0, 4);
  const rest = node.tag === 0x17 ? s.slice(2) : s.slice(4);
  return new Date(`${year}-${rest.slice(0, 2)}-${rest.slice(2, 4)}T${rest.slice(4, 6)}:${rest.slice(6, 8)}:${rest.slice(8, 10)}Z`);
};

const OIDS = { '2.5.4.10': 'o', '2.5.4.3': 'cn' };
const dotted = (body) => {
  const out = [Math.floor(body[0] / 40), body[0] % 40];
  let n = 0;
  for (const b of body.subarray(1)) {
    n = n * 128 + (b & 0x7f);
    if (!(b & 0x80)) {
      out.push(n);
      n = 0;
    }
  }
  return out.join('.');
};

function readName(node) {
  const out = {};
  for (const rdn of children(node)) {
    for (const pair of children(rdn)) {
      const [type, value] = children(pair);
      const key = OIDS[dotted(type.body)];
      if (key) out[key] = text(value.body);
    }
  }
  return out;
}

export function parse(der) {
  const cert = read(der);
  const [tbs, , sig] = children(cert);
  const fields = children(tbs);
  const shift = fields[0].tag === 0xa0 ? 1 : 0;
  const [from, to] = children(fields[3 + shift]);
  const spki = fields[5 + shift];
  const extensions = fields.find((f) => f.tag === 0xa3);
  let ca = false;
  if (extensions) {
    for (const e of children(children(extensions)[0])) {
      const parts = children(e);
      if (dotted(parts[0].body) === '2.5.29.19') {
        const inner = children(read(parts.at(-1).body));
        ca = inner.length > 0 && inner[0].tag === 0x01 && inner[0].body[0] !== 0;
      }
    }
  }
  const [r, s] = children(read(sig.body.subarray(1)));
  return {
    der,
    tbs: tbs.whole,
    signature: concat(fixed(r), fixed(s)),
    issuer: readName(fields[2 + shift]),
    subject: readName(fields[4 + shift]),
    issuerDer: fields[2 + shift].whole,
    subjectDer: fields[4 + shift].whole,
    from: when(from),
    to: when(to),
    spki: spki.whole,
    ca,
  };
}

const importSpki = (spki) => crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);

export async function certificateJwk(der) {
  return publicJwk(await crypto.subtle.exportKey('jwk', await importSpki(parse(der).spki)));
}

export async function makeCertificate({ serial, subject, issuer, publicKey, signer, ca = false, usage, uri, from, to }) {
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey));
  const extensions = ca
    ? [ext('2.5.29.19', true, seq(tlv(0x01, [0xff]), tlv(0x02, [0]))), ext('2.5.29.15', true, tlv(0x03, [1, 0x06]))]
    : [
        ext('2.5.29.15', true, tlv(0x03, [7, 0x80])),
        ...(usage ? [ext('2.5.29.37', true, seq(oid(usage)))] : []),
        ...(uri ? [ext('2.5.29.17', false, seq(tlv(0x86, utf8(uri))))] : []),
      ];
  const tbs = seq(tlv(0xa0, tlv(0x02, [2])), unsigned(serial), ECDSA_SHA256, name(issuer.o, issuer.cn), seq(time(from), time(to)), name(subject.o, subject.cn), spki, tlv(0xa3, seq(...extensions)));
  return seq(tbs, ECDSA_SHA256, tlv(0x03, [0], derSignature(await sign(signer, tbs))));
}

export async function verifyChain(chain, roots, now = new Date()) {
  if (!chain.length) throw new Error('No certificate was sent');
  const certs = chain.map(parse);
  const anchors = roots.map(parse);
  if (anchors.some((a) => same(a.der, certs.at(-1).der))) throw new Error('The trust anchor must not be sent in the chain');
  for (let i = 0; i < certs.length; i++) {
    const cert = certs[i];
    if (now < cert.from || now > cert.to) throw new Error('A certificate is outside its dates');
    if (i > 0 && !cert.ca) throw new Error('A certificate in the chain may not sign others');
    const parents = i + 1 < certs.length ? [certs[i + 1]] : anchors.filter((a) => same(a.subjectDer, cert.issuerDer));
    let signed = false;
    for (const parent of parents) {
      if (now < parent.from || now > parent.to || !parent.ca) continue;
      if (await verify(await importSpki(parent.spki), cert.signature, cert.tbs)) signed = true;
    }
    if (!signed) throw new Error(i + 1 < certs.length ? 'The certificate chain does not verify' : 'The chain does not lead to a trusted root');
  }
  return { jwk: await certificateJwk(certs[0].der), subject: certs[0].subject, root: certs.at(-1).issuer };
}

export const toPem = (der) => `-----BEGIN CERTIFICATE-----\n${b64(der).match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
export const fromPem = (pem) => (String(pem).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? []).map((block) => unb64(block.replace(/-----[A-Z ]+-----|\s/g, '')));
