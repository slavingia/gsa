// Writes src/piv/fpki.ts: the Federal PKI certificates a PIV or CAC card's certificate chains up through. It starts
// at the Federal Common Policy CA G2, the root every federal agency's PIV issuer chains to, and follows each CA's
// "certificates issued by this CA" file (the caRepository link in its Subject Information Access) down the tree,
// keeping only the CA certificates each one really signed. Some agencies' repositories are often down, so it then
// also reads the bundle the Federal PKI team publishes each week of the CA certificates that validate to the same root,
// and keeps any certificate there that a kept CA really signed. The Federal PKI publishes all of this for anyone to use.
//
//     npm run fpki
//
// Trust rests on the root alone, which is pinned by the SHA-256 fingerprint the Federal PKI publishes at
// https://www.idmanagement.gov/implement/trust-fcpca/. Everything below it is kept only if its signature checks.
import forge from 'node-forge';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fromBinary, toBinary } from '../src/chip/bytes';
import { bin, issued, kids, oid, parse, readCertificate, type Node } from '../src/chip/sig';
import { basicConstraints, describe, extensionsOf, validity } from '../src/piv/x509';

const { asn1 } = forge;
const ROOT_URL = 'http://repo.fpki.gov/fcpca/fcpcag2.crt';
const ROOT_SHA256 = '5f9aecc24616b2191372600dd80f6dd320c8ca5a0ceb7f09c985ebf0696934fc';
const SIA = '1.3.6.1.5.5.7.1.11';
const CA_REPOSITORY = '1.3.6.1.5.5.7.48.5';
const MAX_DEPTH = 5;
const BUNDLE_URL = 'https://www.idmanagement.gov/implement/tools/CACertificatesValidatingToFederalCommonPolicyG2.p7b';

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

async function get(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      console.warn(`  ${url} answered ${res.status}`);
      return null;
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    console.warn(`  ${url}: ${(e as Error).message}`);
    return null;
  }
}

/** The caRepository links in a certificate's Subject Information Access, plain HTTP ones only (LDAP is skipped). */
function repositories(cert: Node): string[] {
  const sia = extensionsOf(cert).get(SIA);
  if (!sia) return [];
  return kids(parse(sia))
    .filter((d) => oid(kids(d)[0]) === CA_REPOSITORY)
    .map((d) => bin(kids(d)[1]))
    .filter((u) => /^https?:\/\//.test(u));
}

/** The certificates in a certs-only CMS SignedData (a .p7c file). */
function certificatesIn(p7c: Uint8Array): Node[] {
  const content = kids(parse(toBinary(p7c)));
  const signedData = kids(kids(content[1])[0]);
  const set = signedData.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
  return set ? kids(set) : [];
}

async function main() {
  const rootDer = await get(ROOT_URL);
  if (!rootDer) throw new Error(`Could not download ${ROOT_URL}`);
  if (sha256(rootDer) !== ROOT_SHA256) throw new Error('The downloaded Federal Common Policy CA G2 does not match its published fingerprint');
  const now = new Date();
  const seen = new Set<string>([sha256(rootDer)]);
  const kept: { der: Uint8Array; label: string; depth: number }[] = [];
  const fetched = new Set<string>();
  let frontier: { node: Node; depth: number }[] = [{ node: parse(toBinary(rootDer)), depth: 0 }];
  while (frontier.length) {
    const next: typeof frontier = [];
    for (const { node, depth } of frontier) {
      if (depth >= MAX_DEPTH) continue;
      const issuer = readCertificate(node);
      for (const url of repositories(node)) {
        if (fetched.has(url)) continue;
        fetched.add(url);
        const p7c = await get(url);
        if (!p7c) continue;
        let certs: Node[] = [];
        try {
          certs = certificatesIn(p7c);
        } catch {
          console.warn(`  ${url}: not a certificate bundle`);
          continue;
        }
        for (const c of certs) {
          const der = fromBinary(asn1.toDer(c).getBytes());
          const id = sha256(der);
          if (seen.has(id)) continue;
          const cert = readCertificate(c);
          if (!issued(issuer, cert)) continue;
          if (!basicConstraints(c).ca) continue;
          if (validity(c).until < now) continue;
          seen.add(id);
          kept.push({ der, label: describe(c), depth: depth + 1 });
          next.push({ node: c, depth: depth + 1 });
        }
      }
    }
    frontier = next;
  }
  // The weekly bundle fills in what the crawl could not reach. Its certificates are trusted no more than the crawl's:
  // each must be a CA certificate in date, signed by the root or by one already kept.
  const bundle = await get(BUNDLE_URL);
  let fromBundle = 0;
  if (bundle) {
    const text = new TextDecoder().decode(bundle);
    const der = text.includes('-----BEGIN') ? new Uint8Array(Buffer.from(text.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64')) : bundle;
    let pending = certificatesIn(der).filter((c) => !seen.has(sha256(fromBinary(asn1.toDer(c).getBytes()))));
    const issuers = [{ node: parse(toBinary(rootDer)), depth: 0 }, ...kept.map((k) => ({ node: parse(toBinary(k.der)), depth: k.depth }))];
    let added = true;
    while (added) {
      added = false;
      const rest: Node[] = [];
      for (const c of pending) {
        const der = fromBinary(asn1.toDer(c).getBytes());
        const id = sha256(der);
        if (seen.has(id)) continue;
        const cert = readCertificate(c);
        const parent = basicConstraints(c).ca && validity(c).until >= now ? issuers.find((i) => issued(readCertificate(i.node), cert)) : undefined;
        if (!parent) {
          rest.push(c);
          continue;
        }
        seen.add(id);
        kept.push({ der, label: describe(c), depth: parent.depth + 1 });
        issuers.push({ node: c, depth: parent.depth + 1 });
        fromBundle++;
        added = true;
      }
      pending = rest;
    }
    console.log(`The weekly bundle added ${fromBundle} CA certificates the crawl did not reach; ${pending.length} others did not chain or were out of date.`);
  } else {
    console.warn('Could not download the weekly bundle; using the crawl alone.');
  }
  kept.sort((a, b) => a.depth - b.depth || a.label.localeCompare(b.label));
  for (const k of kept) console.log(`${'  '.repeat(k.depth)}${k.label}`);
  const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
  const out = join(dirname(fileURLToPath(import.meta.url)), '../src/piv/fpki.ts');
  writeFileSync(
    out,
    `// Generated by scripts/make_fpki.ts from the Federal PKI's published repositories. Do not edit by hand.\n` +
      `// The root is the Federal Common Policy CA G2 (SHA-256 ${ROOT_SHA256}); every other certificate here was\n` +
      `// checked to be a CA certificate signed by one above it, and in date when this was written.\n` +
      `export const FPKI = {\n` +
      `  fetched: '${now.toISOString().slice(0, 10)}',\n` +
      `  root: '${b64(rootDer)}',\n` +
      `  cas: [\n${kept.map((k) => `    // ${k.label.replace(/\n/g, ' ')}\n    '${b64(k.der)}',`).join('\n')}\n  ],\n` +
      `};\n`,
  );
  console.log(`\n${kept.length} CA certificates under the Federal Common Policy CA G2, from ${fetched.size} repositories and the weekly bundle. Wrote ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
