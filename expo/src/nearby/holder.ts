// A stand-in for the phone that shows an ID: the device side of the same session (ISO/IEC 18013-5, 9.1.1). It makes
// its own ephemeral key and engagement, decrypts the reader's request, asks a SampleHolder (mdoc/sample.ts) for the
// DeviceResponse, and sends it back encrypted. Tests and the browser read it through the same readNearby a phone
// uses over Bluetooth. Only ever answers with sample data.
import type { ItemsRequest, SampleHolder } from '../mdoc/types';
import { asBytes, asMap, decode, encode, hex, toBase64, unwrap, wrap, type Bytes } from './cbor';
import { parseCoseKey, parseEngagement, uuidBytes, type Engagement } from './engagement';
import { Cipher, coseKeyBytes, newKeyPair, parseSessionData, sessionData, sessionKeys, sessionTranscript, STATUS, uncompressed, type KeyPair, type Transport } from './session';

/** DeviceEngagement offering BLE in mdoc peripheral server mode. */
export function buildEngagement(publicKey: Bytes, serviceUuid: string): Bytes {
  return encode(
    new Map<number, unknown>([
      [0, '1.0'],
      [1, [1, wrap(coseKeyBytes(publicKey))]],
      [
        2,
        [
          [
            2,
            1,
            new Map<number, unknown>([
              [0, true],
              [1, false],
              [10, uuidBytes(serviceUuid)],
            ]),
          ],
        ],
      ],
    ]),
  );
}

/** The ItemsRequest of each document request in a DeviceRequest. */
export function parseDeviceRequest(bytes: Bytes): ItemsRequest[] {
  const dr = asMap(decode(bytes), 'DeviceRequest');
  const docs = dr.get('docRequests');
  if (!Array.isArray(docs)) throw new Error('DeviceRequest has no docRequests');
  return docs.map((doc) => {
    const items = asMap(decode(unwrap(asMap(doc, 'DocRequest').get('itemsRequest'))), 'ItemsRequest');
    const nameSpaces: ItemsRequest['nameSpaces'] = {};
    for (const [ns, elements] of asMap(items.get('nameSpaces'), 'nameSpaces')) {
      nameSpaces[String(ns)] = Object.fromEntries([...asMap(elements, 'DataElements')].map(([k, v]) => [String(k), v === true]));
    }
    return { docType: String(items.get('docType')), nameSpaces };
  });
}

const standIns = new Map<string, StandInHolder>();

/** The stand-in that made this engagement, if one did in this session of the app. */
export const standInFor = (engagement: Engagement) => standIns.get(hex(engagement.bytes));

export class StandInHolder {
  readonly keyPair: KeyPair;
  readonly engagementBytes: Bytes;
  /** What its QR code says. */
  readonly uri: string;
  /** Every request it was asked, in order, and whether the reader ended the session. */
  readonly asked: ItemsRequest[] = [];
  ended = false;
  handover: unknown = null;

  constructor(
    private readonly answer: SampleHolder,
    private readonly person?: string,
    serviceUuid = '45efef74-2b2c-4837-a9a3-b0e1d05a6917',
  ) {
    this.keyPair = newKeyPair();
    this.engagementBytes = buildEngagement(this.keyPair.publicKey, serviceUuid);
    this.uri = `mdoc:${toBase64(this.engagementBytes, true)}`;
    standIns.set(hex(this.engagementBytes), this);
  }

  get engagement(): Engagement {
    return parseEngagement(this.engagementBytes);
  }

  /** A fresh link to this holder, as a Bluetooth connection would be. */
  connect = async (): Promise<Transport> => {
    let session: { toReader: Cipher; fromReader: Cipher; transcript: Bytes } | null = null;
    const respond = async (encrypted: Bytes): Promise<Bytes> => {
      if (!session) return sessionData(undefined, STATUS.decryptionError);
      let plain: Bytes;
      try {
        plain = session.fromReader.decrypt(encrypted);
      } catch {
        return sessionData(undefined, STATUS.decryptionError);
      }
      let requests: ItemsRequest[];
      try {
        requests = parseDeviceRequest(plain);
      } catch {
        return sessionData(undefined, STATUS.decodingError);
      }
      // A holder answers one document; the sample has one.
      const request = requests[0];
      this.asked.push(request);
      const response = await this.answer({ request, sessionTranscript: session.transcript, person: this.person });
      return sessionData(session.toReader.encrypt(response));
    };
    return {
      exchange: async (message) => {
        const m = asMap(decode(message), 'Session message');
        if (m.has('eReaderKey')) {
          const readerKeyBytes = unwrap(m.get('eReaderKey'));
          const transcript = sessionTranscript(this.engagementBytes, readerKeyBytes, this.handover);
          const keys = sessionKeys(this.keyPair.privateKey, uncompressed(parseCoseKey(readerKeyBytes)), transcript);
          session = { toReader: new Cipher(keys.skDevice, 'device'), fromReader: new Cipher(keys.skReader, 'reader'), transcript };
          return respond(asBytes(m.get('data'), 'SessionEstablishment data'));
        }
        const { data, status } = parseSessionData(message);
        if (status === STATUS.terminated) this.ended = true;
        return data ? respond(data) : sessionData(undefined, STATUS.terminated);
      },
      // Whether the reader sends status 20 or just lets go of the link, the session is over.
      close: async () => {
        this.ended = true;
      },
    };
  };
}
