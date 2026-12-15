// Reads the sample chip over PACE, for every protocol in the standard on every standardized curve and group,
// with the machine readable zone and with a card access number, then checks that PACE refuses
// the wrong photo page, catches a reply altered on the way, and gives way to Basic Access Control when it must.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unhex, type Bytes } from './bytes';
import { SoftChip, type ChipPace } from './emulator';
import { standardGroup } from './group';
import { SAMPLE_PACE, readSample, samplePassportFiles, samplePassportOptions } from './index';
import { mrzInformation } from './mrz';
import { PACE_PARAMETERS, PACE_PROTOCOLS } from './pace';
import { readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_KEY } from './sample';
import { ChipError } from './session';

const files = samplePassportFiles;
const chip = (pace: ChipPace = SAMPLE_PACE, bac = true) => new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { ...samplePassportOptions(), pace, bac });

for (const [protocol, { name, cipher, agreement, mapping }] of Object.entries(PACE_PROTOCOLS)) {
  for (const [id, parameters] of Object.entries(PACE_PARAMETERS)) {
    const group = standardGroup(Number(id));
    if (group.kind !== agreement) continue;
    // The integrated mapping's point encoding needs a prime that is 3 modulo 4, which NIST P-224's is not.
    if (mapping === 'integrated' && group.kind === 'ECDH' && group.p % 4n !== 3n) continue;
    // The sample chip's static key is on Brainpool P256r1, and the Chip Authentication mapping runs on the key's curve.
    if (mapping === 'chip authentication' && Number(id) !== 13) continue;
    for (const password of mapping === 'generic' && Number(id) !== 13 ? (['MRZ'] as const) : (['MRZ', 'CAN'] as const)) {
      test(`reads the sample passport over PACE: ${name}, ${parameters.name}, ${password}`, async () => {
        const c = new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { ...samplePassportOptions(), pace: { protocol, parameterId: Number(id) }, bac: false, can: '135790' });
        const read = await readPassport(c.transceive, password === 'CAN' ? { can: '135790' } : SAMPLE_KEY, [SAMPLE_ANCHOR]);
        assert.equal(read.access.method, 'PACE');
        assert.equal(read.access.detail, `${cipher}, ${parameters.name}`);
        assert.deepEqual([read.access.mapping, read.access.agreement, read.access.password], [mapping, agreement, password]);
        assert.equal(read.mrz.surname, 'LIMA');
        assert.equal(read.genuine, true);
        assert.equal(read.clone.checks[0].method, mapping === 'chip authentication' ? 'Chip Authentication mapping' : 'Chip Authentication');
        assert.equal(read.clone.ok, true);
        // Selecting the top of the card, reading EF.CardAccess (select and two reads), MSE:Set AT and four General Authenticate steps.
        assert.equal(c.commands - c.protectedCommands, 9);
      });
    }
  }
}

test('the wrong card access number is refused', async () => {
  const c = new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { ...samplePassportOptions(), can: '135790' });
  await assert.rejects(readPassport(c.transceive, { can: '135791' }, [SAMPLE_ANCHOR]), (e) => e instanceof ChipError && /card access number is wrong/.test(e.message));
});

test('a card access number cannot open a chip that only speaks Basic Access Control', async () => {
  const c = new SoftChip(files(), mrzInformation(SAMPLE_KEY));
  await assert.rejects(readPassport(c.transceive, { can: '135790' }, [SAMPLE_ANCHOR]), /only works with PACE/);
});

test('the strongest protocol the chip offers is the one used', async () => {
  const offers = [SAMPLE_PACE, { protocol: '0.4.0.127.0.7.2.2.4.1.1', parameterId: 0 }, { protocol: '0.4.0.127.0.7.2.2.4.2.4', parameterId: 17 }];
  const c = new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { ...samplePassportOptions(), pace: offers });
  const read = await readPassport(c.transceive, SAMPLE_KEY, [SAMPLE_ANCHOR]);
  assert.equal(read.access.detail, 'AES-256, Brainpool P512r1');
  assert.equal(read.access.offered.length, 3);
});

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
