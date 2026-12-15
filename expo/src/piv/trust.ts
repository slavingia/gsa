// The roots a PIV or CAC card is checked against. FPKI is the real Federal PKI, from npm run fpki: the Federal
// Common Policy CA G2 and the CAs below it, including the ones reached through the Federal Bridge (DoD's CAC
// issuers and the PIV-I issuers). The sample root signs only the sample card.
import { fromBinary } from '../chip/bytes';
import type { TrustRoot } from './check';
import { FPKI } from './fpki';

const b64 = (s: string) => {
  const raw = globalThis.atob(s);
  return fromBinary(raw);
};

export const FEDERAL_PKI: TrustRoot = { name: 'Federal Common Policy CA G2', root: b64(FPKI.root), cas: FPKI.cas.map(b64) };

export { FPKI };
