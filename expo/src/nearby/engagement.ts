// Device engagement (ISO/IEC 18013-5, 8.2): what the holder's phone shows as a QR code, or hands over by NFC. It
// carries the holder's ephemeral public key and the ways the reader can reach it. This app reads over Bluetooth in
// mdoc peripheral server mode, so the part it needs most is the service UUID to scan for.
import { asBytes, asMap, decode, fromBase64, hex, unwrap, type Bytes } from './cbor';

/** An EC2 public key on P-256 from a COSE_Key (RFC 9053), as uncompressed point coordinates. */
export type DeviceKey = { curve: 'P-256'; x: Bytes; y: Bytes };

export type BleOptions = {
  /** The holder can be the BLE peripheral (server), and the reader the central: the mode this app uses. */
  peripheralServer: boolean;
  /** The holder can be the BLE central (client), and the reader the peripheral. */
  centralClient: boolean;
  /** Service UUID to scan for in mdoc peripheral server mode. */
  peripheralServerUuid?: string;
  /** Service UUID the reader would advertise in mdoc central client mode. */
  centralClientUuid?: string;
  /** The holder's Bluetooth device address, when it gives one (lets Android connect without scanning). */
  deviceAddress?: Bytes;
};

export type Engagement = {
  /** The DeviceEngagement exactly as received: the SessionTranscript and the session keys are built over these bytes. */
  bytes: Bytes;
  version: string;
  cipherSuite: number;
  /** EDeviceKeyBytes' inner COSE_Key, exactly as received, and decoded. */
  deviceKeyBytes: Bytes;
  deviceKey: DeviceKey;
  ble?: BleOptions;
  /** Other retrieval methods the holder offered, by type (1 NFC, 3 Wi-Fi Aware), that this reader does not use. */
  others: number[];
  handover?: unknown;
};

const RETRIEVAL_BLE = 2;

/** 16 bytes to the usual 8-4-4-4-12 form, lower case. */
export function uuidString(b: Bytes): string {
  if (b.length !== 16) throw new Error('A UUID is 16 bytes');
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function uuidBytes(s: string): Bytes {
  const h = s.replace(/-/g, '');
  if (!/^[0-9a-fA-F]{32}$/.test(h)) throw new Error('Not a UUID');
  return Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));
}

export function parseCoseKey(bytes: Bytes): DeviceKey {
  const key = asMap(decode(bytes), 'EDeviceKey');
  if (key.get(1) !== 2) throw new Error('EDeviceKey is not an EC2 key');
  if (key.get(-1) !== 1) throw new Error('EDeviceKey is not on P-256');
  const x = asBytes(key.get(-2), 'EDeviceKey x');
  const y = asBytes(key.get(-3), 'EDeviceKey y');
  if (x.length !== 32 || y.length !== 32) throw new Error('EDeviceKey has the wrong length');
  return { curve: 'P-256', x, y };
}

function parseBle(options: Map<unknown, unknown>): BleOptions {
  const uuid = (k: number) => (options.get(k) instanceof Uint8Array ? uuidString(options.get(k) as Bytes) : undefined);
  return {
    peripheralServer: options.get(0) === true,
    centralClient: options.get(1) === true,
    peripheralServerUuid: uuid(10),
    centralClientUuid: uuid(11),
    deviceAddress: options.get(20) instanceof Uint8Array ? (options.get(20) as Bytes) : undefined,
  };
}

/** Parses DeviceEngagement CBOR. Throws, with a plain reason, on anything this reader cannot use. */
export function parseEngagement(bytes: Bytes): Engagement {
  const de = asMap(decode(bytes), 'DeviceEngagement');
  const version = de.get(0);
  if (typeof version !== 'string') throw new Error('DeviceEngagement has no version');
  if (!version.startsWith('1.')) throw new Error(`DeviceEngagement version ${version} is not supported`);
  const security = de.get(1);
  if (!Array.isArray(security) || security.length < 2) throw new Error('DeviceEngagement has no Security');
  const cipherSuite = security[0];
  if (cipherSuite !== 1) throw new Error(`Cipher suite ${String(cipherSuite)} is not supported`);
  const deviceKeyBytes = unwrap(security[1]);
  const deviceKey = parseCoseKey(deviceKeyBytes);
  let ble: BleOptions | undefined;
  const others: number[] = [];
  const methods = de.get(2);
  if (Array.isArray(methods)) {
    for (const m of methods) {
      if (!Array.isArray(m)) continue;
      if (m[0] === RETRIEVAL_BLE && m[2] instanceof Map) ble ??= parseBle(m[2]);
      else if (typeof m[0] === 'number') others.push(m[0]);
    }
  }
  return { bytes, version, cipherSuite, deviceKeyBytes, deviceKey, ble, others };
}

/** Reads the text of a QR code: "mdoc:" and the DeviceEngagement in base64url (18013-5, 8.2.2.3). */
export function parseMdocUri(text: string): Engagement {
  const t = text.trim();
  if (!/^mdoc:/i.test(t)) throw new Error('That code is not a mobile ID');
  return parseEngagement(fromBase64(t.slice(5)));
}
