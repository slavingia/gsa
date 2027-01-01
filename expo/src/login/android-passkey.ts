import type { PasskeyMade, PasskeyUsed } from './handoff';
import { prf } from './passkey';

/**
 * Android's Credential Manager takes a passkey request, and gives its answer, as the WebAuthn JSON a browser uses. The
 * native module only carries the two strings (LoginDeviceModule.kt), so what is in them is decided and tested here.
 */
const B64URL = /^[A-Za-z0-9_-]{1,4096}$/;

const credentials = (ids: string[]) => ids.map((id) => ({ type: 'public-key', id }));

type Creation = { rp: string; challenge: string; user: string; name: string; excluded: string[]; verification: string; salt?: string | null };

/** The secret only this passkey can make from the salt (WebAuthn's PRF extension). A password manager without it ignores this. */
const secret = (salt?: string | null) => (salt ? { extensions: { prf: { eval: { first: salt } } } } : {});

export function creationRequest({ rp, challenge, user, name, excluded, verification, salt }: Creation): string {
  return JSON.stringify({
    rp: { id: rp, name: 'Login.gov' },
    user: { id: user, name, displayName: name },
    challenge,
    pubKeyCredParams: [-7, -257].map((alg) => ({ type: 'public-key', alg })),
    excludeCredentials: credentials(excluded),
    // Kept by the phone's password manager with the account it is for, so a later sign-in can name nobody.
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: verification },
    attestation: 'none',
    timeout: 120_000,
    ...secret(salt),
  });
}

/** An empty list of allowed passkeys asks the phone to offer every passkey it holds for the site. */
export function assertionRequest({ rp, challenge, allowed, verification, salt }: { rp: string; challenge: string; allowed: string[]; verification: string; salt?: string | null }): string {
  return JSON.stringify({ rpId: rp, challenge, allowCredentials: credentials(allowed), userVerification: verification, timeout: 120_000, ...secret(salt) });
}

function parts<K extends string>(answer: string, names: readonly K[]): Record<K | 'id', string> & { prf?: string } {
  let read: { id?: unknown; response?: Record<string, unknown>; clientExtensionResults?: { prf?: { results?: { first?: unknown } } } } | null = null;
  try {
    read = JSON.parse(answer);
  } catch {}
  const found = { id: read?.id, ...Object.fromEntries(names.map((name) => [name, read?.response?.[name]])) } as Record<string, unknown>;
  // Base64url with or without its padding, which some password managers add.
  const plain = Object.entries(found).map(([name, value]) => [name, typeof value === 'string' ? value.replace(/=+$/, '') : '']);
  if (plain.some(([, value]) => !B64URL.test(value))) throw new Error('The phone’s answer could not be read.');
  const made = prf(read?.clientExtensionResults?.prf?.results?.first);
  return { ...Object.fromEntries(plain), ...(made ? { prf: made } : {}) };
}

export const madeFrom = (answer: string): PasskeyMade => parts(answer, ['clientDataJSON', 'attestationObject'] as const);

export const usedFrom = (answer: string): PasskeyUsed => parts(answer, ['clientDataJSON', 'authenticatorData', 'signature'] as const);
