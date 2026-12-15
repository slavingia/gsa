import { concat, hex, same, type Bytes } from './cbor';
import { parseEngagement, uuidBytes, uuidString, type BleOptions, type Engagement } from './engagement';
import { ascii, buildNdef, fromAscii, parseNdef, TNF, type NdefRecord } from './ndef';

export const NDEF_AID = Uint8Array.from([0xd2, 0x76, 0x00, 0x00, 0x85, 0x01, 0x01]);
export const BLE_OOB = 'application/vnd.bluetooth.le.oob';
export const ENGAGEMENT_TYPE = 'iso.org:18013:deviceengagement';
export const HANDOVER_SERVICE = 'urn:nfc:sn:handover';
const VERSION = 0x15;

export type Apdu = (command: Bytes) => Promise<Bytes>;
export type Handover = { engagement: Engagement; kind: 'static' | 'negotiated' };
export type LeRole = 'peripheral' | 'central' | 'both';

const ROLE: Record<LeRole, number> = { peripheral: 0, central: 1, both: 2 };

export function bleCarrier(role: LeRole, uuid?: string): Bytes {
  const parts: Bytes[] = [Uint8Array.from([0x02, 0x1c, ROLE[role]])];
  if (uuid) parts.push(Uint8Array.from([0x11, 0x07]), uuidBytes(uuid).reverse());
  return concat(...parts);
}

export function parseBleCarrier(payload: Bytes, fallbackUuid?: string): BleOptions {
  let role: number | undefined;
  let uuid = fallbackUuid;
  for (let at = 0; at < payload.length; ) {
    const length = payload[at];
    if (!length || at + 1 + length > payload.length) throw new Error('The Bluetooth details from the tap are cut short');
    const type = payload[at + 1];
    const data = payload.slice(at + 2, at + 1 + length);
    if (type === 0x1c && data.length === 1) role = data[0];
    else if (type === 0x07 && data.length >= 16 && data.length % 16 === 0) uuid = uuidString(data.slice(data.length - 16).reverse());
    at += 1 + length;
  }
  if (role === undefined || role > 3) throw new Error('The tap did not say how to connect over Bluetooth');
  const peripheralServer = role !== 1;
  const centralClient = role !== 0;
  return { peripheralServer, centralClient, peripheralServerUuid: peripheralServer ? uuid : undefined, centralClientUuid: centralClient ? uuid : undefined };
}

const alternativeCarrier = (reference: string, auxiliary: string[]): NdefRecord => ({
  tnf: TNF.wellKnown,
  type: 'ac',
  id: '',
  payload: concat(Uint8Array.from([0x01, reference.length]), ascii(reference), Uint8Array.from([auxiliary.length]), ...auxiliary.flatMap((a) => [Uint8Array.from([a.length]), ascii(a)])),
});

export function handoverSelect(engagementBytes: Bytes, role: LeRole, uuid?: string): Bytes {
  return buildNdef([
    { tnf: TNF.wellKnown, type: 'Hs', id: '', payload: concat(Uint8Array.of(VERSION), buildNdef([alternativeCarrier('0', ['mdoc'])])) },
    { tnf: TNF.mime, type: BLE_OOB, id: '0', payload: bleCarrier(role, uuid) },
    { tnf: TNF.external, type: ENGAGEMENT_TYPE, id: 'mdoc', payload: engagementBytes },
  ]);
}

export function handoverRequest(uuid: string, random: Bytes): Bytes {
  return buildNdef([
    { tnf: TNF.wellKnown, type: 'Hr', id: '', payload: concat(Uint8Array.of(VERSION), buildNdef([{ tnf: TNF.wellKnown, type: 'cr', id: '', payload: random.slice(0, 2) }, alternativeCarrier('0', [])])) },
    { tnf: TNF.mime, type: BLE_OOB, id: '0', payload: bleCarrier('central', uuid) },
  ]);
}

export const serviceSelect = (name: string): Bytes => buildNdef([{ tnf: TNF.wellKnown, type: 'Ts', id: '', payload: concat(Uint8Array.of(name.length), ascii(name)) }]);

export type ServiceParameter = { name: string; waitMs: number; waits: number };

export function serviceParameter(records: NdefRecord[], name: string): ServiceParameter | undefined {
  for (const r of records) {
    if (r.tnf !== TNF.wellKnown || r.type !== 'Tp' || r.payload.length < 2) continue;
    const length = r.payload[1];
    if (fromAscii(r.payload.slice(2, 2 + length)) !== name) continue;
    const wtInt = r.payload[3 + length] ?? 0;
    return { name, waitMs: Math.min(1000, Math.pow(2, wtInt / 4 - 1)), waits: Math.min(15, r.payload[4 + length] ?? 0) };
  }
  return undefined;
}

export function parseHandoverSelect(message: Bytes, fallbackUuid?: string): { engagementBytes: Bytes; ble?: BleOptions } {
  const records = parseNdef(message);
  const select = records.find((r) => r.tnf === TNF.wellKnown && r.type === 'Hs');
  if (!select) throw new Error('The tap carried no handover');
  if (select.payload[0] >> 4 !== 1) throw new Error('The tap used a handover version this reader does not know');
  const engagement = records.find((r) => r.tnf === TNF.external && r.type === ENGAGEMENT_TYPE && r.id === 'mdoc');
  if (!engagement) throw new Error('The tap carried no mobile ID');
  const carrier = records.find((r) => r.tnf === TNF.mime && r.type === BLE_OOB);
  return { engagementBytes: engagement.payload, ble: carrier ? parseBleCarrier(carrier.payload, fallbackUuid) : undefined };
}

const ok = (response: Bytes, what: string): Bytes => {
  const n = response.length;
  if (n < 2 || response[n - 2] !== 0x90 || response[n - 1] !== 0x00) throw new Error(`${what} failed${n >= 2 ? ` (${hex(response.slice(n - 2))})` : ''}`);
  return response.slice(0, n - 2);
};

const select = (p1: number, p2: number, data: Bytes, le = false) => concat(Uint8Array.from([0x00, 0xa4, p1, p2, data.length]), data, le ? Uint8Array.of(0) : new Uint8Array(0));
const readBinary = (offset: number, length: number) => Uint8Array.from([0x00, 0xb0, offset >> 8, offset & 0xff, length & 0xff]);
const updateBinary = (offset: number, data: Bytes) => concat(Uint8Array.from([0x00, 0xd6, offset >> 8, offset & 0xff, data.length]), data);

async function readMessage(send: Apdu, chunk: number, wait: (ms: number) => Promise<void>, parameter?: ServiceParameter): Promise<Bytes> {
  let length = 0;
  for (let tries = parameter?.waits ?? 0; ; tries--) {
    const head = ok(await send(readBinary(0, 2)), 'Reading the message length');
    length = (head[0] << 8) | head[1];
    if (length) break;
    if (tries <= 0) throw new Error('The other phone had nothing to hand over');
    await wait(parameter?.waitMs ?? 0);
  }
  const parts: Bytes[] = [];
  for (let at = 0; at < length; at += chunk) parts.push(ok(await send(readBinary(2 + at, Math.min(chunk, length - at))), 'Reading the message'));
  return concat(...parts);
}

async function writeMessage(send: Apdu, message: Bytes, chunk: number): Promise<void> {
  const length = Uint8Array.from([message.length >> 8, message.length & 0xff]);
  if (message.length + 2 <= chunk) {
    ok(await send(updateBinary(0, concat(length, message))), 'Writing the message');
    return;
  }
  ok(await send(updateBinary(0, Uint8Array.of(0, 0))), 'Writing the message');
  for (let at = 0; at < message.length; at += chunk) ok(await send(updateBinary(2 + at, message.slice(at, at + chunk))), 'Writing the message');
  ok(await send(updateBinary(0, length)), 'Writing the message');
}

export type HandoverOptions = { uuid?: string; random?: Bytes; wait?: (ms: number) => Promise<void> };

export async function readHandover(send: Apdu, options: HandoverOptions = {}): Promise<Handover> {
  const wait = options.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  ok(await send(select(0x04, 0x00, NDEF_AID, true)), 'Selecting the NFC application');
  ok(await send(select(0x00, 0x0c, Uint8Array.of(0xe1, 0x03))), 'Selecting the capability file');
  const cc = ok(await send(readBinary(0, 15)), 'Reading the capability file');
  if (cc.length < 15 || cc[7] !== 0x04) throw new Error('The capability file is not one this reader knows');
  const maxRead = Math.max(1, Math.min(250, (cc[3] << 8) | cc[4]));
  const maxWrite = Math.max(2, Math.min(250, (cc[5] << 8) | cc[6]));
  ok(await send(select(0x00, 0x0c, cc.slice(9, 11))), 'Selecting the message file');
  const first = await readMessage(send, maxRead, wait);
  const parameter = serviceParameter(parseNdef(first), HANDOVER_SERVICE);
  if (!parameter) {
    const { engagementBytes, ble } = parseHandoverSelect(first);
    const engagement = parseEngagement(engagementBytes);
    return { kind: 'static', engagement: { ...engagement, ble: ble ?? engagement.ble, handover: [first, null] } };
  }
  if (!options.uuid || !options.random) throw new Error('A negotiated handover needs a service UUID and two random bytes');
  await writeMessage(send, serviceSelect(HANDOVER_SERVICE), maxWrite);
  await wait(parameter.waitMs);
  const status = parseNdef(await readMessage(send, maxRead, wait, parameter)).find((r) => r.tnf === TNF.wellKnown && r.type === 'Te');
  if (!status || status.payload[0] !== 0) throw new Error('The other phone would not start a handover');
  const request = handoverRequest(options.uuid, options.random);
  await writeMessage(send, request, maxWrite);
  await wait(parameter.waitMs);
  const chosen = await readMessage(send, maxRead, wait, parameter);
  const { engagementBytes, ble } = parseHandoverSelect(chosen, options.uuid);
  const engagement = parseEngagement(engagementBytes);
  return { kind: 'negotiated', engagement: { ...engagement, ble: ble ?? engagement.ble, handover: [chosen, request] } };
}

export class StandInTag {
  private file: 'none' | 'cc' | 'ndef' = 'none';
  private content: Bytes;
  readonly commands: string[] = [];

  constructor(
    private readonly holder: { engagementBytes: Bytes; handover: unknown },
    private readonly kind: 'static' | 'negotiated' = 'static',
    private readonly serviceUuid = '45efef74-2b2c-4837-a9a3-b0e1d05a6917',
  ) {
    if (kind === 'static') {
      const message = handoverSelect(holder.engagementBytes, 'peripheral', serviceUuid);
      holder.handover = [message, null];
      this.content = this.framed(message);
    } else {
      const name = ascii(HANDOVER_SERVICE);
      this.content = this.framed(buildNdef([{ tnf: TNF.wellKnown, type: 'Tp', id: '', payload: concat(Uint8Array.from([0x10, name.length]), name, Uint8Array.from([0x00, 0x04, 0x02, 0xff, 0xff])) }]));
    }
  }

  private framed(message: Bytes): Bytes {
    return concat(Uint8Array.from([message.length >> 8, message.length & 0xff]), message);
  }

  private written(message: Bytes) {
    const [record] = parseNdef(message);
    if (record?.type === 'Ts') this.content = this.framed(buildNdef([{ tnf: TNF.wellKnown, type: 'Te', id: '', payload: Uint8Array.of(0) }]));
    else if (record?.type === 'Hr') {
      const carrier = parseNdef(message).find((r) => r.type === BLE_OOB);
      const uuid = carrier ? parseBleCarrier(carrier.payload).centralClientUuid : undefined;
      const chosen = buildNdef([
        { tnf: TNF.wellKnown, type: 'Hs', id: '', payload: concat(Uint8Array.of(VERSION), buildNdef([alternativeCarrier('0', ['mdoc'])])) },
        { tnf: TNF.mime, type: BLE_OOB, id: '0', payload: bleCarrier('peripheral') },
        { tnf: TNF.external, type: ENGAGEMENT_TYPE, id: 'mdoc', payload: this.holder.engagementBytes },
      ]);
      this.asked = uuid;
      this.holder.handover = [chosen, message];
      this.content = this.framed(chosen);
    }
  }

  asked?: string;

  transceive: Apdu = async (command) => {
    this.commands.push(hex(command.slice(0, 4)));
    const done = (data: Bytes = new Uint8Array(0)) => concat(data, Uint8Array.of(0x90, 0x00));
    const [, ins, p1, p2, lc] = command;
    if (ins === 0xa4) {
      const data = command.slice(5, 5 + lc);
      if (p1 === 0x04) {
        if (!same(data, NDEF_AID)) return Uint8Array.of(0x6a, 0x82);
        this.file = 'none';
        return done();
      }
      this.file = same(data, Uint8Array.of(0xe1, 0x03)) ? 'cc' : same(data, Uint8Array.of(0xe1, 0x04)) ? 'ndef' : 'none';
      return this.file === 'none' ? Uint8Array.of(0x6a, 0x82) : done();
    }
    const offset = (p1 << 8) | p2;
    if (ins === 0xb0) {
      const source = this.file === 'cc' ? Uint8Array.from([0x00, 0x0f, 0x20, 0x00, 0x3b, 0x00, 0x34, 0x04, 0x06, 0xe1, 0x04, 0x08, 0x00, 0x00, 0x00]) : this.file === 'ndef' ? this.content : undefined;
      if (!source || offset + lc > source.length) return Uint8Array.of(0x6b, 0x00);
      return done(source.slice(offset, offset + lc));
    }
    if (ins === 0xd6 && this.file === 'ndef' && this.kind === 'negotiated') {
      const data = command.slice(5, 5 + lc);
      const grown = new Uint8Array(Math.max(this.content.length, offset + data.length));
      grown.set(this.content);
      grown.set(data, offset);
      this.content = grown;
      const length = (grown[0] << 8) | grown[1];
      if (offset === 0 && length) this.written(grown.slice(2, 2 + length));
      return done();
    }
    return Uint8Array.of(0x6d, 0x00);
  };
}
