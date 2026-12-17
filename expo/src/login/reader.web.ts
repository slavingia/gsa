import { samplePassportFiles, samplePassportOptions } from '../chip';
import { SoftChip } from '../chip/emulator';
import { mrzInformation } from '../chip/mrz';
import { readPassport, type ChipKey, type ChipRead, type Progress, type ReadOptions } from '../chip/reader';
import { SAMPLE_ANCHOR, SAMPLE_KEY } from '../chip/sample';
import type { Transceive } from '../chip/session';
import { chipFault, type Fault } from './failures';

export const emulated = true;

export type Reader = 'ready' | 'off' | 'none';

export const FAULTS = ['wrong_key', 'moved', 'not_found', 'unreadable', 'busy', 'cancelled', 'no_reader', 'off', 'once'] as const;

export type Emulated = (typeof FAULTS)[number];

export function faultIn(search: string, allowed = process.env.EXPO_PUBLIC_LOGIN_ALLOW_LOCAL === '1'): Emulated | null {
  const named = allowed ? /[?&]fault=([a-z_]+)/.exec(search)?.[1] : null;
  return FAULTS.find((fault) => fault === named) ?? null;
}

const fault = faultIn(typeof location === 'undefined' ? '' : location.search);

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

const PACE: [Parameters<Progress>[0], number | undefined][] = [
  ['opening', 0.5],
  ['details', 0.5],
  ['photo', 0.2],
  ['photo', 0.5],
  ['photo', 0.8],
  ['signature', 0.5],
  ['copy', 0.5],
  ['checking', 0.5],
];

export function emulate(kind: Emulated | null, options?: ReadOptions, onProgress?: Progress): Promise<ChipRead> {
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
  return readPassport(send, key, [SAMPLE_ANCHOR], undefined, onProgress, options);
}

let reads = 0;

export const read = async (_key: ChipKey | null, onProgress: Progress, options?: ReadOptions): Promise<ChipRead> => {
  const kind = fault === 'once' ? (reads++ ? null : 'moved') : fault;
  for (const [step, fraction] of kind && kind !== 'moved' ? PACE.slice(0, 1) : PACE.slice(0, kind ? 3 : PACE.length)) {
    onProgress(step, fraction);
    await new Promise((done) => setTimeout(done, 260));
  }
  return emulate(kind, options);
};
