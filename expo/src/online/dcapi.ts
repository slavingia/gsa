// A native build has no Digital Credentials API: the page runs the same flow against the sample wallet instead.
import type { Protocol } from './protocol';

export type Answer = { protocol: string; data: unknown };

/** The origin a wallet would bind the answer to. Native builds play the web build's origin. */
export const pageOrigin = () => 'https://slavingia.github.io';

export async function protocolsHere(): Promise<Protocol[]> {
  return [];
}

export async function askWallet(_requests: { protocol: Protocol; data: unknown }[]): Promise<Answer> {
  throw new Error('This build has no Digital Credentials API');
}
