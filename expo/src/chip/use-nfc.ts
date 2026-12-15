import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { nfcAvailable } from './nfc';

/** Whether this phone can read a chip. Null while the phone is asked. A browser answers no at once. */
export function useNfc(): boolean | null {
  const [nfc, setNfc] = useState<boolean | null>(Platform.OS === 'web' ? false : null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let here = true;
    nfcAvailable().then((found) => here && setNfc(found));
    return () => {
      here = false;
    };
  }, []);
  return nfc;
}
