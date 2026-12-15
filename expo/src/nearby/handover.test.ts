import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleHolder } from '../mdoc/sample';
import { MDL_DOCTYPE, MDL_NAMESPACE, type ItemsRequest } from '../mdoc/types';
import { verifyDeviceResponse } from '../mdoc/verify';
import { decode, hex, unhex } from './cbor';
import { bleCarrier, handoverRequest, handoverSelect, parseBleCarrier, parseHandoverSelect, readHandover, StandInTag, type Apdu } from './handover';
import { StandInHolder } from './holder';
import { buildNdef, parseNdef, TNF } from './ndef';
import { readNearby } from './session';

const REQUEST: ItemsRequest = { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { family_name: false, age_over_21: false } } };
const UUID = '0000aaaa-1111-2222-3333-444455556666';
const now = async () => {};

test('NDEF records round-trip, short and long, with and without an id', () => {
  const records = [
    { tnf: TNF.wellKnown, type: 'Hs', id: '', payload: Uint8Array.of(0x15) },
    { tnf: TNF.mime, type: 'application/vnd.bluetooth.le.oob', id: '0', payload: new Uint8Array(300).fill(7) },
    { tnf: TNF.external, type: 'iso.org:18013:deviceengagement', id: 'mdoc', payload: Uint8Array.of(1, 2, 3) },
  ];
  const message = buildNdef(records);
  assert.equal(message[0] & 0xc0, 0x80);
  assert.deepEqual(parseNdef(message), records);
  assert.throws(() => parseNdef(message.slice(0, 20)), /cut short/);
});

test('the Bluetooth carrier says the role and the service, with the UUID in little-endian order', () => {
  const carrier = bleCarrier('peripheral', UUID);
  assert.equal(hex(carrier), '021c001107' + hex(unhex(UUID.replace(/-/g, '')).reverse()));
  assert.deepEqual(parseBleCarrier(carrier), { peripheralServer: true, centralClient: false, peripheralServerUuid: UUID, centralClientUuid: undefined });
  assert.deepEqual(parseBleCarrier(bleCarrier('central', UUID)), { peripheralServer: false, centralClient: true, peripheralServerUuid: undefined, centralClientUuid: UUID });
  assert.equal(parseBleCarrier(bleCarrier('peripheral'), UUID).peripheralServerUuid, UUID);
  assert.throws(() => parseBleCarrier(Uint8Array.of(0x05, 0x07, 0x01)), /cut short/);
});

test('a static handover is read from the tag and the ID is read over the session it sets up', async () => {
  const holder = new StandInHolder(sampleHolder, 'jordan');
  const tag = new StandInTag(holder, 'static', UUID);
  const { kind, engagement } = await readHandover(tag.transceive, { wait: now });
  assert.equal(kind, 'static');
  assert.deepEqual(tag.commands.slice(0, 4), ['00a40400', '00a4000c', '00b00000', '00a4000c']);
  assert.equal(engagement.ble?.peripheralServerUuid, UUID);
  const [select, request] = engagement.handover as [Uint8Array, null];
  assert.equal(request, null);
  assert.deepEqual(parseHandoverSelect(select).engagementBytes, holder.engagementBytes);
  const read = await readNearby(engagement, holder.connect, REQUEST, verifyDeviceResponse);
  assert.equal(read.verified.ok, true, JSON.stringify(read.verified.checks));
  assert.equal(read.verified.elements[MDL_NAMESPACE].family_name, 'Rivera');
  const transcript = decode(read.transcript) as unknown[];
  assert.deepEqual(transcript[2], [select, null]);
});

test('a session that leaves the handover out of the transcript does not verify', async () => {
  const holder = new StandInHolder(sampleHolder, 'jordan');
  const tag = new StandInTag(holder, 'static');
  const { engagement } = await readHandover(tag.transceive, { wait: now });
  await assert.rejects(readNearby({ ...engagement, handover: undefined }, holder.connect, REQUEST, verifyDeviceResponse));
});

test('a negotiated handover selects the service, sends a request and reads the answer', async () => {
  const holder = new StandInHolder(sampleHolder, 'jordan');
  const tag = new StandInTag(holder, 'negotiated');
  const random = Uint8Array.of(0xab, 0xcd);
  const { kind, engagement } = await readHandover(tag.transceive, { uuid: UUID, random, wait: now });
  assert.equal(kind, 'negotiated');
  assert.equal(tag.asked, UUID);
  assert.equal(engagement.ble?.peripheralServerUuid, UUID);
  const [select, request] = engagement.handover as [Uint8Array, Uint8Array];
  assert.deepEqual(request, handoverRequest(UUID, random));
  const hr = parseNdef(request);
  assert.equal(hr[0].type, 'Hr');
  assert.equal(hr[0].payload[0], 0x15);
  assert.deepEqual(parseNdef(hr[0].payload.slice(1)).map((r) => r.type), ['cr', 'ac']);
  assert.equal(parseNdef(select)[0].type, 'Hs');
  const read = await readNearby(engagement, holder.connect, REQUEST, verifyDeviceResponse);
  assert.equal(read.verified.ok, true, JSON.stringify(read.verified.checks));
  assert.deepEqual((decode(read.transcript) as unknown[])[2], [select, request]);
});

test('a negotiated handover without a UUID to offer is refused, and so is a tag that is not NDEF', async () => {
  const holder = new StandInHolder(sampleHolder, 'jordan');
  await assert.rejects(readHandover(new StandInTag(holder, 'negotiated').transceive, { wait: now }), /needs a service UUID/);
  const passport: Apdu = async () => Uint8Array.of(0x6a, 0x82);
  await assert.rejects(readHandover(passport, { wait: now }), /Selecting the NFC application failed \(6a82\)/);
});

test('a handover with no mobile ID in it is refused', () => {
  const noEngagement = buildNdef(parseNdef(handoverSelect(Uint8Array.of(0xa0), 'peripheral', UUID)).slice(0, 2));
  assert.throws(() => parseHandoverSelect(noEngagement), /no mobile ID/);
  assert.throws(() => parseHandoverSelect(buildNdef([{ tnf: TNF.wellKnown, type: 'T', id: '', payload: Uint8Array.of(0) }])), /no handover/);
});
