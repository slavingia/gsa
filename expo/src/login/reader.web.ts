import { readSample } from '../chip';
import type { ChipKey, ChipRead, Progress, ReadOptions } from '../chip/reader';

export const emulated = true;

export const available = async () => true;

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
