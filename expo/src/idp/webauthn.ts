import type { CreationOptions, RequestOptions } from './client';

export const passkeysAvailable = () => false;

export async function createPasskey(_options: CreationOptions): Promise<{ credential_id: string; client_data_json: string; attestation_object: string }> {
  throw new Error('Passkeys need a browser or a native passkey module.');
}

export async function answerWithPasskey(_options: RequestOptions): Promise<{ credential_id: string; client_data_json: string; authenticator_data: string; signature: string }> {
  throw new Error('Passkeys need a browser or a native passkey module.');
}
