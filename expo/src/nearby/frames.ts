// The Bluetooth framing of ISO/IEC 18013-5, 8.3.3.1.1, apart from any radio so it can be tested. In mdoc peripheral
// server mode the holder is the GATT server and the reader the client. The reader writes 0x01 to State to start and
// 0x02 to end, writes its messages to Client2Server and hears the holder's on Server2Client. A message longer than
// one write is split: each piece starts with 0x01 if more follow and 0x00 if it is the last.
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

import { concat, encode, wrap, type Bytes } from './cbor';

/**
 * Characteristics of the mdoc service in mdoc peripheral server mode (18013-5, 8.3.3.1.1.4), where the holder is the GATT
 * server. It has no Ident. Checked against Multipaz's BleTransportPeripheralMdoc.
 */
export const PERIPHERAL_SERVER = {
  state: '00000001-a123-48ce-896b-4c76973373e6',
  client2Server: '00000002-a123-48ce-896b-4c76973373e6',
  server2Client: '00000003-a123-48ce-896b-4c76973373e6',
  l2cap: '0000000a-a123-48ce-896b-4c76973373e6',
} as const;

/** The same in mdoc central client mode, for when the reader is the peripheral. Not used by this reader. Checked against Multipaz's BleTransportCentralMdoc. */
export const CENTRAL_CLIENT = {
  state: '00000005-a123-48ce-896b-4c76973373e6',
  client2Server: '00000006-a123-48ce-896b-4c76973373e6',
  server2Client: '00000007-a123-48ce-896b-4c76973373e6',
  ident: '00000008-a123-48ce-896b-4c76973373e6',
  l2cap: '0000000b-a123-48ce-896b-4c76973373e6',
} as const;

export const STATE_START = 0x01;
export const STATE_END = 0x02;

const MORE = 0x01;
const LAST = 0x00;

/** The ATT header takes 3 bytes of the MTU, and the continuation flag one more. */
export const pieceSize = (mtu: number) => Math.max(1, mtu - 3 - 1);

/** Splits one message into writes for an MTU. */
export function split(message: Bytes, mtu: number): Bytes[] {
  const size = pieceSize(mtu);
  const out: Bytes[] = [];
  for (let at = 0; at < message.length || out.length === 0; at += size) {
    const body = message.slice(at, at + size);
    out.push(concat(Uint8Array.of(at + size < message.length ? MORE : LAST), body));
  }
  return out;
}

/** Joins the pieces of each message as they arrive, and gives back the message when its last piece is in. */
export class Joiner {
  private parts: Bytes[] = [];
  push(piece: Bytes): Bytes | null {
    if (piece.length === 0) throw new Error('Empty Bluetooth piece');
    if (piece[0] !== MORE && piece[0] !== LAST) throw new Error(`Bad continuation flag ${piece[0]}`);
    this.parts.push(piece.slice(1));
    if (piece[0] === MORE) return null;
    const whole = concat(...this.parts);
    this.parts = [];
    return whole;
  }
}

/** What the Ident characteristic holds: HKDF-SHA256 of EDeviceKeyBytes, no salt, info "BLEIdent", 16 bytes (8.3.3.1.1.4). */
export function bleIdent(deviceKeyBytes: Bytes): Bytes {
  return hkdf(sha256, encode(wrap(deviceKeyBytes)), new Uint8Array(0), Uint8Array.from('BLEIdent', (c) => c.charCodeAt(0)), 16);
}
