import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { installedIssuer, paired } from '../../proof/simulator';
import { goToWallet } from '../../store';

const irs = 'irs://';

/**
 * Whether the real IRS app is on this phone and paired with this wallet. Undefined while the phone is asked.
 * A browser has no IRS app, and neither does a build without the pairing, so both answer false at once.
 */
export function useRealIrs(): boolean | undefined {
  const [real, setReal] = useState<boolean | undefined>(paired ? undefined : false);
  useEffect(() => {
    if (!paired) return;
    let here = true;
    installedIssuer().then((found) => here && setReal(!!found));
    return () => {
      here = false;
    };
  }, []);
  return real;
}

export const openRealIrs = () => void Linking.openURL(irs).catch(() => {});

/**
 * Where the wallet's own IRS pages would have come back after verifying. With the real IRS app installed there is
 * nothing to imitate: the wallet is left open underneath and the phone switches to the IRS app, which asks to sign in.
 */
export function BackToIrs() {
  useEffect(() => {
    goToWallet();
    openRealIrs();
  }, []);
  return null;
}
