import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { assertionRequest, creationRequest, madeFrom, usedFrom } from './android-passkey';
import type { Attestor } from './attested';
import type { Signer } from './credential';
import { flagsOf, prf, unsupported } from './passkey';
import type { Webauthn } from './pages';
import { WalletError, type Offered, type PasskeyAsk, type PasskeyMade, type PasskeyOffer, type PasskeyUsed, type Presentation, type Readiness } from './handoff';
import { base64, unbase64, utf8 } from './wire';

type Native = {
  platform: 'ios' | 'android';
  attestationSupported: boolean;
  digitalIDSupported?: boolean;
  managedDevice?(): Promise<string | null>;
  createKey(id: string, challenge: string): Promise<{ publicKey: string; certificates: string[] }>;
  hasKey(id: string): Promise<boolean>;
  removeKey(id: string): Promise<void>;
  sign(id: string, data: string, reason: string): Promise<string>;
  enrolAttestation(clientDataHash: string): Promise<{ keyId: string; attestation: string | string[] }>;
  assertAttestation(keyId: string, clientData: string): Promise<string>;
  digitalIDAvailable(merchantIdentifier: string): Promise<boolean>;
  presentDigitalID?(nonce: string, merchantIdentifier: string): Promise<string>;
  digitalCredentialsAvailable?(): Promise<boolean>;
  presentDigitalCredential?(request: string): Promise<string>;
  passkeySupported?: boolean;
  createPasskey?(relyingParty: string, challenge: string, userID: string, name: string, excluded: string[], verification: string, salt: string | null): Promise<PasskeyMade>;
  assertPasskey?(relyingParty: string, challenge: string, allowed: string[], verification: string, salt: string | null): Promise<PasskeyUsed>;
  createPasskeyJson?(request: string): Promise<string>;
  getPasskeyJson?(request: string): Promise<string>;
};

const native = requireOptionalNativeModule<Native>('LoginDevice');

export const hardware = { available: !!native, kind: native ? (native.platform === 'ios' ? 'Secure Enclave' : 'secure hardware') : 'none', attested: !!native?.attestationSupported };

export const signer: Signer | null = native && {
  async create(id, challenge) {
    const made = await native.createKey(id, base64(challenge));
    return { publicKey: unbase64(made.publicKey), attestation: made.certificates.length ? { format: 'android-key', certificates: made.certificates.map(unbase64) } : { format: 'none' } };
  },
  sign: async (id, data, reason) => unbase64(await native.sign(id, base64(data), reason)),
};

export const attestor: Attestor | null =
  native && native.attestationSupported
    ? {
        platform: native.platform,
        enrol: (hash) => native.enrolAttestation(base64(hash)),
        assert: (keyId, clientData) => native.assertAttestation(keyId, base64(clientData)),
      }
    : null;

/**
 * The token an agency's device management puts in this app's managed configuration (`deviceToken`), which shows the
 * server that an agent is on a phone their agency manages. Null on every other phone.
 */
export const managedDevice = async (): Promise<string | null> => (await native?.managedDevice?.().catch(() => null)) ?? null;

export const hasKey = async (id: string) => (native ? native.hasKey(id) : false);

export const removeKey = async (id: string) => {
  await native?.removeKey(id);
};

const MERCHANT = process.env.EXPO_PUBLIC_LOGIN_MERCHANT_ID ?? '';

export type Wallet = { id: 'apple' | 'google'; name: string; label: string; added: string; acted: boolean; help: string };

const APPLE: Wallet = { id: 'apple', name: 'Apple Wallet', label: 'Verify with Apple Wallet', added: 'Digital ID added', acted: false, help: 'https://support.apple.com/en-us/123719' };
const GOOGLE: Wallet = { id: 'google', name: 'Google Wallet', label: 'Verify with Google Wallet', added: 'ID pass added', acted: false, help: 'https://support.google.com/wallet/answer/15284332' };

export const switchable = false;

type Keys = {
  create(rp: string, challenge: string, user: string, name: string, excluded: string[], verification: string, salt: string | null): Promise<PasskeyMade>;
  assert(rp: string, challenge: string, allowed: string[], verification: string, salt: string | null): Promise<PasskeyUsed>;
};

/** The phone's own passkey sheet: AuthenticationServices on iPhone, Credential Manager on Android. */
const keys: Keys | null = !native?.passkeySupported
  ? null
  : native.createPasskey && native.assertPasskey
    ? { create: native.createPasskey, assert: native.assertPasskey }
    : native.createPasskeyJson && native.getPasskeyJson
      ? {
          create: async (rp, challenge, user, name, excluded, verification, salt) => madeFrom(await native.createPasskeyJson!(creationRequest({ rp, challenge, user, name, excluded, verification, salt }))),
          assert: async (rp, challenge, allowed, verification, salt) => usedFrom(await native.getPasskeyJson!(assertionRequest({ rp, challenge, allowed, verification, salt }))),
        }
      : null;

const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;

export const passkeys = !!keys;

export async function createPasskey(offer: PasskeyOffer): Promise<PasskeyMade | null> {
  if (!keys) return null;
  try {
    return await keys.create(offer.rp, offer.challenge, offer.user, offer.name, [], 'required', null);
  } catch (error) {
    if (codeOf(error) === 'ERR_PASSKEY_CANCELLED') return null;
    throw error;
  }
}

/** True where the phone can sign in with a passkey it holds, naming no account. */
export const passkeySignIn = !!keys;

/** The system's passkey sheet, offering every passkey this phone holds for the server. Null when the person cancels, or has none. */
export async function signWithPasskey(ask: PasskeyAsk): Promise<PasskeyUsed | null> {
  if (!keys) return null;
  try {
    return await keys.assert(ask.rp, ask.challenge, [], 'required', ask.salt ?? null);
  } catch (error) {
    if (codeOf(error) === 'ERR_PASSKEY_CANCELLED' || codeOf(error) === 'ERR_PASSKEY_NONE') return null;
    throw error;
  }
}

const plain = (url: string) => base64(unbase64(url.replace(/-/g, '+').replace(/_/g, '/')));

const VERIFICATION = ['required', 'preferred', 'discouraged'];

export async function webauthn(ask: Webauthn, _origin: string): Promise<Record<string, string> | null> {
  if (!keys) throw new Error('This phone cannot use a passkey here.');
  const refused = unsupported(ask);
  if (refused) throw new Error(refused);
  const verification = VERIFICATION.includes(ask.user_verification ?? '') ? (ask.user_verification as string) : 'preferred';
  const salt = prf(ask.prf_salt);
  const secret = (answer: { prf?: string }): Record<string, string> => (salt && prf(answer.prf) ? { prf_output: plain(answer.prf!) } : {});
  try {
    if (ask.kind === 'create') {
      if (!ask.user) throw new Error('This phone cannot make a passkey here.');
      const made = await keys.create(ask.rp_id, ask.challenge, ask.user.id, ask.user.name.trim() || 'Login.gov', ask.exclude ?? [], verification, salt);
      const object = unbase64(plain(made.attestationObject));
      return { credential_id: plain(made.id), attestation_object: base64(object), client_data_json: plain(made.clientDataJSON), authenticator_data_flags: String(flagsOf(object) ?? ''), transports: 'internal,hybrid', ...secret(made) };
    }
    const used = await keys.assert(ask.rp_id, ask.challenge, ask.allow ?? [], verification, salt);
    return { credential_id: plain(used.id), authenticator_data: plain(used.authenticatorData), client_data_json: plain(used.clientDataJSON), signature: plain(used.signature), ...secret(used) };
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_PASSKEY_CANCELLED') return null;
    throw error;
  }
}

export const here = (_platform?: 'ios' | 'android'): Wallet => (Platform.OS === 'ios' ? APPLE : GOOGLE);

export type Acting = 'id' | 'none' | 'declines';

export async function ready(wallet: Wallet, offered: Offered, _acting?: Acting): Promise<Readiness> {
  if (wallet.id === 'apple') {
    if (!offered.apple || !native || !MERCHANT || !native.presentDigitalID) return 'not_offered';
    if (!native.digitalIDSupported) return 'old';
    return (await native.digitalIDAvailable(MERCHANT).catch(() => false)) ? 'ready' : 'no_id';
  }
  if (!offered.openid4vp || !native?.presentDigitalCredential) return 'not_offered';
  return ((await native.digitalCredentialsAvailable?.().catch(() => false)) ?? false) ? 'ready' : 'old';
}

const CODES: Record<string, WalletError['code']> = { ERR_WALLET_CANCELLED: 'cancelled', ERR_WALLET_NO_ID: 'no_id' };

export async function present(wallet: Wallet, offered: Offered, nonce: string, _acting?: Acting): Promise<Presentation> {
  try {
    if (wallet.id === 'apple' && native?.presentDigitalID) return { format: 'apple_identity_document', response: await native.presentDigitalID(base64(utf8(nonce)), MERCHANT) };
    if (wallet.id === 'google' && native?.presentDigitalCredential && offered.openid4vp) return { format: 'openid4vp_dc_api', response: await native.presentDigitalCredential(offered.openid4vp) };
  } catch (error) {
    throw new WalletError(CODES[(error as { code?: string })?.code ?? ''] ?? 'failed');
  }
  throw new WalletError('failed');
}
