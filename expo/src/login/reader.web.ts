import { readSample } from '../chip';
import type { ChipKey, ChipRead, Progress } from '../chip/reader';

export const emulated = true;

export const available = async () => true;

export const read = (_key: ChipKey | null, onProgress: Progress): Promise<ChipRead> => {
  onProgress('checking');
  return readSample();
};
