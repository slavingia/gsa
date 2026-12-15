// Writes src/chip/masterlist.ts and src/chip/COVERAGE.md: the country signing certificates (CSCAs) a document
// signer must chain to, merged from the master lists that countries publish openly. A master list is a CMS
// SignedData (ICAO Doc 9303, Part 12, section 9) whose content is a set of CSCA certificates, signed by a master
// list signer that the publishing country's own CSCA issued. Each list's signature and that chain are checked
// before anything from it is kept, and a certificate that several lists carry is kept once, with all their names.
//
//     npm run masterlist                       downloads the lists this repo bundles (German and Dutch)
//     npm run masterlist -- de=a.zip nl=b.mls  uses lists already downloaded
//     npm run masterlist -- it                 also downloads the Italian list, for local use (see the README)
//     npm run masterlist -- pkd=ml.ldif        also merges the master lists in an ICAO PKD download
//
// Trust in a list rests on its download: each page is fetched over HTTPS, and the list must be signed by a signer
// that one of the publishing country's CSCAs in the list issued. Nothing here pins a CSCA independently.
import forge from 'node-forge';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

import { listsInLdif } from '../src/chip/ldif';
import { bin, der, digest, issued, kids, oid, parse, readCertificate, verifySignature, type Certificate, type Node } from '../src/chip/sig';

const { asn1 } = forge;
const PAGE = 'https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/ElekAusweise/CSCA/GermanMasterList.html';
const OID = { signedData: '1.2.840.113549.1.7.2', cscaMasterList: '2.23.136.1.1.2', messageDigest: '1.2.840.113549.1.9.4', signingTime: '1.2.840.113549.1.9.5' };

type Source = { name: string; country?: string; bundled: boolean; url: string; terms: string; download?: () => Promise<Buffer> };

async function get(url: string): Promise<Buffer> {
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function downloadGerman(): Promise<Buffer> {
  const page = await (await fetch(PAGE)).text();
  const link = page.match(/href="([^"]*GermanMasterList\.zip\?__blob=publicationFile[^"]*)"/);
  if (!link) throw new Error(`No link to the master list on ${PAGE}`);
  return get(new URL(link[1].replace(/&amp;/g, '&'), PAGE).toString());
}

/** Where each list comes from, and what its publisher says about passing it on. Only `bundled` lists are committed. */
const SOURCES: Record<string, Source> = {
  de: { name: 'German Master List (BSI)', country: 'DE', bundled: true, url: PAGE, terms: 'Published by the BSI for download', download: downloadGerman },
  nl: { name: 'Dutch Master List (npkd.nl)', country: 'NL', bundled: true, url: 'https://www.npkd.nl/files/ml/NL_MASTERLIST.mls', terms: 'CC BY 4.0, source npkd.nl' },
  it: { name: 'Italian Master List (csca-ita.interno.gov.it)', country: 'IT', bundled: false, url: 'https://csca-ita.interno.gov.it/certificatiCSCA/IT_MasterListCSCA.zip', terms: 'No terms for passing it on are published, so it is not bundled' },
  pkd: { name: 'ICAO PKD', bundled: false, url: 'https://download.pkd.icao.int', terms: 'Downloaded by hand after accepting ICAO’s terms, so it is not bundled' },
};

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

type Kept = { country: string; cert: Certificate; der: string; from: Date; until: Date };
type List = { signer: Certificate; home: string; signedOn: Date | null; kept: Kept[]; total: number; expired: number };

/** Opens one master list, checks its signature and its signer's chain, and returns its unexpired certificates. */
function readList(bytes: Buffer, now: Date): List {
  const contentInfo = parse(bytes.toString('binary'));
  if (oid(kids(contentInfo)[0]) !== OID.signedData) throw new Error('The master list is not CMS signed data');
  const signed = kids(kids(kids(contentInfo)[1])[0]);
  const encap = kids(signed[2]);
  if (oid(encap[0]) !== OID.cscaMasterList) throw new Error('The signed content is not a CSCA master list');
  const octets = kids(encap[1])[0];
  const eContent = octets.constructed ? kids(octets).map(bin).join('') : bin(octets);
  const certsNode = signed.find((n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0);
  const included = certsNode ? kids(certsNode).map(readCertificate) : [];

  const signerInfo = kids(kids(signed[signed.length - 1])[0]);
  const digestAlgorithm = oid(kids(signerInfo[2])[0]);
  const attrs: Node | undefined = signerInfo[3].tagClass === asn1.Class.CONTEXT_SPECIFIC ? signerInfo[3] : undefined;
  const algorithm = signerInfo[attrs ? 4 : 3];
  const signature = bin(signerInfo[attrs ? 5 : 4]);
  let signedBytes = eContent;
  let signedOn: Date | null = null;
  if (attrs) {
    const md = kids(attrs).find((a) => oid(kids(a)[0]) === OID.messageDigest);
    if (!md || bin(kids(kids(md)[1])[0]) !== digest(digestAlgorithm, eContent)) throw new Error('The master list does not match its signed digest');
    signedBytes = der(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, kids(attrs)));
    const at = kids(attrs).find((a) => oid(kids(a)[0]) === OID.signingTime);
    if (at) signedOn = time(kids(kids(at)[1])[0]);
  }
  const signer = included.find((c) => {
    try {
      return verifySignature(c.spki, algorithm, signedBytes, signature, digestAlgorithm);
    } catch {
      return false;
    }
  });
  if (!signer) throw new Error('No certificate in the master list verifies its signature');

  const certNodes = kids(kids(parse(eContent))[1]);
  const seen = new Set<string>();
  const kept: Kept[] = [];
  let expired = 0;
  for (const node of certNodes) {
    const d = der(node);
    if (seen.has(d)) continue;
    seen.add(d);
    const { from, until } = validity(node);
    if (until < now) {
      expired++;
      continue;
    }
    const cert = readCertificate(node);
    kept.push({ country: cert.name('C').toUpperCase(), cert, der: d, from, until });
  }

  // The signer must be vouched for by the publishing country's own CSCA, which is in the list.
  const home = signer.name('C').toUpperCase();
  const voucher = kept.find((a) => a.country === home && issued(a.cert, signer)) ?? included.map((cert) => ({ cert })).find((a) => a.cert !== signer && issued(a.cert, signer));
  if (!voucher) throw new Error(`The master list signer is not issued by a ${home} CSCA in the list`);
  return { signer, home, signedOn, kept, total: certNodes.length, expired };
}

async function main() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const asked = new Map<string, string | null>();
  for (const arg of process.argv.slice(2)) {
    const [id, file] = arg.split('=');
    if (!SOURCES[id]) throw new Error(`Unknown list "${id}". Known: ${Object.keys(SOURCES).join(', ')}`);
    asked.set(id, file ?? null);
  }
  for (const [id, source] of Object.entries(SOURCES)) if (source.bundled && !asked.has(id)) asked.set(id, null);

  const merged = new Map<string, Kept & { lists: Set<string> }>();
  const lists: { id: string; source: string; file: string; issued: string; retrieved: string; signer: string; certificates: number; countries: number; url: string; terms: string; bundled: boolean }[] = [];
  for (const id of Object.keys(SOURCES).filter((k) => asked.has(k))) {
    const source = SOURCES[id];
    const file = asked.get(id);
    if (!file && id === 'pkd') throw new Error('The ICAO PKD is downloaded by hand: pass pkd=<the master list .ldif file>');
    let bytes = file ? readFileSync(file) : await (source.download ?? (() => get(source.url)))();
    let name = file ? basename(file) : basename(new URL(source.url).pathname);
    if (bytes.readUInt32LE(0) === 0x04034b50) ({ name, data: bytes } = unzip(bytes));
    const parts = id === 'pkd' ? listsInLdif(bytes.toString('latin1')).map((b) => Buffer.from(b)) : [bytes];
    if (!parts.length) throw new Error(`${name} holds no master list`);
    const mine = new Set<string>();
    let newest: Date | null = null;
    const signers: string[] = [];
    for (const part of parts) {
      let list: List;
      try {
        list = readList(part, now);
      } catch (e) {
        if (id !== 'pkd') throw e;
        console.log(`  Skipped one list in ${name}: ${e instanceof Error ? e.message : e}`);
        continue;
      }
      if (source.country && list.home !== source.country) throw new Error(`${name} is signed for ${list.home}, not ${source.country}`);
      signers.push(`${list.signer.name('CN')}, ${list.home}`);
      if (list.signedOn && (!newest || list.signedOn > newest)) newest = list.signedOn;
      for (const k of list.kept) {
        const entry = merged.get(k.der) ?? { ...k, lists: new Set<string>() };
        entry.lists.add(id);
        merged.set(k.der, entry);
        mine.add(k.der);
      }
      console.log(`${source.name}: ${name}, signed by ${list.signer.name('CN')} (${list.home}), ${list.total} certificates, ${list.expired} expired and left out, ${list.kept.length} kept`);
    }
    const issuedOn = newest?.toISOString().slice(0, 10) ?? /(\d{4}-\d{2}-\d{2})/.exec(name)?.[1] ?? today;
    const countries = new Set([...mine].map((d) => merged.get(d)!.country)).size;
    lists.push({ id, source: source.name, file: name, issued: issuedOn, retrieved: today, signer: [...new Set(signers)].join('; '), certificates: mine.size, countries, url: source.url, terms: source.terms, bundled: source.bundled });
  }

  const anchors = [...merged.values()].sort((a, b) => a.country.localeCompare(b.country) || a.until.getTime() - b.until.getTime() || a.der.localeCompare(b.der));
  const countries = [...new Set(anchors.map((a) => a.country))];
  console.log(`${anchors.length} distinct certificates from ${countries.length} countries`);
  const unbundled = lists.filter((l) => !l.bundled);
  if (unbundled.length) console.log(`Not for committing: this run includes ${unbundled.map((l) => l.source).join(' and ')}.`);

  const out = `// Generated by scripts/make_masterlist.ts (npm run masterlist). Do not edit by hand.
// The country signing certificates (CSCAs) in the master lists below, each of whose signature and signer were
// checked when this file was written. Certificates that had already expired were left out, and a certificate
// that several lists carry is here once. Certificates from the Dutch list are passed on as they are under
// CC BY 4.0: source npkd.nl, retrieved on the date below.

/** The lists merged here: where each came from, when it was signed and fetched, and what its publisher says about passing it on. */
export const TRUST_LISTS = ${JSON.stringify(
    lists.map(({ bundled: _, ...l }) => l),
    null,
    2,
  )};

export const MASTER_LIST = {
  source: ${JSON.stringify(lists.map((l) => l.source).join(' and '))},
  issued: ${JSON.stringify(lists.map((l) => l.issued).sort().pop())},
  countries: ${countries.length},
  certificates: ${anchors.length},
};

/** Each CSCA as [ISO 3166 alpha-2 country, base64 DER certificate, the ids of the lists that carry it]. */
export const MASTER_LIST_CSCAS: [country: string, der: string, lists: string][] = [
${anchors.map((a) => `  [${JSON.stringify(a.country)}, '${forge.util.encode64(a.der)}', '${[...a.lists].join(',')}'],`).join('\n')}
];
`;
  const here = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'chip');
  writeFileSync(join(here, 'masterlist.ts'), out);

  const rows = countries.map((country) => {
    const mine = anchors.filter((a) => a.country === country);
    const from = [...new Set(mine.flatMap((a) => [...a.lists]))].sort().map((id) => id.toUpperCase());
    const newest = mine.map((a) => a.from).sort((a, b) => b.getTime() - a.getTime())[0];
    return `| ${country} | ${mine.length} | ${from.join(', ')} | ${newest.toISOString().slice(0, 10)} |`;
  });
  const coverage = `# Which countries' documents the chip reader can vouch for

Generated by \`npm run masterlist\`. Do not edit by hand.

A document's signer is trusted only if a country signing certificate (CSCA) of its issuing state is in this table.
${anchors.length} certificates from ${countries.length} issuing states, merged from:

${lists.map((l) => `- **${l.source}** (${l.id.toUpperCase()}), signed ${l.issued}, fetched ${l.retrieved} from ${l.url}. ${l.certificates} certificates from ${l.countries} states. ${l.terms}.`).join('\n')}

A list is one country's record of the certificates it has checked. It is not a statement by any country in the
table, and no country, nor ICAO, has reviewed or endorsed this concept.

| Issuing state | CSCAs | Lists that carry them | Newest certificate valid from |
| --- | --- | --- | --- |
${rows.join('\n')}
`;
  writeFileSync(join(here, 'COVERAGE.md'), coverage);
  console.log(`Wrote ${join(here, 'masterlist.ts')} and COVERAGE.md`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  if (String(e?.cause?.code ?? '').includes('CERT')) console.error('The download failed a TLS check. Behind a proxy that re-signs HTTPS, run with NODE_OPTIONS=--use-system-ca.');
  process.exit(1);
});
