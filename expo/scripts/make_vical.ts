// Reads a VICAL (AAMVA's Verified Issuer Certificate Authority List, ISO 18013-5 Annex C) that you downloaded yourself
// from https://vical.dts.aamva.org, checks its signature, and writes src/mdoc/vical.local.ts so a local build trusts
// the issuers on it. That file is ignored by git: AAMVA's terms do not allow republishing the list or fetching it with
// automated tools, so this script never downloads anything and the list never goes into the repository or a web build.
//
//     npm run vical -- vc-....cbor                       check the list's signature against its own certificate
//     npm run vical -- vc-....cbor ca.pem intermediate.pem   and check that certificate chains to AAMVA's root
//
// AAMVA's root and intermediate certificates are on the same site, under Trust Certificates.
import forge from 'node-forge';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fromBinary, hex } from '../src/chip/bytes';
import { parseVical } from '../src/mdoc/trust';
import { readCert, signedBy } from '../src/mdoc/x509';

/** A certificate file, PEM or DER. */
function certFile(path: string) {
  const b = new Uint8Array(readFileSync(path));
  const s = new TextDecoder().decode(b);
  return readCert(s.includes('BEGIN CERTIFICATE') ? fromBinary(forge.util.decode64(s.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''))) : b);
}

function main() {
  const [path, rootPath, intermediatePath] = process.argv.slice(2);
  if (!path) throw new Error('Give the path of a VICAL you downloaded: npm run vical -- vc-....cbor [ca.pem intermediate.pem]');
  const bytes = new Uint8Array(readFileSync(path));
  const vical = parseVical(bytes);
  if (!vical.signatureOk || !vical.signer) throw new Error('The VICAL’s signature does not match the certificate it carries');
  const signer = readCert(vical.signer);
  const now = new Date();
  if (now < signer.notBefore || now > signer.notAfter) throw new Error('The VICAL signer’s certificate is out of date');
  let chained = false;
  if (rootPath) {
    const root = certFile(rootPath);
    const intermediate = intermediatePath ? certFile(intermediatePath) : undefined;
    chained = intermediate ? signedBy(intermediate, root) && signedBy(signer, intermediate) : signedBy(signer, root);
    if (!chained) throw new Error(`The VICAL was signed by ${signer.subjectNames.CN}, which does not chain to the root given`);
  }

  const out = `// Written by scripts/make_vical.ts (npm run vical) from a VICAL downloaded by hand. Do not edit, and do not commit:
// AAMVA's terms do not allow republishing the list. This file is ignored by git.
export const VICAL_HEX = '${hex(bytes)}';
`;
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'mdoc', 'vical.local.ts'), out);
  console.log(`${vical.provider}, ${vical.issued}: ${vical.anchors.length} issuers, signed by ${signer.subjectNames.CN}${chained ? ', which chains to the root given' : ' (its chain to AAMVA’s root was not checked: pass the root and intermediate certificates)'}`);
  for (const a of vical.anchors) console.log(`  ${a.state ?? a.country ?? ''}\t${a.name}`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
