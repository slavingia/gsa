// A browser cannot reach a passport's chip: Web NFC reads simple tags only, and only in Chrome on Android.
import type { MrzKey } from './mrz';
import type { ChipRead, Progress } from './reader';
import type { Anchor } from './sod';

export async function nfcAvailable(): Promise<boolean> {
  return false;
}

export async function readOverNfc(_key: MrzKey, _anchors: Anchor[], _onProgress?: Progress): Promise<ChipRead> {
  throw new Error('A browser cannot read a passport chip');
}
