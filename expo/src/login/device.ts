import { requireOptionalNativeModule } from 'expo';

import type { Attestor } from './attested';
import type { Signer } from './credential';
import { base64, unbase64, utf8 } from './wire';

type Native = {
  platform: 'ios' | 'android';
  attestationSupported: boolean;
  createKey(id: string, challenge: string): Promise<{ publicKey: string; certificates: string[] }>;
  hasKey(id: string): Promise<boolean>;
  removeKey(id: string): Promise<void>;
  sign(id: string, data: string, reason: string): Promise<string>;
  enrolAttestation(clientDataHash: string): Promise<{ keyId: string; attestation: string | string[] }>;
  assertAttestation(keyId: string, clientData: string): Promise<string>;
  digitalIDAvailable(merchantIdentifier: string): Promise<boolean>;
  presentDigitalID?(nonce: string, merchantIdentifier: string): Promise<string>;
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

export const hasKey = async (id: string) => (native ? native.hasKey(id) : false);

export const removeKey = async (id: string) => {
  await native?.removeKey(id);
};

const MERCHANT = process.env.EXPO_PUBLIC_LOGIN_MERCHANT_ID ?? '';

export type Presentation = { format: 'apple_identity_document' | 'harness'; doc_type: string; response: string };

export const digitalId = {
  acted: false,
  wallet: native?.platform === 'android' ? 'Google Wallet' : 'Apple Wallet',
  available: async () => (native && MERCHANT ? native.digitalIDAvailable(MERCHANT).catch(() => false) : false),
  async present(nonce: string): Promise<Presentation> {
    if (!native?.presentDigitalID || !MERCHANT) throw new Error('This phone cannot present a Digital ID to this app.');
    return { format: 'apple_identity_document', doc_type: 'org.iso.23220.photoid.1', response: await native.presentDigitalID(base64(utf8(nonce)), MERCHANT) };
  },
};
