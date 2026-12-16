// Hermes has no Web Crypto, so on a phone `crypto.getRandomValues` is missing and every library that asks for random
// bytes (the in-person reader's session key, through noble) throws. This puts the system's secure generator there.
// Browsers already have one and keep it. Imported first in the root layout, before anything that might need it.
import { getRandomValues } from 'expo-crypto';

const g = globalThis as { crypto?: Partial<Crypto> };
if (typeof g.crypto?.getRandomValues !== 'function') {
  g.crypto = Object.assign(g.crypto ?? {}, { getRandomValues: getRandomValues as Crypto['getRandomValues'] });
}
