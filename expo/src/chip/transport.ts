// Hands the reader a phone's NFC radio. The two platforms answer in different shapes: Android returns the reply
// with its status word on the end, and iOS returns the reply and the two status bytes apart.
import type { Bytes } from './bytes';
import type { Transceive } from './session';

export type Radio = {
  os: 'ios' | 'android';
  transceive: (bytes: number[]) => Promise<number[]>;
  sendCommandApdu: (bytes: number[]) => Promise<{ response: number[]; sw1: number; sw2: number }>;
};

export function radioTransceive(radio: Radio): Transceive {
  return async (command: Bytes) => {
    const bytes = Array.from(command);
    if (radio.os === 'ios') {
      const { response, sw1, sw2 } = await radio.sendCommandApdu(bytes);
      return Uint8Array.from([...response, sw1, sw2]);
    }
    return Uint8Array.from(await radio.transceive(bytes));
  };
}
