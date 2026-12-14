// A browser cannot reach a PIV card's chip: Web NFC reads simple tags only, and only in Chrome on Android.
import type { PivRead, Step } from './card';

export async function nfcAvailable(): Promise<boolean> {
  return false;
}

export async function readPivOverNfc(_onStep?: (step: Step) => void): Promise<PivRead> {
  throw new Error('A browser cannot read a PIV card');
}
