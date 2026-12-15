import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { outcomeOf, type Outcome } from './outcome';

export type { Outcome } from './outcome';

type Native = { isSupported(): Promise<boolean>; checkAge(age: number): Promise<{ outcome?: string; error?: string }> };

const native = (): Native | null => (Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('IdVerifier') : null);

export async function verifierAvailable(): Promise<boolean> {
  try {
    return (await native()?.isSupported()) ?? false;
  } catch {
    return false;
  }
}

export async function checkAge(age: number): Promise<Outcome> {
  const module = native();
  if (!module) return { kind: 'failed', why: 'This needs an iPhone build with the ID reader in it.' };
  try {
    return outcomeOf(await module.checkAge(age));
  } catch {
    return { kind: 'failed', why: 'The check could not be finished.' };
  }
}
