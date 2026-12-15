import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';

import { readProof, readSignIn, requestProof, type SignIn } from './app-link';
import { walletScheme, type IncomeProof, type Outcome, type SimulatorKeys } from './income';

const bridge = Platform.OS === 'ios' ? requireOptionalNativeModule<SimulatorKeys>('WalletDemo') : null;
export const paired = bridge?.issuer?.() ? bridge : undefined;
const signInListeners = new Set<() => void>();
let signIn: SignIn | undefined;
let receive: ((path: string) => void) | undefined;

export function currentSignIn() {
  return signIn;
}

function subscribe(listener: () => void) {
  signInListeners.add(listener);
  return () => { signInListeners.delete(listener); };
}

export function useSignIn() {
  return useSyncExternalStore(subscribe, currentSignIn, currentSignIn);
}

function updateSignIn(request?: SignIn) {
  signIn = request;
  for (const listener of signInListeners) listener();
}

export function finishSignIn(request: SignIn) {
  if (signIn === request) updateSignIn();
}

export function incomingLink(path: string, initial: boolean) {
  if (!paired) return path;
  if (path.startsWith(walletScheme + 'sign-in')) {
    const next = readSignIn(paired, path);
    if (!next) return signIn ? null : '/sign-in';
    updateSignIn(next);
    return initial ? '/sign-in' : null;
  }
  if (path.startsWith(walletScheme + 'income')) {
    if (receive) receive(path);
    else return '/income-request?rejected=1';
    return initial ? '/' : null;
  }
  return path;
}

export async function switchForProof(keys: SimulatorKeys, signal: AbortSignal): Promise<IncomeProof | Outcome> {
  try {
    if (receive || signIn || !await Linking.canOpenURL('irs://') || signal.aborted) return 'offline';
    const { challenge, url } = requestProof(keys);
    return await new Promise<IncomeProof | Outcome>((resolve) => {
      const finish = (result: IncomeProof | Outcome | Promise<IncomeProof | Outcome>) => {
        if (receive !== accept) return;
        receive = undefined;
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        resolve(result);
      };
      const accept = (path: string) => finish(readProof(keys, path, challenge));
      const cancel = () => finish('back');
      const timer = setTimeout(() => finish('invalid'), 300000);
      receive = accept;
      signal.addEventListener('abort', cancel);
      Linking.openURL(url).catch(() => finish('offline'));
    });
  } catch {
    return 'offline';
  }
}
