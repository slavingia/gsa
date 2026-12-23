// Reads a real passport over the phone's NFC radio. Native builds only: see nfc.web.ts for the browser.
import { Platform } from 'react-native';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';

import { readPassport, type ChipKey, type ChipRead, type Progress, type ReadOptions } from './reader';
import type { Anchor } from './sod';
import { radioTransceive } from './transport';

export async function nfcAvailable(): Promise<boolean> {
  try {
    if (!(await NfcManager.isSupported())) return false;
    await NfcManager.start();
    return Platform.OS === 'ios' || (await NfcManager.isEnabled());
  } catch {
    return false;
  }
}

const SAYS: Record<Parameters<Progress>[0], string> = {
  opening: 'Opening the chip',
  details: 'Reading your details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking the chip is not a copy',
  checking: 'Checking the signature',
};

/** A chip working out a key agreement can take seconds, far longer than Android waits by default. */
const ANDROID_TIMEOUT_MS = 10000;

/**
 * Waits for a document to be held to the phone, reads it, and lets go of the radio whatever happens. IsoDep covers
 * both kinds of chip a document may hold, NFC-A and NFC-B. On iOS the system finds the chip by the application
 * identifiers in Info.plist, set in app.json.
 */
export async function readOverNfc(key: ChipKey, anchors: Anchor[], onProgress?: Progress, options?: ReadOptions): Promise<ChipRead> {
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep, { alertMessage: 'Hold the top of your phone to the document. For a passport, the photo page or the back cover.' });
    if (Platform.OS === 'android') await NfcManager.setTimeout(ANDROID_TIMEOUT_MS).catch(() => {});
    const send = radioTransceive({ os: Platform.OS === 'ios' ? 'ios' : 'android', transceive: (b) => NfcManager.isoDepHandler.transceive(b), sendCommandApdu: (b) => NfcManager.sendCommandAPDUIOS(b) });
    const read = await readPassport(send, key, anchors, undefined, (step, fraction) => {
      onProgress?.(step, fraction);
      if (Platform.OS === 'ios') NfcManager.setAlertMessageIOS(fraction === undefined ? SAYS[step] : `${SAYS[step]} · ${Math.round(fraction * 100)}%`).catch(() => {});
    }, options);
    if (Platform.OS === 'ios') await NfcManager.setAlertMessageIOS('Read. You can take the phone away.').catch(() => {});
    return read;
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}
