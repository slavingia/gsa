// The income question between two apps on one phone: America asks, the IRS app answers with a signature. It is the
// same signed answer as the paired builds use (income.ts). The IRS app's key is made for the visit, and America takes
// it from the link the phone says came from the IRS app. A real app would use a key the IRS publishes.
import { p256 } from '@noble/curves/nist.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { openApp } from '../apps/phone';
import { b64u, unb64u, utf8 } from '../online/b64';
import { issuerScheme, json, lifetime, program, simulatorHeader, verifyIncome, walletScheme, type Attribute, type IncomeProof, type Outcome, type SimulatorKeys } from './income';

const seconds = () => Math.floor(Date.now() / 1000);

let pending: { nonce: string; iat: number; finish: (result: IncomeProof | Outcome) => void } | null = null;

/** America: opens the IRS app with the question, and waits for what comes back. */
export function askIrsApp(signal: AbortSignal): Promise<IncomeProof | Outcome> {
  pending?.finish('back');
  return new Promise((resolve) => {
    const asked = {
      nonce: b64u(randomBytes(32)), iat: seconds(),
      finish(result: IncomeProof | Outcome) {
        if (pending !== asked) return;
        pending = null;
        resolve(result);
      },
    };
    pending = asked;
    signal.addEventListener('abort', () => asked.finish('back'));
    openApp('irs', 'income', { nonce: asked.nonce });
  });
}

/** America: the IRS app answered. */
export async function proofFrom({ nonce, proof, key, status }: Record<string, string>) {
  const asked = pending;
  if (!asked) return;
  if (status === 'declined' && nonce === asked.nonce) return asked.finish('declined');
  try {
    const { x, y } = JSON.parse(key);
    const jwk = { kty: 'EC', crv: 'P-256', x, y };
    const point = Uint8Array.of(4, ...unb64u(x), ...unb64u(y));
    const keys = {
      issuer: () => jwk,
      verify: (message: string, signature: string) => p256.verify(unb64u(signature), utf8(message), point, { lowS: false }),
    } as SimulatorKeys;
    asked.finish(await verifyIncome(proof, { nonce: asked.nonce, iat: asked.iat, key: jwk }, seconds(), keys));
  } catch {
    asked.finish('invalid');
  }
}

const secret = p256.utils.randomSecretKey();

/** The IRS app: signs the one yes or no, with the return type and dates, for this request only. */
export function signIncome(nonce: string, under: boolean, filing_status: Attribute['filing_status']) {
  const iat = seconds();
  const attribute: Attribute = { iss: issuerScheme, aud: walletScheme, ...program, nonce, iat, exp: iat + lifetime, agi_under: under, filing_status };
  const input = simulatorHeader('income-proof', 'irs') + '.' + json(attribute);
  const point = p256.getPublicKey(secret, false);
  return {
    nonce, proof: `${input}.${b64u(p256.sign(utf8(input), secret))}`,
    key: JSON.stringify({ x: b64u(point.slice(1, 33)), y: b64u(point.slice(33)) }),
  };
}
