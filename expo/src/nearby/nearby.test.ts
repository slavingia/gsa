// The in-person reader against the example engagement in ISO/IEC 18013-5 Annex D, and against the stand-in holder,
// directly and through a simulated Bluetooth GATT server with the standard's framing.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { p256 } from '@noble/curves/nist.js';

import { sampleHolder } from '../mdoc/sample';
import { MDL_DOCTYPE, MDL_NAMESPACE, type ItemsRequest, type SampleHolder, type VerifyDeviceResponse } from '../mdoc/types';
import { verifyDeviceResponse } from '../mdoc/verify';
import { decode, encode, fromBase64, hex, same, toBase64, unhex, unwrap, type Bytes } from './cbor';
import { parseEngagement, parseMdocUri, uuidBytes, uuidString } from './engagement';
import { bleIdent, CENTRAL_CLIENT, Joiner, PERIPHERAL_SERVER, pieceSize, split, STATE_END, STATE_START } from './frames';
import { gattTransport, type GattLink } from './gatt';
import { parseDeviceRequest, StandInHolder, standInFor } from './holder';
import { Cipher, coseKeyBytes, deviceRequest, iv, newKeyPair, readNearby, sessionKeys, sessionTranscript, uncompressed, type Transport } from './session';

// DeviceEngagement from ISO/IEC 18013-5:2021 Annex D.2.1: version 1.0, cipher suite 1, the holder's P-256 key, and
// BLE in mdoc central client mode with UUID 45efef74-2b2c-4837-a9a3-b0e1d05a6917.
const ANNEX_D_ENGAGEMENT =
  'a30063312e30018201d818584ba4010220012158205a88d182bce5f42efa59943f33359d2e8a968ff289d93e5fa444b624343167fe225820b16e8cf858ddc7690407ba61d4c338237a8cfcf3de6aa672fc60a557aa32fc670281830201a300f401f50b5045efef742b2c4837a9a3b0e1d05a6917';

const REQUEST: ItemsRequest = { docType: MDL_DOCTYPE, nameSpaces: { [MDL_NAMESPACE]: { family_name: false, given_name: false, age_over_21: false, portrait: false } } };

test('parses the engagement in Annex D', () => {
  const e = parseEngagement(unhex(ANNEX_D_ENGAGEMENT));
  assert.equal(e.version, '1.0');
  assert.equal(e.cipherSuite, 1);
  assert.equal(hex(e.deviceKey.x), '5a88d182bce5f42efa59943f33359d2e8a968ff289d93e5fa444b624343167fe');
  assert.equal(hex(e.deviceKey.y), 'b16e8cf858ddc7690407ba61d4c338237a8cfcf3de6aa672fc60a557aa32fc67');
  // The key is a real point on P-256, which the bytes would not be if any were wrong.
  p256.Point.fromBytes(uncompressed(e.deviceKey)).assertValidity();
  assert.deepEqual(e.ble, { peripheralServer: false, centralClient: true, peripheralServerUuid: undefined, centralClientUuid: '45efef74-2b2c-4837-a9a3-b0e1d05a6917', deviceAddress: undefined });
  assert.deepEqual(e.others, []);
});

test('reads an mdoc: URI and turns away anything else', () => {
  const bytes = unhex(ANNEX_D_ENGAGEMENT);
  const uri = `mdoc:${toBase64(bytes, true)}`;
  assert.ok(!uri.includes('=') && !uri.includes('+') && !uri.includes('/'));
  assert.ok(same(parseMdocUri(uri).bytes, bytes));
  assert.ok(same(parseMdocUri(`  MDOC:${toBase64(bytes, true)}\n`).bytes, bytes));
  assert.throws(() => parseMdocUri('https://example.com'), /not a mobile ID/);
  assert.throws(() => parseMdocUri('mdoc:oQBjMi4w'), /version 2.0 is not supported/); // {0: "2.0"}
});

test('base64 round trips at every length', () => {
  for (let n = 0; n < 40; n++) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 0xff);
    assert.ok(same(fromBase64(toBase64(b)), b));
    assert.ok(same(fromBase64(toBase64(b, true)), b));
    assert.equal(toBase64(b), Buffer.from(b).toString('base64'));
  }
});

test('UUIDs go both ways', () => {
  const s = '45efef74-2b2c-4837-a9a3-b0e1d05a6917';
  assert.equal(uuidString(uuidBytes(s)), s);
});

test('both sides derive the same session keys, and a different transcript gives different ones', () => {
  const reader = newKeyPair();
  const device = newKeyPair();
  const t = sessionTranscript(unhex(ANNEX_D_ENGAGEMENT), coseKeyBytes(reader.publicKey));
  const a = sessionKeys(reader.privateKey, device.publicKey, t);
  const b = sessionKeys(device.privateKey, reader.publicKey, t);
  assert.ok(same(a.skReader, b.skReader) && same(a.skDevice, b.skDevice));
  assert.ok(!same(a.skReader, a.skDevice));
  const other = sessionKeys(reader.privateKey, device.publicKey, sessionTranscript(unhex(ANNEX_D_ENGAGEMENT), coseKeyBytes(device.publicKey)));
  assert.ok(!same(other.skReader, a.skReader));
});

test('the SessionTranscript is the two tagged byte strings and a null handover', () => {
  const readerKey = coseKeyBytes(newKeyPair().publicKey);
  const t = decode(sessionTranscript(unhex(ANNEX_D_ENGAGEMENT), readerKey)) as unknown[];
  assert.equal(t.length, 3);
  assert.equal(hex(unwrap(t[0])), ANNEX_D_ENGAGEMENT);
  assert.ok(same(unwrap(t[1]), readerKey));
  assert.equal(t[2], null);
});

test('the IV is the sender identifier then a counter from 1', () => {
  assert.equal(hex(iv('reader', 1)), '000000000000000000000001');
  assert.equal(hex(iv('device', 1)), '000000000000000100000001');
  assert.equal(hex(iv('device', 258)), '000000000000000100000102');
  const key = new Uint8Array(32).fill(7);
  const send = new Cipher(key, 'reader');
  const hear = new Cipher(key, 'reader');
  for (const n of [0, 1, 100]) assert.ok(same(hear.decrypt(send.encrypt(new Uint8Array(n).fill(n))), new Uint8Array(n).fill(n)));
  // Out of step, the counter no longer matches and the tag fails.
  send.encrypt(Uint8Array.of(1));
  assert.throws(() => hear.decrypt(send.encrypt(Uint8Array.of(2))));
});

test('a DeviceRequest carries the ItemsRequest as asked', () => {
  const bytes = deviceRequest(REQUEST);
  const dr = decode(bytes) as Map<string, unknown>;
  assert.equal(dr.get('version'), '1.0');
  assert.deepEqual(parseDeviceRequest(bytes), [REQUEST]);
});

/** A SampleHolder that answers fixed bytes and remembers the transcript it was given. */
function recording() {
  const seen: { transcript?: Bytes; request?: ItemsRequest; response: Bytes } = { response: encode(new Map([['version', '1.0']])) };
  const holder: SampleHolder = async ({ request, sessionTranscript }) => {
    seen.transcript = sessionTranscript;
    seen.request = request;
    return seen.response;
  };
  const verify: VerifyDeviceResponse = async (response, transcript) => ({
    ok: same(response, seen.response) && !!seen.transcript && same(transcript, seen.transcript),
    docType: MDL_DOCTYPE,
    issuer: { name: 'Test', trusted: true, trustSource: 'sample' },
    elements: {},
    validity: { signed: '', validFrom: '', validUntil: '' },
    checks: [],
  });
  return { seen, holder, verify };
}

test('reads the stand-in holder end to end, and both sides agree on the transcript', async () => {
  const { seen, holder, verify } = recording();
  const standIn = new StandInHolder(holder);
  const engagement = parseMdocUri(standIn.uri);
  assert.equal(engagement.ble?.peripheralServer, true);
  assert.equal(standInFor(engagement), standIn);
  const steps: string[] = [];
  const read = await readNearby(engagement, standIn.connect, REQUEST, verify, { onStep: (s) => steps.push(s) });
  assert.equal(read.verified.ok, true);
  assert.deepEqual(seen.request, REQUEST);
  assert.ok(same(read.response, seen.response));
  assert.deepEqual(steps, ['connecting', 'asking', 'checking']);
  assert.equal(standIn.ended, true);
});

test('a reader with the wrong holder key cannot be answered', async () => {
  const { holder, verify } = recording();
  const standIn = new StandInHolder(holder);
  const wrong = { ...standIn.engagement, deviceKey: parseEngagement(new StandInHolder(holder).engagementBytes).deviceKey };
  await assert.rejects(readNearby(wrong, standIn.connect, REQUEST, verify), /status 10/);
  assert.equal(standIn.ended, true);
});

test('a reply that was tampered with is refused', async () => {
  const { holder, verify } = recording();
  const standIn = new StandInHolder(holder);
  const connect = async (): Promise<Transport> => {
    const t = await standIn.connect();
    return {
      ...t,
      exchange: async (m) => {
        const reply = decode(await t.exchange(m)) as Map<string, Bytes>;
        reply.get('data')![0] ^= 1;
        return encode(reply);
      },
    };
  };
  await assert.rejects(readNearby(standIn.engagement, connect, REQUEST, verify), /could not be decrypted/);
});

test('splits messages for the MTU and joins them back', () => {
  for (const mtu of [23, 185, 517]) {
    for (const n of [0, 1, pieceSize(mtu) - 1, pieceSize(mtu), pieceSize(mtu) + 1, 5000]) {
      const msg = Uint8Array.from({ length: n }, (_, i) => i & 0xff);
      const pieces = split(msg, mtu);
      assert.equal(pieces.length, Math.max(1, Math.ceil(n / pieceSize(mtu))));
      for (const p of pieces) assert.ok(p.length <= mtu - 3);
      pieces.slice(0, -1).forEach((p) => assert.equal(p[0], 0x01));
      assert.equal(pieces[pieces.length - 1][0], 0x00);
      const j = new Joiner();
      const out = pieces.map((p) => j.push(p));
      assert.ok(out.slice(0, -1).every((x) => x === null));
      assert.ok(same(out[out.length - 1]!, msg));
    }
  }
  assert.throws(() => new Joiner().push(Uint8Array.of(0x07, 1)), /continuation flag/);
});

test('BLEIdent is 16 bytes and depends on the key', () => {
  const a = bleIdent(coseKeyBytes(newKeyPair().publicKey));
  assert.equal(a.length, 16);
  assert.ok(!same(a, bleIdent(coseKeyBytes(newKeyPair().publicKey))));
});

/** A GATT server for the stand-in holder, with the standard's characteristics and framing. */
async function gattServer(standIn: StandInHolder, mtu: number) {
  const holder = await standIn.connect();
  const listeners = new Map<string, (v: Bytes) => void>();
  const joiner = new Joiner();
  const states: number[] = [];
  let writes = 0;
  const link: GattLink = {
    mtu,
    read: async (c) => {
      assert.equal(c, CENTRAL_CLIENT.ident);
      return bleIdent(standIn.engagement.deviceKeyBytes);
    },
    write: async (c, value) => {
      if (c === PERIPHERAL_SERVER.state) return void states.push(value[0]);
      assert.equal(c, PERIPHERAL_SERVER.client2Server);
      assert.ok(value.length <= mtu - 3);
      writes += 1;
      const whole = joiner.push(value);
      if (whole) {
        const reply = await holder.exchange(whole);
        setTimeout(() => split(reply, mtu).forEach((p) => listeners.get(PERIPHERAL_SERVER.server2Client)?.(p)), 1);
      }
    },
    subscribe: (c, on) => {
      listeners.set(c, on);
      return () => listeners.delete(c);
    },
    disconnect: async () => holder.close(),
  };
  return { link, states, writes: () => writes, listeners };
}

test('reads the stand-in holder over simulated Bluetooth at a small MTU', async () => {
  const { seen, holder, verify } = recording();
  seen.response = new Uint8Array(3000).fill(9); // A long answer, many notifications.
  const standIn = new StandInHolder(holder);
  const server = await gattServer(standIn, 23);
  const engagement = standIn.engagement;
  const read = await readNearby(engagement, () => gattTransport(server.link, { ident: { characteristic: CENTRAL_CLIENT.ident, value: bleIdent(engagement.deviceKeyBytes) } }), REQUEST, verify);
  assert.equal(read.verified.ok, true);
  assert.deepEqual(server.states, [STATE_START, STATE_END]);
  assert.ok(server.writes() > 3);
  assert.equal(standIn.ended, true);
});

test('refuses a phone whose Ident does not match the code', async () => {
  const { holder } = recording();
  const server = await gattServer(new StandInHolder(holder), 185);
  await assert.rejects(gattTransport(server.link, { ident: { characteristic: CENTRAL_CLIENT.ident, value: new Uint8Array(16) } }), /not the phone/);
});

test('stops waiting when the holder ends the session over State', async () => {
  const { holder } = recording();
  const server = await gattServer(new StandInHolder(holder), 185);
  const link: GattLink = { ...server.link, write: async (c, v) => (c === PERIPHERAL_SERVER.client2Server ? server.listeners.get(PERIPHERAL_SERVER.state)?.(Uint8Array.of(STATE_END)) : server.link.write(c, v)) };
  const t = await gattTransport(link);
  await assert.rejects(t.exchange(Uint8Array.of(1, 2, 3)), /ended the session/);
});

test('runs with the shared sampleHolder and verifyDeviceResponse, and hands the verifier the holder’s transcript', async () => {
  const standIn = new StandInHolder(sampleHolder);
  const read = await readNearby(standIn.engagement, standIn.connect, REQUEST, verifyDeviceResponse);
  assert.ok(read.response.length > 0);
  // Until mdoc-verify merges the verifier is a stub; after that, the sample must verify.
  const stub = read.verified.checks.some((c) => c.detail === 'The verifier is not in this build yet');
  if (!stub) assert.equal(read.verified.ok, true, JSON.stringify(read.verified.checks));
});
