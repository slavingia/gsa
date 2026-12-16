import { nfcAvailable, readOverNfc } from '../chip/nfc';
import type { ChipKey, ChipRead, Progress } from '../chip/reader';
import { masterListAnchors } from '../chip/trust';

export const emulated = false;

export const available = nfcAvailable;

export const read = (key: ChipKey | null, onProgress: Progress): Promise<ChipRead> =>
  key ? readOverNfc(key, masterListAnchors(), onProgress) : Promise.reject(new Error('Type the details from the photo page first.'));
