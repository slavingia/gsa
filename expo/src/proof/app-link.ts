import {
  currentChallenge, is32Bytes, isDemoPublicKey, issuerScheme, json, program, readBody, simulatorHeader,
  verifyIncome, walletScheme, type Challenge, type SimulatorKeys,
} from './income.ts';

export type SignIn = { nonce: string; iat: number };
const seconds = () => Math.floor(Date.now() / 1000);

function sign(keys: SimulatorKeys, type: string, data: object) {
  const input = simulatorHeader(type, 'wallet') + '.' + json(data);
  return input + '.' + keys.sign(input);
}

function read(keys: SimulatorKeys, path: string, prefix: string, type: string) {
  if (!path.startsWith(prefix) || path.length > 2400) return;
  const parts = path.slice(prefix.length).split('.');
  const [head, body, signature] = parts;
  if (parts.length !== 3 || head !== simulatorHeader(type, 'irs') || signature.length !== 86 ||
      !keys.verify(head + '.' + body, signature)) return;
  return readBody(body);
}

export function freshSignIn(request: SignIn, now = seconds()) {
  return is32Bytes(request.nonce) && Number.isSafeInteger(request.iat) && request.iat <= now && now - request.iat < 300;
}

export function readSignIn(keys: SimulatorKeys, path: string, now = seconds()): SignIn | undefined {
  try {
    const r = read(keys, path, walletScheme + 'sign-in#request=', 'sign-in-request');
    if (!r || Object.keys(r).length !== 7 || r.v !== 1 || r.requester !== 'IRS app' ||
        r.origin !== issuerScheme || r.aud !== walletScheme || r.returnTo !== issuerScheme + 'sign-in' ||
        !freshSignIn(r, now) || !keys.take(r.nonce, r.iat + 300)) return;
    return { nonce: r.nonce, iat: r.iat };
  } catch {
    return;
  }
}

export function signInReply(keys: SimulatorKeys, request: SignIn, name?: string, now = seconds()) {
  if (!freshSignIn(request, now)) throw new Error('Expired request');
  const answer = name ? { status: 'approved', name, accountId: '80524917' } : { status: 'cancelled' };
  return issuerScheme + 'sign-in#reply=' + sign(keys, 'sign-in-reply', {
    iss: walletScheme, aud: issuerScheme, nonce: request.nonce, iat: now, ...answer,
  });
}

export function requestProof(keys: SimulatorKeys, now = seconds()) {
  const key = keys.issuer();
  const nonce = keys.nonce();
  if (!key || !isDemoPublicKey(key) || !is32Bytes(nonce)) throw new Error('Simulator unavailable');
  const request = {
    v: 1, requester: 'Login.gov app concept', ...program, nonce, origin: walletScheme, aud: issuerScheme,
    returnTo: walletScheme + 'income', iat: now,
  };
  return {
    challenge: { key, nonce, iat: now },
    url: issuerScheme + 'income#request=' + sign(keys, 'income-request', request),
  };
}

export async function readProof(keys: SimulatorKeys, path: string, challenge: Challenge, now = seconds()) {
  try {
    if (!currentChallenge(challenge, now)) return 'invalid' as const;
    const prefix = walletScheme + 'income#proof=';
    if (path.startsWith(prefix)) return verifyIncome(path.slice(prefix.length), challenge, now, keys);
    const r = read(keys, path, walletScheme + 'income#reply=', 'income-reply');
    if (r && Object.keys(r).length === 5 && r.iss === issuerScheme && r.aud === walletScheme &&
        Number.isSafeInteger(r.iat) && r.iat >= challenge.iat && r.iat <= now && r.nonce === challenge.nonce) {
      for (const status of ['back', 'unavailable', 'declined'] as const) {
        if (status === r.status) return status;
      }
    }
  } catch {
    return 'invalid' as const;
  }
  return 'invalid' as const;
}
