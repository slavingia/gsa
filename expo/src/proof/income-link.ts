import { checkIncome, demoIssuer, startIncome, walletOrigin, type Challenge } from './income';

const storageKey = 'walletconcept.income.pending';

export async function askForIncome(signal: AbortSignal, snapshot: () => unknown) {
  if (typeof window === 'undefined' || typeof location === 'undefined' || location.origin !== walletOrigin || window.top !== window.self || !globalThis.crypto?.subtle) return false;
  try {
    const response = await fetch(demoIssuer + '/.well-known/income-demo.json', {
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    });
    if (!response.ok) return false;
    const { challenge, url } = startIncome(await response.json(), location.origin);
    await crypto.subtle.importKey('jwk', challenge.key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (signal.aborted) return false;
    sessionStorage.setItem(storageKey, JSON.stringify({ challenge, snapshot: snapshot() }));
    location.replace(url);
    return true;
  } catch {
    return false;
  }
}

export function receiveIncome<T>() {
  if (typeof window === 'undefined' || typeof location === 'undefined' || location.origin !== walletOrigin) return;
  const page = window as Window & { __incomeReply?: string };
  const fragment = page.__incomeReply;
  delete page.__incomeReply;
  try {
    const record = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    if (!fragment) return;
    if (record && window.top === window.self) {
      const { challenge, snapshot }: { challenge: Challenge; snapshot: T } = JSON.parse(record);
      if (new URL(document.referrer).origin === demoIssuer) {
        return { snapshot, result: checkIncome(fragment, challenge, location.origin, document.referrer) };
      }
    }
  } catch {
    if (!fragment) return;
  }
  return { result: Promise.resolve('invalid' as const) };
}
