import type { CreationOptions, RequestOptions } from './client';

const decode = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const encode = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const passkeysAvailable = () => typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && window.isSecureContext && !/^[\d.:[\]]+$/.test(window.location.hostname);

export async function createPasskey(options: CreationOptions) {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: decode(options.challenge),
      rp: options.rp,
      user: { id: decode(options.user.id), name: options.user.name, displayName: options.user.display_name },
      pubKeyCredParams: options.pub_key_cred_params,
      authenticatorSelection: { residentKey: options.authenticator_selection.resident_key as ResidentKeyRequirement, userVerification: options.authenticator_selection.user_verification as UserVerificationRequirement },
      timeout: options.timeout,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('No passkey was created.');
  const response = credential.response as AuthenticatorAttestationResponse;
  return { credential_id: credential.id, client_data_json: encode(response.clientDataJSON), attestation_object: encode(response.attestationObject) };
}

export async function answerWithPasskey(options: RequestOptions) {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: decode(options.challenge),
      rpId: options.rp_id,
      allowCredentials: options.allow_credentials.map((c) => ({ id: decode(c.id), type: c.type })),
      userVerification: options.user_verification as UserVerificationRequirement,
      timeout: options.timeout,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('No passkey answered.');
  const response = credential.response as AuthenticatorAssertionResponse;
  return { credential_id: credential.id, client_data_json: encode(response.clientDataJSON), authenticator_data: encode(response.authenticatorData), signature: encode(response.signature) };
}
