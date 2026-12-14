// Fetches AAMVA's current Verified Issuer Certificate Authority List (VICAL, ISO 18013-5 Annex C) from its Digital
// Trust Service, checks that AAMVA signed it, and writes it into src/mdoc/vical.ts for a local build.
//
//     npm run vical                 fetch the current list
//     npm run vical -- file.cbor    use a list already downloaded
//
// By downloading a VICAL you agree to AAMVA's terms for relying parties
// (https://www.aamva.org/identity/mobile-driver-license-digital-trust-service/relying-parties/terms-and-conditions-for-relying-parties).
// They do not allow republishing it, so do not commit the vical.ts this writes or a web build made with it.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fromBinary, hex } from '../src/chip/bytes';
import { parseVical } from '../src/mdoc/trust';
import { readCert, signedBy } from '../src/mdoc/x509';
import forge from 'node-forge';

const SITE = 'https://vical.dts.aamva.org';

async function get(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const pem = (b: Uint8Array) => {
  const s = new TextDecoder().decode(b);
  return s.includes('BEGIN CERTIFICATE') ? fromBinary(forge.util.decode64(s.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''))) : b;
};

async function main() {
  let bytes: Uint8Array;
  let from: string;
  if (process.argv[2]) {
    from = process.argv[2];
    bytes = new Uint8Array(readFileSync(from));
  } else {
    const page = new TextDecoder().decode(await get(`${SITE}/currentVical`));
    const path = page.match(/href="(\/vical\/vc\/[^"]+)"/)?.[1];
    if (!path) throw new Error('No VICAL link on the current VICAL page');
    from = SITE + path;
    bytes = await get(from);
  }
  const vical = parseVical(bytes);
  if (!vical.signatureOk || !vical.signer) throw new Error('The VICAL’s signature does not match the certificate it carries');

  // The signer must be AAMVA's: the VICAL signer AAMVA publishes, under AAMVA's root and intermediate.
  const signer = readCert(vical.signer);
  const [root, intermediate, published] = await Promise.all(['ca', 'ca_intermediate', 'vicalsigner'].map(async (c) => readCert(pem(await get(`${SITE}/certificates/${c}`)))));
  const chained = signedBy(intermediate, root) && signedBy(signer, intermediate);
  if (!chained && hex(published.der) !== hex(signer.der)) throw new Error(`The VICAL was signed by ${signer.subjectNames.CN}, which is not AAMVA’s signer`);
  const now = new Date();
  if (now < signer.notBefore || now > signer.notAfter) throw new Error('AAMVA’s VICAL signer certificate is out of date');

  const out = `// Written by scripts/make_vical.ts (npm run vical) from ${from}. Do not edit by hand.
// AAMVA's terms for its Digital Trust Service do not allow republishing the list: do not commit this file with the list
// in it, or a web build made with it. \`git checkout src/mdoc/vical.ts\` puts back the empty copy.

/** AAMVA's VICAL as fetched (a COSE_Sign1, hex), or empty when none has been fetched. */
export const VICAL_HEX: string = '${hex(bytes)}';
`;
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'mdoc', 'vical.ts'), out);
  console.log(`${vical.provider}, ${vical.issued}: ${vical.anchors.length} issuers, signed by ${signer.subjectNames.CN}${chained ? ' under AAMVA’s root' : ''}`);
  for (const a of vical.anchors) console.log(`  ${a.state ?? a.country ?? ''}\t${a.name}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
