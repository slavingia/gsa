// Reads a real passport over the phone's NFC radio. Native builds only: see nfc.web.ts for the browser.
import { Platform } from 'react-native';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';

import type { MrzKey } from './mrz';
import { readPassport, type ChipRead, type Progress } from './reader';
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

/** Waits for a passport to be held to the phone, reads it, and lets go of the radio whatever happens. */
export async function readOverNfc(key: MrzKey, anchors: Anchor[], onProgress?: Progress): Promise<ChipRead> {
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep, { alertMessage: 'Hold the top of your phone to the passport’s photo page.' });
    const send = radioTransceive({ os: Platform.OS === 'ios' ? 'ios' : 'android', transceive: (b) => NfcManager.isoDepHandler.transceive(b), sendCommandApdu: (b) => NfcManager.sendCommandAPDUIOS(b) });
    const read = await readPassport(send, key, anchors, undefined, (step, fraction) => {
      onProgress?.(step, fraction);
      if (Platform.OS === 'ios') NfcManager.setAlertMessageIOS(fraction === undefined ? SAYS[step] : `${SAYS[step]} · ${Math.round(fraction * 100)}%`).catch(() => {});
    });
    if (Platform.OS === 'ios') await NfcManager.setAlertMessageIOS('Read. You can take the phone away.').catch(() => {});
    return read;
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}
