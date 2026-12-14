// Reads the sample chip over PACE, for each protocol and curve the reader speaks, then checks that PACE refuses
// the wrong photo page, catches a reply altered on the way, and gives way to Basic Access Control when it must.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex, type Bytes } from './bytes';
import { SoftChip, type ChipPace } from './emulator';
import { SAMPLE_PACE, readSample } from './index';
import { mrzInformation } from './mrz';
import { PACE_CURVES, PACE_PROTOCOLS } from './pace';
import { readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';
import { ChipError } from './session';

const files = () => Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;
const chip = (pace: ChipPace = SAMPLE_PACE, bac = true) => new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { pace, bac });

for (const [protocol, { name, cipher }] of Object.entries(PACE_PROTOCOLS)) {
  for (const [id, curve] of Object.entries(PACE_CURVES)) {
    test(`reads the sample passport over PACE: ${name}, ${curve.name}`, async () => {
      const c = chip({ protocol, parameterId: Number(id) }, false);
      const read = await readPassport(c.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
      assert.equal(read.access.method, 'PACE');
      assert.equal(read.access.detail, `${cipher}, ${curve.name}`);
      assert.equal(read.mrz.surname, 'LIMA');
      assert.equal(read.genuine, true);
      // Reading EF.CardAccess (select and two reads), MSE:Set AT and four General Authenticate steps.
      assert.equal(c.commands - c.protectedCommands, 8);
    });
  }
}

test('the story’s sample chip opens with PACE', async () => {
  const read = await readSample();
  assert.equal(read.access.method, 'PACE');
  assert.equal(read.genuine, true);
});

test('PACE refuses the wrong photo page, and the reader does not fall back to BAC', async () => {
  const c = chip();
  await assert.rejects(readPassport(c.transceive, { ...SAMPLE_KEY, birthDate: '910218' }, [SAMPLE_ANCHOR]), (e) => e instanceof ChipError && /wrong/.test(e.message));
  assert.equal(c.protectedCommands, 0);
});

test('a reply altered on the way under AES secure messaging is caught', async () => {
  const c = chip();
  let n = 0;
  const flaky = async (command: Bytes) => {
    const reply = await c.transceive(command);
    n += 1;
    if (n === 12) reply[3] ^= 1;
    return reply;
  };
  await assert.rejects(readPassport(flaky, SAMPLE_KEY, [SAMPLE_ANCHOR]), /MAC/);
});

test('a chip whose PACE fails falls back to Basic Access Control', async () => {
  const c = chip();
  let n = 0;
  // Spoil the chip's answer to the mapping step, as a chip with a PACE fault might.
  const faulty = async (command: Bytes) => {
    const reply = await c.transceive(command);
    if (command[1] === 0x86 && ++n === 2) return Uint8Array.of(0x6a, 0x80);
    return reply;
  };
  const read = await readPassport(faulty, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.access.method, 'BAC');
  assert.equal(read.genuine, true);
});

test('a PACE-only chip refuses Basic Access Control', async () => {
  const c = chip(SAMPLE_PACE, false);
  await c.transceive(unhex('00A4040C07A0000002471001'));
  assert.deepEqual(Array.from(await c.transceive(unhex('0084000008'))), [0x69, 0x82]);
});
