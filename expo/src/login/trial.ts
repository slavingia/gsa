import { sha256 } from '@noble/hashes/sha2.js';

import { randomBytes } from '../chip/crypto';
import { checkEvidence, type Evidence } from '../chip/evidence';
import type { Anchor } from '../chip/sod';
import type { Attestor } from './attested';
import type { Attested } from './diagnostics';
import { CHIP_PATH } from './handoff';
import { base64url, utf8, type Request, type Response, type Transport } from './wire';

export const TRIAL = process.env.EXPO_PUBLIC_LOGIN_TRIAL === '1';

export const TRIAL_ORIGIN = 'https://trial.invalid';

export const TRIAL_SESSION = '00000000-0000-4000-8000-000000000001';

const REASONS: [RegExp, string][] = [
  [/does not match the security object/, 'data_group_hash'],
  [/signature does not hold/, 'signature'],
  [/No trusted country/, 'untrusted'],
  [/check digits/, 'mrz'],
  [/expired/, 'expired_document'],
  [/signature over this request/, 'active_authentication'],
  [/copy/, 'clone_check'],
];

function trialCode(evidence: Evidence, anchors: Anchor[], now: Date): string | null {
  const verdict = checkEvidence(evidence, anchors, now, { requireBound: true });
  const offers = !!evidence.data_groups['14'] || !!evidence.data_groups['15'];
  const reasons = verdict.reasons.filter((reason) => offers || evidence.device.clone_checks.length > 0 || !/ran no check/.test(reason));
  if (!reasons.length) return null;
  return REASONS.find(([pattern]) => pattern.test(reasons[0]))?.[1] ?? 'malformed';
}

export function trialTransport(anchors: () => Anchor[], now: () => number = Date.now, random: (n: number) => Uint8Array = randomBytes): Transport {
  let issued: string | null = null;
  const answer = (request: Request, status: number, body: unknown): Response => ({ url: request.url, status, body: JSON.stringify(body), type: 'application/json' });
  return async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname !== CHIP_PATH) return answer(request, 404, { error: 'Not found' });
    if (request.method === 'GET') {
      issued = base64url(random(24));
      return answer(request, 200, { nonce: issued, expires_in: 300, account: 'this trial build' });
    }
    const evidence = request.json as Evidence;
    if (!issued || evidence.nonce !== issued) return answer(request, 422, { verified: false, error: 'nonce' });
    issued = null;
    const code = trialCode(evidence, anchors(), new Date(now()));
    return code ? answer(request, 422, { verified: false, error: code }) : answer(request, 200, { verified: true });
  };
}

export async function tryAttest(attestor: Attestor | null, clock: () => number = Date.now): Promise<Attested> {
  if (!attestor) return { supported: false, enrolled: null, asserted: null, ms: null };
  const began = clock();
  const data = utf8(JSON.stringify({ challenge: base64url(randomBytes(16)), trial: true }));
  let keyId: string | null = null;
  try {
    keyId = (await attestor.enrol(sha256(data))).keyId;
  } catch {
    return { supported: true, enrolled: false, asserted: null, ms: clock() - began };
  }
  try {
    await attestor.assert(keyId, data);
    return { supported: true, enrolled: true, asserted: true, ms: clock() - began };
  } catch {
    return { supported: true, enrolled: true, asserted: false, ms: clock() - began };
  }
}
