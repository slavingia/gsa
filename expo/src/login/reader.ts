import { Platform } from 'react-native';
import NfcManager, { NfcError } from 'react-native-nfc-manager';

import { readOverNfc } from '../chip/nfc';
import type { ChipKey, ChipRead, Progress, ReadOptions } from '../chip/reader';
import { ChipError } from '../chip/session';
import { masterListAnchors } from '../chip/trust';
import { chipFault, type Fault } from './failures';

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

export function classify(error: unknown): Fault {
  if (error instanceof NfcError.UserCancel) return 'cancelled';
  if (error instanceof NfcError.Timeout || error instanceof NfcError.SessionInvalidated || error instanceof NfcError.RadioDisabled) return 'not_found';
  if (error instanceof NfcError.SystemBusy) return 'busy';
  if (error instanceof NfcError.NfcErrorBase) return 'moved';
  if (error instanceof ChipError) return error.status === undefined && !/refused the key|PACE|not offer/.test(error.message) ? 'moved' : chipFault(error);
  return 'moved';
}
