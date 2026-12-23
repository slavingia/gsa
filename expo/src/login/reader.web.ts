import { samplePassportFiles, samplePassportOptions } from '../chip';
import { SoftChip } from '../chip/emulator';
import { mrzInformation } from '../chip/mrz';
import { readPassport, type ChipKey, type ChipRead, type Progress, type ReadOptions } from '../chip/reader';
import { SAMPLE_ANCHOR, SAMPLE_KEY } from '../chip/sample';
import type { Transceive } from '../chip/session';
import { chipFault, type Fault } from './failures';
import type { Reader } from './reader';

export const emulated = true;

const FAULTS = ['wrong_key', 'moved', 'not_found', 'unreadable', 'busy', 'cancelled', 'no_reader', 'off', 'once'] as const;

type Emulated = (typeof FAULTS)[number];

export function faultIn(search: string, allowed = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1'): Emulated | null {
  const named = allowed ? /[?&]fault=([a-z_]+)/.exec(search)?.[1] : null;
  return FAULTS.find((fault) => fault === named) ?? null;
}

const fault = faultIn(typeof location === 'undefined' ? '' : location.search);

export function paceIn(search: string, allowed = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1') {
  const number = (name: string) => (allowed ? Math.min(60000, Number(new RegExp(`[?&]${name}=(\\d+)`).exec(search)?.[1] ?? 0)) : 0);
  return { step: number('pace') ? number('pace') / PACE.length : 260, stall: number('stall') };
}

export const available = async (): Promise<Reader> => (fault === 'no_reader' ? 'none' : fault === 'off' ? 'off' : 'ready');

export const openSettings = async () => false;

class Radio extends Error {
  fault: Fault;
  constructor(kind: Fault) {
    super(kind);
    this.fault = kind;
  }
}

export const classify = (error: unknown): Fault => (error instanceof Radio ? error.fault : chipFault(error));

const PACE: [Parameters<Progress>[0], number][] = [
  ['opening', 0.5],
  ['details', 0.5],
  ['photo', 0.2],
  ['photo', 0.5],
  ['photo', 0.8],
  ['signature', 0.5],
  ['copy', 0.5],
  ['checking', 0.5],
];

export function emulate(kind: Emulated | null, options?: ReadOptions): Promise<ChipRead> {
  if (kind === 'not_found' || kind === 'busy' || kind === 'cancelled') return Promise.reject(new Radio(kind));
  const chip = new SoftChip(samplePassportFiles(), mrzInformation(SAMPLE_KEY), undefined, samplePassportOptions());
  let sent = 0;
  const send: Transceive =
    kind === 'moved'
      ? (command) => (++sent > 12 ? Promise.reject(new Radio('moved')) : chip.transceive(command))
      : kind === 'unreadable'
        ? async () => Uint8Array.of(0x6a, 0x82)
        : chip.transceive;
  const key = kind === 'wrong_key' ? { ...SAMPLE_KEY, birthDate: '910218' } : SAMPLE_KEY;
  return readPassport(send, key, [SAMPLE_ANCHOR], undefined, undefined, options);
}

const pace = paceIn(typeof location === 'undefined' ? '' : location.search);

let reads = 0;

export const read = async (_key: ChipKey | null, onProgress: Progress, options?: ReadOptions): Promise<ChipRead> => {
  const kind = fault === 'once' ? (reads++ ? null : 'moved') : fault;
  for (const [step, fraction] of kind && kind !== 'moved' ? PACE.slice(0, 1) : PACE.slice(0, kind ? 3 : PACE.length)) {
    onProgress(step, fraction);
    await new Promise((done) => setTimeout(done, pace.step + (step === 'photo' && fraction === 0.5 ? pace.stall : 0)));
  }
  return emulate(kind, options);
};
