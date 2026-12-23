import { same, type Bytes } from '../chip/bytes';
import { decode, embedded } from '../mdoc/cbor';
import { readSign1 } from '../mdoc/cose';
import type { Check, TrustList } from '../mdoc/types';
import { verifyDeviceResponse } from '../mdoc/verify';
import { FEDERAL_DOCTYPE, FEDERAL_NAMESPACE, HANDOVER, type FederalClaims } from './credential';
import { transcriptOf } from './holder';
import { readStatus } from './status';

export const SHOWN = {
  fresh: 'Shown just now',
  once: 'Not shown to this checker before',
  mine: 'Made for this checker',
  kind: 'A federal ID credential',
  status: 'Not withdrawn by the issuer',
} as const;

export type Shown = {
  ok: boolean;
  checks: Check[];
  facts: Partial<FederalClaims>;
  issuer: string;
  validUntil?: string;
};

export type ShownOptions = {
  now?: Date;
  trust: TrustList[];
  /** The issuer's signed list of withdrawn credentials, fetched by the checker. Without it the answer is no. */
  statusList?: Bytes;
  /** The showings this checker has already accepted. */
  seen: Set<string>;
  /** A value the checker chose and handed to the holder first, when the two can talk both ways. */
  challenge?: Bytes;
  maxAge?: number;
};

export async function verifyShown(code: Bytes, options: ShownOptions): Promise<Shown> {
  const now = options.now ?? new Date();
  const out: Shown = { ok: false, checks: [], facts: {}, issuer: '' };
  let handover: unknown[];
  let response: Bytes;
  try {
    const envelope = decode(code) as Map<string, unknown>;
    handover = envelope.get('handover') as unknown[];
    response = envelope.get('response') as Bytes;
    if (!Array.isArray(handover) || handover[0] !== HANDOVER || !(handover[1] instanceof Uint8Array) || typeof handover[2] !== 'number' || !(response instanceof Uint8Array)) throw new Error();
  } catch {
    out.checks.push({ name: SHOWN.kind, ok: false, detail: 'The code is not one this checker reads' });
    return out;
  }
  const result = await verifyDeviceResponse(response, transcriptOf(handover), { trust: options.trust, now });
  out.checks.push(...result.checks);
  out.issuer = result.issuer.name;
  out.validUntil = result.validity.validUntil || undefined;
  out.checks.push({ name: SHOWN.kind, ok: result.docType === FEDERAL_DOCTYPE, detail: result.docType });

  const age = now.getTime() / 1000 - (handover[2] as number);
  const fresh = age <= (options.maxAge ?? 60) && age >= -5;
  out.checks.push({ name: SHOWN.fresh, ok: fresh, detail: fresh ? `${Math.max(0, Math.round(age))} seconds ago` : age < 0 ? 'Dated in the future' : 'The code is too old' });

  const id = (handover[1] as Bytes).join();
  const first = !options.seen.has(id);
  out.checks.push({ name: SHOWN.once, ok: first, detail: first ? 'First time' : 'This same code was shown before' });

  if (options.challenge) {
    const mine = handover[3] instanceof Uint8Array && same(handover[3], options.challenge);
    out.checks.push({ name: SHOWN.mine, ok: mine, detail: mine ? 'Answers this checker’s own challenge' : 'Made for someone else' });
  }

  let status = { state: 'unknown', detail: 'The credential names no list to check' } as ReturnType<typeof readStatus>;
  try {
    const doc = ((decode(response) as Map<string, unknown>).get('documents') as Map<string, unknown>[])[0];
    const auth = readSign1((doc.get('issuerSigned') as Map<string, unknown>).get('issuerAuth'));
    const mso = decode(embedded(decode(auth.payload!))!) as Map<string, unknown>;
    const list = (mso.get('status') as Map<string, unknown> | undefined)?.get('status_list') as Map<string, unknown> | undefined;
    if (list) status = readStatus(options.statusList, list.get('uri') as string, Number(list.get('idx')), options.trust, now);
  } catch {
    status = { state: 'unknown', detail: 'The credential could not be read' };
  }
  out.checks.push({ name: SHOWN.status, ok: status.state === 'valid', detail: status.detail });

  out.ok = out.checks.every((c) => c.ok);
  if (out.ok) {
    options.seen.add(id);
    out.facts = (result.elements[FEDERAL_NAMESPACE] ?? {}) as Partial<FederalClaims>;
  }
  return out;
}
