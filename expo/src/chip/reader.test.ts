// Reads the sample chip from end to end, then checks that each way of cheating is caught.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex, type Bytes } from './bytes';
import { SoftChip } from './emulator';
import { mrzInformation } from './mrz';
import { readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';
import { ChipError } from './session';

const files = () => Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
const chip = (f = files()) => new SoftChip(f, mrzInformation(SAMPLE_KEY));

test('reads and verifies the sample passport', async () => {
  const c = chip();
  const read = await readPassport(c.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.mrz.surname, 'LIMA');
  assert.equal(read.mrz.givenNames, 'ANA');
  assert.equal(read.mrz.issuingState, 'BRA');
  assert.equal(read.mrz.checksOk, true);
  assert.equal(read.matchesKey, true);
  assert.deepEqual(read.passive.hashes, [
    { dataGroup: 1, ok: true },
    { dataGroup: 2, ok: true },
  ]);
  assert.equal(read.passive.signatureOk, true);
  assert.equal(read.passive.chainOk, true);
  assert.equal(read.passive.signer, "Sample Document Signer");
  assert.equal(read.passive.scheme, "RSA");
  assert.equal(read.genuine, true);
  assert.equal(read.access.method, "BAC");
  // Looking for EF.CardAccess, selecting the application, the challenge and the authentication.
  assert.equal(c.commands - c.protectedCommands, 4);
  assert.ok(c.protectedCommands > 10);
});

test('the wrong photo page does not open the chip', async () => {
  await assert.rejects(readPassport(chip().transceive, { ...SAMPLE_KEY, birthDate: '910218' }, [SAMPLE_ANCHOR]), ChipError);
});

test('an unprotected read is refused', async () => {
  const c = chip();
  await c.transceive(unhex('00A4040C07A0000002471001'));
  assert.deepEqual(Array.from(await c.transceive(unhex('00B0000004'))), [0x69, 0x82]);
});

test('a changed name on the chip is caught', async () => {
  const f = files();
  f[0x0101] = f[0x0101].slice();
  f[0x0101][10] = 'S'.charCodeAt(0);
  const read = await readPassport(chip(f).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.passive.hashes[0].ok, false);
  assert.equal(read.genuine, false);
});

test('a changed security object is caught', async () => {
  const f = files();
  f[0x011d] = f[0x011d].slice();
  f[0x011d][f[0x011d].length - 5] ^= 1;
  const read = await readPassport(chip(f).transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.passive.signatureOk, false);
  assert.equal(read.genuine, false);
});

test('a signer no trusted country vouches for is caught', async () => {
  const read = await readPassport(chip().transceive, SAMPLE_KEY, []);
  assert.equal(read.passive.signatureOk, true);
  assert.equal(read.passive.chainOk, false);
  assert.equal(read.genuine, false);
});

test('a reply altered on the way is caught', async () => {
  const c = chip();
  let n = 0;
  const flaky = async (command: Bytes) => {
    const reply = await c.transceive(command);
    n += 1;
    if (n === 6) reply[3] ^= 1;
    return reply;
  };
  await assert.rejects(readPassport(flaky, SAMPLE_KEY, [SAMPLE_ANCHOR]), /MAC/);
});
