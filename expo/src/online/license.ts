// Verifying a person from the mobile driver's license in their phone's wallet: the request, the wallet's sealed
// answer, and the checks that decide whether it is enough. It is the Annex C path a website uses (annexc.ts), with the
// sample wallet answering. A license from any state on the trust lists passes the same way; nothing here is
// California's own except the sample holder. The state is not asked anything: its signature is checked on this phone.
import { MDL_DOCTYPE, MDL_NAMESPACE, type ItemsRequest, type TrustList, type Verified } from '../mdoc/types';
import { TRUST_LISTS } from '../mdoc/trust';
import { verifyDeviceResponse } from '../mdoc/verify';
import { elements } from '../proof/mdl';
import * as annexC from './annexc';
import { pageOrigin } from './dcapi';
import { sampleWallet } from './index';

/** The five fields America asks for, and which it keeps: the name and the birth date. */
const KEPT = ['given_name', 'family_name', 'birth_date'];
export const LICENSE_REQUEST: ItemsRequest = {
  docType: MDL_DOCTYPE,
  nameSpaces: { [MDL_NAMESPACE]: Object.fromEntries(elements.map((e) => [e, KEPT.includes(e)])) },
};

/**
 * Whether a checked license is enough to verify someone: every check passed, a state signed it, and all five fields
 * came back with the license itself still in date. What the DMV signed can outlive the license it describes.
 */
export function enough(v: Verified, now = new Date()): boolean {
  const fields = v.elements[MDL_NAMESPACE] ?? {};
  if (!v.ok || v.docType !== MDL_DOCTYPE || !/^US-[A-Z]{2}$/.test(v.issuer.state ?? '')) return false;
  if (!elements.every((e) => typeof fields[e] === 'string' && fields[e])) return false;
  return String(fields.expiry_date) >= now.toISOString().slice(0, 10);
}

export async function checkLicense(person: string, options: { trust?: TrustList[]; now?: Date; answer?: typeof sampleWallet } = {}): Promise<'verified' | 'invalid'> {
  try {
    const origin = pageOrigin();
    const request = annexC.prepare(LICENSE_REQUEST, origin);
    const data = await (options.answer ?? sampleWallet)({ protocol: request.protocol, data: request.data }, origin, undefined, person);
    const { deviceResponse, sessionTranscript } = request.open(data);
    const v = await verifyDeviceResponse(deviceResponse, sessionTranscript, { trust: options.trust ?? TRUST_LISTS, now: options.now });
    return enough(v, options.now) ? 'verified' : 'invalid';
  } catch {
    return 'invalid';
  }
}
