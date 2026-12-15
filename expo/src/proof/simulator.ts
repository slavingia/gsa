import { requireOptionalNativeModule } from 'expo';
import { Linking, Platform } from 'react-native';

import { freshSignIn, readProof, readSignIn, requestProof, signInReply, type SignIn } from './app-link';
import { walletOrigin, walletScheme, type IncomeProof, type Outcome, type SimulatorKeys } from './income';

const bridge = Platform.OS === 'ios' ? requireOptionalNativeModule<SimulatorKeys>('WalletDemo') : null;
export const paired = bridge?.issuer?.() ? bridge : undefined;
let receive: ((path: string) => void) | undefined;

export function incomingLink(path: string, initial: boolean, begin: (request: SignIn | undefined, initial: boolean) => void) {
  if (path.startsWith(walletScheme + 'sign-in')) {
    begin(paired && readSignIn(paired, path), initial);
    return initial ? '/' : null;
  }
  if (paired && path.startsWith(walletScheme + 'income')) {
    if (receive) receive(path);
    else return '/income-request?rejected=1';
    return initial ? '/' : null;
  }
  return path;
}

export async function returnSignIn(request: SignIn, name?: string) {
  if (!paired || !freshSignIn(request)) throw new Error('Unavailable sign-in');
  await Linking.openURL(signInReply(paired, request, name));
}

export async function openWebWallet(signal: AbortSignal) {
  const url = walletOrigin + '/?start=income';
  try {
    const response = await fetch(url, { method: 'HEAD', credentials: 'omit', redirect: 'error', signal });
    if (response.ok && response.url === url && !signal.aborted) {
      await Linking.openURL(url);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function installedIssuer() {
  try {
    if (paired && await Linking.canOpenURL('irs://')) return paired;
  } catch {
    return;
  }
}

export async function switchForProof(keys: SimulatorKeys, signal: AbortSignal): Promise<IncomeProof | Outcome> {
  try {
    if (receive || signal.aborted) return 'back';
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
