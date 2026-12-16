import { Platform } from 'react-native';
import NfcManager, { NfcError } from 'react-native-nfc-manager';

import { readOverNfc } from '../chip/nfc';
import type { ChipKey, ChipRead, Progress, ReadOptions } from '../chip/reader';
import { ChipError } from '../chip/session';
import { masterListAnchors } from '../chip/trust';

export const emulated = false;

export type Reader = 'ready' | 'off' | 'none';

export async function available(): Promise<Reader> {
  try {
    if (!(await NfcManager.isSupported())) return 'none';
    await NfcManager.start();
    return Platform.OS === 'ios' || (await NfcManager.isEnabled()) ? 'ready' : 'off';
  } catch {
    return 'none';
  }
}

export const openSettings = () => NfcManager.goToNfcSetting().catch(() => false);

export const read = (key: ChipKey | null, onProgress: Progress, options?: ReadOptions): Promise<ChipRead> =>
  key ? readOverNfc(key, masterListAnchors(), onProgress, options) : Promise.reject(new Error('Type the details from the photo page first.'));

export function explain(error: unknown): string | null {
  if (error instanceof NfcError.UserCancel) return null;
  if (error instanceof NfcError.Timeout || error instanceof NfcError.SessionInvalidated) return 'No passport was found in time. Try again.';
  if (error instanceof NfcError.TagConnectionLost || error instanceof NfcError.TagNotConnected || error instanceof NfcError.TagResponseError || error instanceof NfcError.RetryExceeded) return 'The passport moved. Hold it still and try again.';
  if (error instanceof NfcError.RadioDisabled) return 'NFC is off. Turn it on and try again.';
  if (error instanceof NfcError.SystemBusy) return 'The phone is busy with another scan. Try again.';
  if (error instanceof NfcError.NfcErrorBase) return 'The chip could not be read. Try again.';
  if (error instanceof ChipError) {
    if (/refused the key/.test(error.message)) return 'The chip did not open. Check the three things you typed.';
    if (/PACE|not offer/.test(error.message) && error.status === undefined) return 'This phone can’t read this kind of chip.';
    return 'The passport moved. Hold it still and try again.';
  }
  return 'The chip could not be read. Try again.';
}
