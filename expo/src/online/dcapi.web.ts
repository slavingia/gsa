// The W3C Digital Credentials API: navigator.credentials.get({ digital: { requests } }). Safari 26 and Chrome 141
// ship it. Feature-detected: a browser without it runs the sample wallet instead.
import type { Answer } from './dcapi';
import type { Protocol } from './protocol';

export type { Answer };

type DigitalCredentialStatic = { userAgentAllowsProtocol?: (protocol: string) => boolean };

export const pageOrigin = () => (typeof window === 'undefined' ? 'https://slavingia.github.io' : window.location.origin);

/** The protocols this browser will pass to a wallet, best first. Empty when it has no Digital Credentials API. */
export async function protocolsHere(): Promise<Protocol[]> {
  const dc = (globalThis as { DigitalCredential?: DigitalCredentialStatic }).DigitalCredential;
  if (!dc || typeof navigator === 'undefined' || !navigator.credentials) return [];
  const all: Protocol[] = ['org-iso-mdoc', 'openid4vp-v1-signed', 'openid4vp-v1-unsigned'];
  // Safari 26 knows only org-iso-mdoc and has no userAgentAllowsProtocol; Chrome has it.
  if (typeof dc.userAgentAllowsProtocol !== 'function') return ['org-iso-mdoc'];
  return all.filter((p) => dc.userAgentAllowsProtocol!(p));
}

/** Asks the phone's wallet. Must run from a tap. The browser and the person choose which request, if any, to answer. */
export async function askWallet(requests: { protocol: Protocol; data: unknown }[]): Promise<Answer> {
  const credential = (await navigator.credentials.get({ mediation: 'required', digital: { requests } } as CredentialRequestOptions)) as unknown as Answer | null;
  if (!credential) throw new Error('No ID was shared');
  return { protocol: credential.protocol, data: credential.data };
}
