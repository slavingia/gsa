import { Redirect, useLocalSearchParams } from 'expo-router';

import { SealedIncome } from '../../src/components/sealed-income';
import { heldSealed, useWallet } from '../../src/store';
import { isFact } from '../../src/zk/sealed';

/** A sealed fact that has no card of its own: a rating, an enrollment, a record of earnings. */
export default function SealedFact() {
  const { fact, added } = useLocalSearchParams<{ fact?: string; added?: string }>();
  const wallet = useWallet();
  const sealed = isFact(fact) ? heldSealed(wallet, fact) : null;
  if (!sealed) return <Redirect href="/" />;
  return <SealedIncome sealed={sealed} added={!!added} />;
}
