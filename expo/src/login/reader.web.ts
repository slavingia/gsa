import { readSample } from '../chip';
import type { ChipKey, ChipRead, Progress, ReadOptions } from '../chip/reader';

export const emulated = true;

export type Reader = 'ready' | 'off' | 'none';

export const available = async (): Promise<Reader> => 'ready';

export const openSettings = async () => false;

export const explain = (_error: unknown): string | null => 'The test chip could not be read. Try again.';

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

export const read = async (_key: ChipKey | null, onProgress: Progress, options?: ReadOptions): Promise<ChipRead> => {
  for (const [step, fraction] of PACE) {
    onProgress(step, fraction);
    await new Promise((done) => setTimeout(done, 260));
  }
  return readSample(options);
};
