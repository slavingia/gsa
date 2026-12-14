// The bundled German Master List as a trust store: every certificate in it reads, real country signing
// certificates check against each other, and a document signer is only trusted under its own country's CSCA.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex } from './bytes';
import { alpha2 } from './countries';
import { SAMPLE_ANCHOR, SAMPLE_FILES } from './sample';
import { certificateFromPem, issued } from './sig';
import { verifySod } from './sod';
import { MASTER_LIST, masterListAnchors } from './trust';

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
