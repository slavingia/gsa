import { Platform } from 'react-native';
import NfcManager, { NfcTech } from 'react-native-nfc-manager';

import { radioTransceive } from '../chip/transport';
import { randomBytes } from '../online/keys';
import type { Engagement } from './engagement';
import { readHandover } from './handover';

export { nfcAvailable as tapAvailable } from '../chip/nfc';

const uuid4 = () => {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

export async function tapForEngagement(): Promise<Engagement> {
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep, { alertMessage: 'Hold the top of this phone to the phone showing an ID.' });
    const send = radioTransceive({ os: Platform.OS === 'ios' ? 'ios' : 'android', transceive: (b) => NfcManager.isoDepHandler.transceive(b), sendCommandApdu: (b) => NfcManager.sendCommandAPDUIOS(b) });
    const { engagement } = await readHandover(send, { uuid: uuid4(), random: randomBytes(2) });
    if (Platform.OS === 'ios') await NfcManager.setAlertMessageIOS('Got it. Connecting over Bluetooth.').catch(() => {});
    return engagement;
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}
