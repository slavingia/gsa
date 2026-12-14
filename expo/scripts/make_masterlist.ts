// Writes src/chip/masterlist.ts: the country signing certificates (CSCAs) a passport's document signer must chain
// to, taken from the German Master List that the BSI publishes. A master list is a CMS SignedData (ICAO Doc 9303,
// Part 12, section 9) whose content is a set of CSCA certificates, signed by a master list signer that the
// publishing country's own CSCA issued. This checks that signature and that chain before writing anything.
//
//     npm run masterlist                 downloads the current list from bsi.bund.de
//     npm run masterlist -- file.zip     uses a list already downloaded (the .zip or the .ml inside it)
//
// Trust in the list itself rests on the download: the BSI page is fetched over HTTPS, and the list must be signed
// by a signer that one of the German CSCAs in the list issued. Nothing here pins the German CSCA independently.
import forge from 'node-forge';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

import { bin, der, digest, issued, kids, oid, parse, readCertificate, verifySignature, type Certificate, type Node } from '../src/chip/sig';

const { asn1 } = forge;
const PAGE = 'https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/ElekAusweise/CSCA/GermanMasterList.html';
const OID = { signedData: '1.2.840.113549.1.7.2', cscaMasterList: '2.23.136.1.1.2', messageDigest: '1.2.840.113549.1.9.4' };

async function download(): Promise<Buffer> {
  const page = await (await fetch(PAGE)).text();
  const link = page.match(/href="([^"]*GermanMasterList\.zip\?__blob=publicationFile[^"]*)"/);
  if (!link) throw new Error(`No link to the master list on ${PAGE}`);
  const url = new URL(link[1].replace(/&amp;/g, '&'), PAGE).toString();
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** The first file in a zip archive. Enough for the BSI's archive, which holds one .ml file. */
function unzip(zip: Buffer): { name: string; data: Buffer } {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a zip archive');
  const cd = zip.readUInt32LE(end + 16);
  if (zip.readUInt32LE(cd) !== 0x02014b50) throw new Error('Bad zip directory');
  const method = zip.readUInt16LE(cd + 10);
  const size = zip.readUInt32LE(cd + 20);
  const name = zip.subarray(cd + 46, cd + 46 + zip.readUInt16LE(cd + 28)).toString();
  const local = zip.readUInt32LE(cd + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const raw = zip.subarray(start, start + size);
  return { name, data: method === 0 ? raw : inflateRawSync(raw) };
}

const time = (n: Node) => (n.type === asn1.Type.UTCTIME ? asn1.utcTimeToDate(bin(n)) : asn1.generalizedTimeToDate(bin(n)));

function validity(cert: Node): { from: Date; until: Date } {
  const tbs = kids(kids(cert)[0]);
  const at = tbs[0].tagClass === asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const [from, until] = kids(tbs[at + 3]).map(time);
  return { from, until };
}

async function main() {
  const arg = process.argv[2];
  let bytes = arg ? readFileSync(arg) : await download();
  let name = arg ?? 'GermanMasterList.zip';
  if (bytes.readUInt32LE(0) === 0x04034b50) ({ name, data: bytes } = unzip(bytes));
  console.log(`Read ${name}, ${bytes.length} bytes`);

  const contentInfo = parse(bytes.toString('binary'));
  if (oid(kids(contentInfo)[0]) !== OID.signedData) throw new Error('The master list is not CMS signed data');
  const signed = kids(kids(kids(contentInfo)[1])[0]);
  const encap = kids(signed[2]);
  if (oid(encap[0]) !== OID.cscaMasterList) throw new Error('The signed content is not a CSCA master list');
  const octets = kids(encap[1])[0];
  const eContent = octets.constructed ? kids(octets).map(bin).join('') : bin(octets);
  const certsNode = signed.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
  const included = certsNode ? kids(certsNode).map(readCertificate) : [];

  // The signature over the list.
  const signerInfo = kids(kids(signed[signed.length - 1])[0]);
  const digestAlgorithm = oid(kids(signerInfo[2])[0]);
  const attrs: Node | undefined = signerInfo[3].tagClass === asn1.Class.CONTEXT_SPECIFIC ? signerInfo[3] : undefined;
  const algorithm = signerInfo[attrs ? 4 : 3];
  const signature = bin(signerInfo[attrs ? 5 : 4]);
  let signedBytes = eContent;
  if (attrs) {
    const md = kids(attrs).find((a) => oid(kids(a)[0]) === OID.messageDigest);
    if (!md || bin(kids(kids(md)[1])[0]) !== digest(digestAlgorithm, eContent)) throw new Error('The master list does not match its signed digest');
    signedBytes = der(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, kids(attrs)));
  }
  const signer = included.find((c) => {
    try {
      return verifySignature(c.spki, algorithm, signedBytes, signature, digestAlgorithm);
    } catch {
      return false;
    }
  });
  if (!signer) throw new Error('No certificate in the master list verifies its signature');
  console.log(`Signed by ${signer.name('CN')} (${signer.name('C')})`);

  // The list's CSCA certificates.
  const list = kids(parse(eContent));
  const certNodes = kids(list[1]);
  const now = new Date();
  const seen = new Set<string>();
  const anchors: { country: string; cert: Certificate; der: string; until: Date }[] = [];
  let expired = 0;
  for (const node of certNodes) {
    const d = der(node);
    if (seen.has(d)) continue;
    seen.add(d);
    const { until } = validity(node);
    if (until < now) {
      expired++;
      continue;
    }
    const cert = readCertificate(node);
    anchors.push({ country: cert.name('C').toUpperCase(), cert, der: d, until });
  }

  // The signer must be vouched for by the publishing country's own CSCA, which is in the list.
  const home = signer.name('C').toUpperCase();
  const voucher = anchors.find((a) => a.country === home && issued(a.cert, signer)) ?? included.map((cert) => ({ cert, country: home })).find((a) => a.cert !== signer && issued(a.cert, signer));
  if (!voucher) throw new Error(`The master list signer is not issued by a ${home} CSCA in the list`);
  console.log(`The signer chains to ${voucher.cert.name('CN')} (${home})`);

  anchors.sort((a, b) => a.country.localeCompare(b.country) || a.until.getTime() - b.until.getTime());
  const countries = [...new Set(anchors.map((a) => a.country))];
  console.log(`${certNodes.length} certificates, ${seen.size} distinct, ${expired} expired and left out, ${anchors.length} kept from ${countries.length} countries`);

  const issuedOn = /(\d{4}-\d{2}-\d{2})/.exec(name)?.[1] ?? now.toISOString().slice(0, 10);
  const out = `// Generated by scripts/make_masterlist.ts (npm run masterlist). Do not edit by hand.
// The country signing certificates (CSCAs) in the German Master List, published by the BSI, whose signature and
// signer were checked when this file was written. Certificates that had already expired were left out.

export const MASTER_LIST = {
  source: 'German Master List (BSI)',
  file: ${JSON.stringify(name)},
  issued: ${JSON.stringify(issuedOn)},
  signer: ${JSON.stringify(`${signer.name('CN')}, ${home}`)},
  countries: ${countries.length},
};

/** Each CSCA as [ISO 3166 alpha-2 country, base64 DER certificate]. */
export const MASTER_LIST_CSCAS: [country: string, der: string][] = [
${anchors.map((a) => `  [${JSON.stringify(a.country)}, '${forge.util.encode64(a.der)}'],`).join('\n')}
];
`;
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'chip', 'masterlist.ts');
  writeFileSync(path, out);
  console.log(`Wrote ${path}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  if (String(e?.cause?.code ?? '').includes('CERT')) console.error('The download failed a TLS check. Behind a proxy that re-signs HTTPS, run with NODE_OPTIONS=--use-system-ca.');
  process.exit(1);
});
