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

for (const f of FIXTURES) {
  test(f.name, async () => {
    const read = await readPassport(new SoftChip(files(unhex(f.sod)), mrzInformation(SAMPLE_KEY)).transceive, SAMPLE_KEY, [f.anchor]);
    assert.equal(read.passive.hashesOk, true);
    assert.equal(read.passive.signatureOk, true);
    assert.equal(read.passive.chainOk, true);
    assert.equal(read.passive.signer, 'Sample Document Signer');
    assert.equal(read.passive.signerCountry, 'ZZ');
    assert.equal(read.genuine, true);

    const dg = { 1: unhex(SAMPLE_FILES[0x0101]), 2: unhex(SAMPLE_FILES[0x0102]) };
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
