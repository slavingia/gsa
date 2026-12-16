import { nfcAvailable, readOverNfc } from '../chip/nfc';
import type { ChipKey, ChipRead, Progress, ReadOptions } from '../chip/reader';
import { masterListAnchors } from '../chip/trust';

export const emulated = false;

export const available = nfcAvailable;

export const read = (key: ChipKey | null, onProgress: Progress, options?: ReadOptions): Promise<ChipRead> =>
  key ? readOverNfc(key, masterListAnchors(), onProgress, options) : Promise.reject(new Error('Type the details from the photo page first.'));
