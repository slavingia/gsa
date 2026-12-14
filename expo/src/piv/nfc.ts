// Reads a real PIV or CAC card over the phone's NFC radio. Native builds only: see nfc.web.ts for the browser.
import { Platform } from 'react-native';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';

import { radioTransceive } from '../chip/transport';
import { readPivCard, type PivRead, type Step } from './card';
import { random } from './index';

export { nfcAvailable } from '../chip/nfc';

const SAYS: Record<Step, string> = {
  selecting: 'Opening the card',
  identifier: 'Reading the card identifier',
  certificate: 'Reading the certificate',
  challenge: 'Asking the card to sign',
};

/** Waits for a card to be held to the phone, reads it without its PIN, and lets go of the radio whatever happens. */
export async function readPivOverNfc(onStep?: (step: Step) => void): Promise<PivRead> {
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep, { alertMessage: 'Hold the top of your phone flat against the card.' });
    const send = radioTransceive({ os: Platform.OS === 'ios' ? 'ios' : 'android', transceive: (b) => NfcManager.isoDepHandler.transceive(b), sendCommandApdu: (b) => NfcManager.sendCommandAPDUIOS(b) });
    const read = await readPivCard(send, random, (step) => {
      onStep?.(step);
      if (Platform.OS === 'ios') NfcManager.setAlertMessageIOS(SAYS[step]).catch(() => {});
    });
    if (Platform.OS === 'ios') await NfcManager.setAlertMessageIOS('Read. You can take the phone away.').catch(() => {});
    return read;
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}
