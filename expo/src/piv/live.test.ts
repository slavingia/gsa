import assert from 'node:assert/strict';
import test from 'node:test';

import { fromBinary, toBinary } from '../chip/bytes';
import { issued, parse, readCertificate } from '../chip/sig';
import { FPKI } from './fpki';
import { checkRevocation, revocationCache, webHttp } from './revocation';
import { describe, statusUrls, validity } from './x509';

const live = process.env.FPKI_LIVE === '1';
const b64 = (s: string) => fromBinary(globalThis.atob(s));
const all = [b64(FPKI.root), ...FPKI.cas.map(b64)];
const nodes = all.map((der) => ({ der, node: parse(toBinary(der)) }));

const WANTED = [
  'OCIO CA',
  'DHS CA4',
  'Federal Bridge CA G4',
  'DoD Root CA 3',
  'DOD ID CA-',
  'U.S. Department of State PIV CA3',
  'U.S. Department of Education Agency CA - G5',
  'Entrust Managed Services SSP CA',
  'XTec SSP CA 1',
];

function pick(name: string, now: Date) {
  for (const c of nodes) {
    if (!describe(c.node).startsWith(name)) continue;
    const { from, until } = validity(c.node);
    if (from > now || until < now) continue;
    const cert = readCertificate(c.node);
    const issuer = nodes.find((i) => i !== c && issued(readCertificate(i.node), cert));
    if (issuer) return { subject: c, issuer };
  }
  return undefined;
}

test('real Federal PKI and DoD certificates answer from their live status services', { skip: !live && 'set FPKI_LIVE=1 to ask the live services', timeout: 180_000 }, async () => {
  const now = new Date();
  const http = webHttp();
  const cache = revocationCache();
  const rows: string[] = [];
  let good = 0;
  for (const name of WANTED) {
    const found = pick(name, now);
    if (!found) {
      rows.push(`| ${name} | not in the bundle, or out of date | | | |`);
      continue;
    }
    const urls = statusUrls(found.subject.node);
    for (const only of ['ocsp', 'crl'] as const) {
      if (!urls[only].length) continue;
      const r = await checkRevocation(found.subject.der, found.issuer.der, { http, now, only, random: (n) => crypto.getRandomValues(new Uint8Array(n)), cache: only === 'crl' ? cache : undefined });
      if (r.state === 'good') good++;
      const host = r.url ? new URL(r.url).host : urls[only].map((u) => new URL(u).host).join(', ');
      rows.push(`| ${describe(found.subject.node)} | ${describe(found.issuer.node)} | ${only.toUpperCase()} ${host} | ${r.state}${r.responder ? `, signed by ${r.responder}` : ''} | ${r.ms ?? '-'} ms${r.nextUpdate ? `, next update ${r.nextUpdate.toISOString().slice(0, 16)}Z` : ''}${r.state === 'unreachable' ? ` (${r.detail.slice(0, 120)})` : ''} |`);
    }
  }
  console.log(`\nAsked ${now.toISOString()}\n\n| Certificate | Issued by | Asked | Answer | Time |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`);
  assert.ok(good >= 3, 'at least three live answers verified up to the issuing CA');
});
