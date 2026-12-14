// Ask for a mobile driver's license online, open the answer in the page, and check it. Nothing is sent anywhere:
// the key that opens the answer is made here, and the answer, once opened, goes only to verifyDeviceResponse.
import { sampleHolder } from '../mdoc/sample';
import type { ItemsRequest, SampleHolder, Verified, VerifyDeviceResponse } from '../mdoc/types';
import { TRUST_LISTS } from '../mdoc/trust';
import { verifyDeviceResponse } from '../mdoc/verify';
import * as annexC from './annexc';
import { askWallet, pageOrigin, protocolsHere } from './dcapi';
import * as openid4vp from './openid4vp';
import type { Prepared, Protocol } from './protocol';
import { itemsFor, type Use } from './uses';

export { protocolsHere } from './dcapi';
export type { Protocol } from './protocol';
export { USES, LABELS, shown, itemsFor, type Use } from './uses';

export const PROTOCOL_NAME: Record<Protocol, string> = {
  'org-iso-mdoc': 'ISO 18013-7 Annex C',
  'openid4vp-v1-unsigned': 'OpenID4VP 1.0',
};

export type Online = {
  /** True when a real wallet answered. Then what came back is real and lives only in the caller's state. */
  real: boolean;
  protocol: Protocol;
  asked: ItemsRequest;
  /** Size of the encrypted answer and of the DeviceResponse inside it. */
  sizes: { sealed: number; response: number };
  verified: Verified;
};

export function prepare(protocol: Protocol, items: ItemsRequest, origin: string): Prepared {
  return protocol === 'org-iso-mdoc' ? annexC.prepare(items, origin) : openid4vp.prepare(items, origin);
}

/** The sample wallet: reads the request as a wallet would, has the sample holder answer, and seals it to the page. */
export async function sampleWallet(request: { protocol: Protocol; data: unknown }, origin: string, holder: SampleHolder = sampleHolder, person?: string) {
  const wallet = request.protocol === 'org-iso-mdoc' ? annexC.readRequest(request.data as Parameters<typeof annexC.readRequest>[0], origin) : openid4vp.readRequest(request.data as unknown as Parameters<typeof openid4vp.readRequest>[0], origin);
  const deviceResponse = await holder({ request: wallet.items, sessionTranscript: wallet.sessionTranscript, person });
  return wallet.seal(deviceResponse);
}

const sizeOf = (data: unknown) => (typeof data === 'string' ? data.length : JSON.stringify(data ?? '').length);

/**
 * Asks for the use. With `real`, asks the phone's wallet through the browser, offering every protocol the browser
 * allows; otherwise the sample wallet answers with the sample protocol. Either way the page decrypts, rebuilds the
 * SessionTranscript and verifies.
 */
export async function askOnline(options: { use: Use; real: boolean; protocol?: Protocol; person?: string; origin?: string; verify?: VerifyDeviceResponse; holder?: SampleHolder; ask?: typeof askWallet }): Promise<Online> {
  const items = itemsFor(options.use);
  const origin = options.origin ?? pageOrigin();
  const verify = options.verify ?? verifyDeviceResponse;
  let request: Prepared;
  let data: unknown;
  if (options.real) {
    const offered = (options.protocol ? [options.protocol] : await protocolsHere()).map((p) => prepare(p, items, origin));
    if (!offered.length) throw new Error('This browser cannot ask a wallet');
    const answer = await (options.ask ?? askWallet)(offered.map((r) => ({ protocol: r.protocol, data: r.data })));
    const match = offered.find((r) => r.protocol === answer.protocol);
    if (!match) throw new Error(`The wallet answered in ${answer.protocol}`);
    request = match;
    data = answer.data;
  } else {
    request = prepare(options.protocol ?? 'org-iso-mdoc', items, origin);
    data = await sampleWallet(request, origin, options.holder, options.person);
  }
  const { deviceResponse, sessionTranscript } = request.open(data);
  const verified = await verify(deviceResponse, sessionTranscript, { trust: TRUST_LISTS });
  return { real: options.real, protocol: request.protocol, asked: items, sizes: { sealed: sizeOf(data), response: deviceResponse.length }, verified };
}
