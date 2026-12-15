// The reader over a phone's radio, with the radio stood in for by the sample chip in each platform's shape.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { concat, tlv, unhex, type Bytes } from './bytes';
import { SoftChip } from './emulator';
import { samplePassportOptions } from './index';
import { mrzInformation } from './mrz';
import { faceImage, readPassport } from './reader';
import { SAMPLE_ANCHOR, SAMPLE_FILES, SAMPLE_KEY } from './sample';
import { basicAccessControl, readFile } from './session';
import { radioTransceive, type Radio } from './transport';

const files = () => Object.fromEntries(Object.entries(SAMPLE_FILES).map(([id, h]) => [id, unhex(h)])) as Record<number, Bytes>;

function radio(os: Radio['os'], chip: SoftChip): Radio {
  const raw = async (bytes: number[]) => Array.from(await chip.transceive(Uint8Array.from(bytes)));
  return {
    os,
    transceive: raw,
    sendCommandApdu: async (bytes) => {
      const reply = await raw(bytes);
      return { response: reply.slice(0, -2), sw1: reply[reply.length - 2], sw2: reply[reply.length - 1] };
    },
  };
}

for (const os of ['ios', 'android'] as const) {
  test(`reads the sample passport over the ${os} radio`, async () => {
    const steps: string[] = [];
    const read = await readPassport(radioTransceive(radio(os, new SoftChip(files(), mrzInformation(SAMPLE_KEY), undefined, { ...samplePassportOptions(), pace: undefined }))), SAMPLE_KEY, [SAMPLE_ANCHOR], undefined, (s) => steps.includes(s) || steps.push(s));
    assert.equal(read.genuine, true);
    assert.deepEqual(steps, ['opening', 'signature', 'copy', 'details', 'photo', 'checking']);
  });
}

test('reads a file longer than a plain read can reach', async () => {
  const body = new Uint8Array(40000).map((_, i) => (i * 7 + (i >> 8)) & 0xff);
  const big = tlv(0x75, body);
  const chip = new SoftChip({ ...files(), 0x0102: big }, mrzInformation(SAMPLE_KEY));
  const session = await basicAccessControl(chip.transceive, mrzInformation(SAMPLE_KEY));
  let last = 0;
  const got = await readFile(chip.transceive, session, 0x0102, (have) => (last = have));
  assert.equal(got.length, big.length);
  assert.deepEqual(got, big);
  assert.equal(last, big.length);
});

test('finds the photo inside the face file', () => {
  const header = Uint8Array.from({ length: 80 }, (_, i) => i);
  const jpeg = concat(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), new Uint8Array(20), Uint8Array.of(0xff, 0xd9));
  assert.equal(faceImage(concat(header, jpeg))?.kind, 'JPEG');
  assert.ok(faceImage(concat(header, jpeg))?.uri.startsWith('data:image/jpeg;base64,/9j/'));
  assert.equal(faceImage(concat(header, Uint8Array.of(0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20), new Uint8Array(20)))?.kind, 'JPEG 2000');
  assert.equal(faceImage(unhex(SAMPLE_FILES[0x0102])), null);
});
