// Ask for a mobile driver's license online, open the answer in the page, and check it. Nothing is sent anywhere:
// the key that opens the answer is made here, and the answer, once opened, goes only to verifyDeviceResponse.
import { SAMPLE_ID_PASS_HOLDERS, SAMPLE_LICENSE_HOLDERS, sampleHolder } from '../mdoc/sample';
import { MDL_DOCTYPE, type ItemsRequest, type SampleHolder, type Verified, type VerifyDeviceResponse } from '../mdoc/types';
import { TRUST_LISTS } from '../mdoc/trust';
import { verifyDeviceResponse } from '../mdoc/verify';
import * as annexC from './annexc';
import { askWallet, pageOrigin, protocolsHere } from './dcapi';
import * as openid4vp from './openid4vp';
import type { Prepared, Protocol } from './protocol';
import type { PersonaId } from '../data';
import { post, signAnnexC, signerUrl, signOpenid4vp, type Post } from './signer';
import { alternativesFor, itemsFor, type Use } from './uses';

export { protocolsHere } from './dcapi';
export type { Protocol } from './protocol';
export { USES, LABELS, shown, itemsFor, alternativesFor, type Use } from './uses';
export { signerUrl } from './signer';

export const PROTOCOL_NAME: Record<Protocol, string> = {
  'org-iso-mdoc': 'ISO 18013-7 Annex C',
  'openid4vp-v1-unsigned': 'OpenID4VP 1.0',
  'openid4vp-v1-signed': 'OpenID4VP 1.0, signed',
};

export type Online = {
  real: boolean;
  protocol: Protocol;
  signed: boolean;
  asked: ItemsRequest;
  sizes: { sealed: number; response: number };
  verified: Verified;
};

export function prepare(protocol: Protocol, items: ItemsRequest | ItemsRequest[], origin: string): Prepared {
  const all = Array.isArray(items) ? items : [items];
  return protocol === 'org-iso-mdoc' ? annexC.prepare(all[0], origin) : openid4vp.prepare(all, origin);
}

export async function prepareAll(protocols: Protocol[], items: ItemsRequest[], origin: string, signer: string | undefined = signerUrl(), send: Post = post): Promise<Prepared[]> {
  const out: Prepared[] = [];
  const signedOr = async (plain: Prepared, sign: (p: Prepared, url: string, send: Post) => Promise<Prepared>) => {
    if (!signer) return undefined;
    try {
      return await sign(plain, signer, send);
    } catch {
      return undefined;
    }
  };
  if (protocols.includes('org-iso-mdoc')) {
    const plain = annexC.prepare(items[0], origin);
    out.push((await signedOr(plain, signAnnexC)) ?? plain);
  }
  if (protocols.includes('openid4vp-v1-signed') || protocols.includes('openid4vp-v1-unsigned')) {
    const plain = openid4vp.prepare(items, origin);
    const signed = protocols.includes('openid4vp-v1-signed') ? await signedOr(plain, signOpenid4vp) : undefined;
    if (signed) out.push(signed);
    if (protocols.includes('openid4vp-v1-unsigned')) out.push(plain);
  }
  return out;
}

const holdsFor = (person?: string) => (docType: string) => ((docType === MDL_DOCTYPE ? SAMPLE_LICENSE_HOLDERS : SAMPLE_ID_PASS_HOLDERS) as string[]).includes((person ?? 'jordan') as PersonaId);

export async function sampleWallet(request: { protocol: Protocol; data: unknown }, origin: string, holder: SampleHolder = sampleHolder, person?: string) {
  const holds = holdsFor(person);
  const wallet =
    request.protocol === 'org-iso-mdoc'
      ? annexC.readRequest(request.data as Parameters<typeof annexC.readRequest>[0], origin, holds)
      : request.protocol === 'openid4vp-v1-signed'
        ? openid4vp.readSignedRequest(request.data as { request: string }, origin, holds)
        : openid4vp.readRequest(request.data as unknown as Parameters<typeof openid4vp.readRequest>[0], origin, holds);
  if ((wallet as { valid?: boolean }).valid === false) throw new Error('The request’s signature does not match its certificate');
  const deviceResponse = await holder({ request: wallet.items, sessionTranscript: wallet.sessionTranscript, person });
  return wallet.seal(deviceResponse);
}

const sizeOf = (data: unknown) => (typeof data === 'string' ? data.length : JSON.stringify(data ?? '').length);

export async function askOnline(options: { use: Use; real: boolean; protocol?: Protocol; person?: string; origin?: string; verify?: VerifyDeviceResponse; holder?: SampleHolder; ask?: typeof askWallet; signer?: string; send?: Post }): Promise<Online> {
  const items = alternativesFor(options.use);
  const origin = options.origin ?? pageOrigin();
  const verify = options.verify ?? verifyDeviceResponse;
  const signer = options.signer ?? signerUrl();
  let request: Prepared;
  let data: unknown;
  if (options.real) {
    const offered = await prepareAll(options.protocol ? [options.protocol] : await protocolsHere(), items, origin, signer, options.send);
    if (!offered.length) throw new Error('This browser cannot ask a wallet');
    const answer = await (options.ask ?? askWallet)(offered.map((r) => ({ protocol: r.protocol, data: r.data })));
    const match = offered.find((r) => r.protocol === answer.protocol);
    if (!match) throw new Error(`The wallet answered in ${answer.protocol}`);
    request = match;
    data = answer.data;
  } else {
    [request] = await prepareAll([options.protocol ?? 'org-iso-mdoc'], items, origin, signer, options.send);
    if (!request) throw new Error('This request needs a signing service');
    data = await sampleWallet(request, origin, options.holder, options.person);
  }
  const { deviceResponse, sessionTranscript, items: answered } = request.open(data);
  const verified = await verify(deviceResponse, sessionTranscript, { trust: TRUST_LISTS });
  return { real: options.real, protocol: request.protocol, signed: !!request.signed, asked: answered ?? request.items, sizes: { sealed: sizeOf(data), response: deviceResponse.length }, verified };
}
