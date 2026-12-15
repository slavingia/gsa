import { requireOptionalNativeModule } from 'expo';

import type { Attestor } from './attested';
import { base64, unbase64, type Signer } from './credential';

type Native = {
  platform: 'ios' | 'android';
  attestationSupported: boolean;
  createKey(id: string, challenge: string): Promise<{ publicKey: string; certificates: string[] }>;
  hasKey(id: string): Promise<boolean>;
  removeKey(id: string): Promise<void>;
  sign(id: string, data: string, reason: string): Promise<string>;
  enrolAttestation(clientDataHash: string): Promise<{ keyId: string; attestation: string | string[] }>;
  assertAttestation(keyId: string, clientData: string): Promise<string>;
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
