export const walletOrigin = 'http://127.0.0.1:4173';
export const demoIssuer = 'http://127.0.0.1:4174';
export const program = { purpose: 'Juniper Pool fee waiver', limit: 55000, year: 2025 } as const;
export const lifetime = 30 * 86400;
const returnTo = walletOrigin + '/?start=income';
const header = { alg: 'ES256', typ: 'income-proof+jwt', kid: 'irs-income-demo-v1' };
const seconds = () => Math.floor(Date.now() / 1000);
const encode = (data: Uint8Array) => btoa(String.fromCharCode(...data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const json = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));

function decode(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  if (encode(bytes) !== value) throw new Error('Invalid encoding');
  return bytes;
}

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

function is32Bytes(value: unknown) {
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

export async function verifyIncome(signed: string, challenge: Challenge, now = seconds()): Promise<IncomeProof | 'invalid' | 'mismatch'> {
  try {
    if (!globalThis.crypto?.subtle || signed.length > 2048) return 'invalid';
    const parts = signed.split('.');
    const [head, body, tail] = parts;
    if (parts.length !== 3 || head !== json(header) || tail.length !== 86 || !isDemoPublicKey(challenge.key)) return 'invalid';
    const key = await crypto.subtle.importKey('jwk', challenge.key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const input = new TextEncoder().encode(head + '.' + body);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, decode(tail), input)) return 'invalid';
    const a: Attribute = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(body)));
    if (body !== json(a) || Object.keys(a).length !== 10 || a.iss !== demoIssuer || a.aud !== walletOrigin ||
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
