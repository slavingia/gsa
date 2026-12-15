// Security objects signed by OpenSSL, one for each signature scheme, read off a chip and checked. Then the same
// object with one bit changed, and with the wrong country certificate, which must both fail.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex, type Bytes } from './bytes';
import { SoftChip } from './emulator';
import { FIXTURES } from './fixtures';
import { mrzInformation } from './mrz';
import { readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';
import { verifySod } from './sod';

const files = (sod: Bytes) => ({ ...Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])), 0x011d: sod }) as Record<number, Bytes>;
const dg = { 1: unhex(SAMPLE_FILES[0x0101]), 2: unhex(SAMPLE_FILES[0x0102]) };
const named = (name: string) => FIXTURES.find((f) => f.name === name)!;

for (const f of FIXTURES) {
  test(f.name, async () => {
    const read = await readPassport(new SoftChip(files(unhex(f.sod)), mrzInformation(SAMPLE_KEY)).transceive, SAMPLE_KEY, [f.anchor]);
    assert.equal(read.passive.hashesOk, true);
    assert.equal(read.passive.signatureOk, true);
    assert.equal(read.passive.chainOk, true);
    assert.equal(read.passive.signer, 'Sample Document Signer');
    assert.equal(read.passive.signerCountry, 'ZZ');
    assert.equal(read.passive.signerValid, true);
    assert.equal(read.passive.revocation, 'not checked');
    assert.equal(read.ldsVersion, f.lds ?? '1.7');
    assert.equal(read.clone.ok, null);
    assert.equal(read.genuine, true);

    const bent = unhex(f.sod);
    bent[bent.length - 3] ^= 0x04;
    let bentOk: boolean | null = false;
    try {
      bentOk = verifySod(bent, dg, [f.anchor]).signatureOk;
    } catch {}
    assert.equal(bentOk, false);
    assert.equal(verifySod(unhex(f.sod), dg, [SAMPLE_ANCHOR]).chainOk, false);
    const other = FIXTURES.find((o) => o !== f)!;
    assert.equal(verifySod(unhex(f.sod), dg, [other.anchor]).chainOk, false);
  });
}

test('a signer whose certificate has run out, or has not started, is caught', () => {
  const f = FIXTURES[0];
  const at = (now: string) => verifySod(unhex(f.sod), dg, [f.anchor], undefined, { now: new Date(now) });
  const now = at(new Date().toISOString());
  assert.equal(now.ok, true);
  assert.ok(now.signerValidity.from < now.signerValidity.until);
  const late = at('2099-01-01T00:00:00Z');
  assert.deepEqual([late.signatureOk, late.chainOk, late.signerValid, late.ok], [true, true, false, false]);
  const early = at('2001-01-01T00:00:00Z');
  assert.deepEqual([early.signerValid, early.cscaValid, early.ok], [false, false, false]);
});

test('a revocation list from the country is checked when one is given', () => {
  const f = named('A signer the country has since revoked');
  const check = (crls: string[], now?: Date) => verifySod(unhex(f.sod), dg, [f.anchor], undefined, { crls: crls.map(unhex), now });
  assert.deepEqual([check([]).revocation, check([]).ok], ['not checked', true]);
  assert.deepEqual([check([f.cleanCrl!]).revocation, check([f.cleanCrl!]).ok], ['not revoked', true]);
  assert.deepEqual([check([f.revokedCrl!]).revocation, check([f.revokedCrl!]).ok], ['revoked', false]);
  assert.equal(check([f.cleanCrl!, f.revokedCrl!]).revocation, 'revoked');
  // A list signed by some other country says nothing about this signer, and neither does one that is out of date.
  assert.equal(verifySod(unhex(FIXTURES[0].sod), dg, [FIXTURES[0].anchor], undefined, { crls: [unhex(f.revokedCrl!)] }).revocation, 'not checked');
  assert.equal(check([f.cleanCrl!], new Date('2190-01-01T00:00:00Z')).revocation, 'not checked');
  const bent = unhex(f.revokedCrl!);
  bent[bent.length - 3] ^= 1;
  assert.equal(verifySod(unhex(f.sod), dg, [f.anchor], undefined, { crls: [bent] }).revocation, 'not checked');
});
