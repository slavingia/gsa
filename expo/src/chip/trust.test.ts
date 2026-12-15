// The bundled master lists as a trust store: every certificate in it reads, real country signing
// certificates check against each other, and a document signer is only trusted under its own country's CSCA.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex } from './bytes';
import { alpha2 } from './countries';
import { SAMPLE_ANCHOR, SAMPLE_FILES } from './sample';
import { certificateFromPem, issued } from './sig';
import { verifySod } from './sod';
import { listsInLdif } from './ldif';
import { MASTER_LIST_CSCAS } from './masterlist';
import { MASTER_LIST, masterListAnchors, TRUST_LISTS } from './trust';

const sod = unhex(SAMPLE_FILES[0x011d]);
const dgs = { 1: unhex(SAMPLE_FILES[0x0101]), 2: unhex(SAMPLE_FILES[0x0102]) };

test('the master list reads, and each certificate names the country it is filed under', () => {
  const anchors = masterListAnchors();
  assert.ok(anchors.length > 300);
  assert.ok(MASTER_LIST.countries > 80);
  for (const a of anchors) assert.equal(certificateFromPem(a.certificate).name('C').toUpperCase(), a.country);
  assert.equal(alpha2('D'), 'DE');
  assert.equal(alpha2('USA'), 'US');
});

test('real link certificates in the master list check against the CSCA before them', () => {
  // A country renewing its CSCA issues a link certificate for the new key under the old one.
  let links = 0;
  for (const country of ['DE', 'FR', 'NL', 'CH', 'US']) {
    const certs = masterListAnchors()
      .filter((a) => a.country === country)
      .map((a) => certificateFromPem(a.certificate));
    for (const c of certs) if (c.issuer !== c.subject && certs.some((i) => i !== c && issued(i, c))) links++;
  }
  assert.ok(links >= 3, `only ${links} link certificates checked`);
});

test('no country in the master list vouches for the sample signer', () => {
  const p = verifySod(sod, dgs, masterListAnchors(), 'BRA');
  assert.equal(p.signatureOk, true);
  assert.equal(p.chainOk, false);
  assert.equal(p.vouchedBy, null);
  assert.equal(p.issuingCountry, 'BR');
  assert.equal(p.ok, false);
});

test('a signer is trusted only under a CSCA of the issuing state', () => {
  const as = (country: string) => [{ certificate: SAMPLE_ANCHOR, country, source: 'test' }];
  assert.equal(verifySod(sod, dgs, as('DE'), 'BRA').chainOk, false);
  const p = verifySod(sod, dgs, as('BR'), 'BRA');
  assert.equal(p.chainOk, true);
  assert.deepEqual(p.vouchedBy, { country: 'BR', source: 'test', csca: 'Sample Country Signing CA' });
  assert.equal(verifySod(sod, dgs, [...masterListAnchors(), SAMPLE_ANCHOR], 'BRA').vouchedBy?.source, 'sample');
});

test('the lists are merged: each certificate is kept once, and says which lists carry it', () => {
  assert.deepEqual(TRUST_LISTS.map((l) => l.id), ['de', 'nl']);
  assert.equal(new Set(MASTER_LIST_CSCAS.map(([, der]) => der)).size, MASTER_LIST_CSCAS.length);
  assert.equal(MASTER_LIST.certificates, MASTER_LIST_CSCAS.length);
  assert.equal(MASTER_LIST.countries, new Set(MASTER_LIST_CSCAS.map(([country]) => country)).size);
  const both = masterListAnchors().filter((a) => a.source === 'German Master List (BSI) and Dutch Master List (npkd.nl)');
  const onlyDutch = masterListAnchors().filter((a) => a.source === 'Dutch Master List (npkd.nl)');
  assert.ok(both.length > 200 && onlyDutch.length > 10);
  for (const list of TRUST_LISTS) assert.ok(list.certificates <= MASTER_LIST_CSCAS.length && list.countries <= MASTER_LIST.countries);
  // More countries than either list alone.
  assert.ok(MASTER_LIST.countries > Math.max(...TRUST_LISTS.map((l) => l.countries)));
});

test('master lists are found in an ICAO PKD download', () => {
  const one = Buffer.from('a master list, as far as this test goes').toString('base64');
  const two = Buffer.from('x'.repeat(200)).toString('base64');
  const folded = two.match(/.{1,60}/g)!.join('\n ');
  const ldif = `version: 1\n\ndn: cn=CN\\=one,o=ml,c=ZZ,dc=data\nobjectClass: pkdMasterList\npkdMasterListContent:: ${one}\n\ndn: cn=two\nsn: 1\npkdMasterListContent:: ${folded}\npkdVersion: 2\n`;
  const lists = listsInLdif(ldif);
  assert.deepEqual(lists.map((l) => Buffer.from(l).toString()), ['a master list, as far as this test goes', 'x'.repeat(200)]);
  assert.deepEqual(listsInLdif('dn: cn=none\n'), []);
});
