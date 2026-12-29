import { fromByteArray, toByteArray } from 'base64-js';

export const walletOrigin = 'http://127.0.0.1:4173';
export const demoIssuer = 'http://127.0.0.1:4174';
/**
 * Ogden City’s fee reduction for the Marshall White Center’s programs. A family of four’s 2025 income “must not exceed” $46,771, and
 * the question a proof answers is “under”, so the limit is the next whole dollar. The words on every screen are in `limitText`.
 */
export const program = { purpose: 'Marshall White Center scholarship', limit: 46772, year: 2025 } as const;
export const limitText = '$46,771 or less';
export const incomeSaid = (yes: boolean) => (yes ? 'Yes, ' + limitText : 'No, over $46,771');
export const lifetime = 30 * 86400;
const returnTo = walletOrigin + '/?start=income';
const header = { alg: 'ES256', typ: 'income-proof+jwt', kid: 'irs-income-demo-v1' };
const seconds = () => Math.floor(Date.now() / 1000);
const encode = (data: Uint8Array) => fromByteArray(data).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const json = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));

function decode(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const bytes = Uint8Array.from(toByteArray(padded));
  if (encode(bytes) !== value) throw new Error('Invalid encoding');
  return bytes;
}

export function readBody(body: string) {
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(body)));
  if (body !== json(data)) throw new Error('Invalid message');
  return data;
}

export type SimulatorKeys = {
  issuer(): JsonWebKey | null;
  nonce(): string;
  sign(message: string): string;
  verify(message: string, signature: string): boolean;
  take(nonce: string, expires: number): boolean;
};

export const walletScheme = 'walletconcept://';
export const issuerScheme = 'irs://';
export const simulatorHeader = (type: string, sender: 'wallet' | 'irs') =>
  json({ alg: 'ES256', typ: type + '+jwt', kid: sender + '-simulator-demo-v1' });

export type Challenge = { nonce: string; iat: number; key: JsonWebKey };
export type Attribute = typeof program & {
  iss: string;
  aud: string;
  nonce: string;
  iat: number;
  exp: number;
  agi_under: boolean;
  filing_status: 'single' | 'joint';
};
export type IncomeProof = { attribute: Attribute; signed: string; challenge: Challenge };
export type Outcome = 'invalid' | 'mismatch' | 'unavailable' | 'declined' | 'back' | 'offline';

export function is32Bytes(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value) && value.length === 43;
}

export function isDemoPublicKey(key: JsonWebKey) {
  return key?.kty === 'EC' && key.crv === 'P-256' && Object.keys(key).length === 4 &&
    is32Bytes(key.x) && is32Bytes(key.y);
}

export function startIncome(key: JsonWebKey, origin: string, now = seconds()) {
  if (origin !== walletOrigin || !isDemoPublicKey(key)) throw new Error('Unknown demo');
  const nonce = encode(crypto.getRandomValues(new Uint8Array(32)));
  const request = { v: 1, requester: 'Login.gov app concept', ...program, nonce, origin, returnTo, iat: now };
  return { challenge: { nonce, iat: now, key }, url: demoIssuer + '/#request=' + json(request) };
}

export function currentChallenge(challenge: Challenge, now = seconds()) {
  return Number.isSafeInteger(challenge?.iat) && challenge.iat <= now && now - challenge.iat < 300 &&
    is32Bytes(challenge.nonce) && isDemoPublicKey(challenge.key);
}

export async function verifyIncome(signed: string, challenge: Challenge, now = seconds(), simulator?: SimulatorKeys): Promise<IncomeProof | 'invalid' | 'mismatch'> {
  try {
    if (signed.length > 2048) return 'invalid';
    const parts = signed.split('.');
    const [head, body, tail] = parts;
    if (parts.length !== 3 || tail.length !== 86 || !isDemoPublicKey(challenge.key)) return 'invalid';
    const input = head + '.' + body;
    if (simulator) {
      const key = simulator.issuer();
      if (head !== simulatorHeader('income-proof', 'irs') || !key || key.x !== challenge.key.x ||
          key.y !== challenge.key.y || !simulator.verify(input, tail)) return 'invalid';
    } else {
      if (!globalThis.crypto?.subtle || head !== json(header)) return 'invalid';
      const key = await crypto.subtle.importKey('jwk', challenge.key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, decode(tail), new TextEncoder().encode(input))) return 'invalid';
    }
    const a: Attribute = readBody(body);
    if (Object.keys(a).length !== 10 || a.iss !== (simulator ? issuerScheme : demoIssuer) || a.aud !== (simulator ? walletScheme : walletOrigin) ||
        a.purpose !== program.purpose || a.limit !== program.limit || a.year !== program.year ||
        typeof a.agi_under !== 'boolean' || (a.filing_status !== 'single' && a.filing_status !== 'joint') ||
        !Number.isSafeInteger(a.iat) || !Number.isSafeInteger(a.exp) || a.exp !== a.iat + lifetime ||
        a.iat > now || a.exp <= now || !currentChallenge(challenge, a.iat)) return 'invalid';
    if (!is32Bytes(a.nonce)) return 'invalid';
    if (a.nonce !== challenge.nonce) return 'mismatch';
    return { attribute: a, signed, challenge };
  } catch {
    return 'invalid';
  }
}

export async function checkIncome(fragment: string, challenge: Challenge, origin: string, referrer: string, now = seconds()): Promise<IncomeProof | Outcome> {
  try {
    if (origin !== walletOrigin || new URL(referrer).origin !== demoIssuer || !currentChallenge(challenge, now)) return 'invalid';
    for (const status of ['declined', 'back', 'unavailable'] as const) {
      if (fragment === '#' + status + '=' + challenge.nonce) return status;
    }
    if (!fragment.startsWith('#proof=')) return 'invalid';
    return await verifyIncome(fragment.slice(7), challenge, now);
  } catch {
    return 'invalid';
  }
}

export const incomeDate = (time: number) => new Date(time * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const returnStatus = (a: Attribute) => a.filing_status === 'joint' ? 'Joint return' : 'Single';
export const incomeAnswer = (a: Attribute) => a.agi_under ? 'Yes' : 'No';
