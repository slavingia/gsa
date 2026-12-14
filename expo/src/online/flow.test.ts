// The whole online flow with the wallet and the verifier stood in for: request, seal, open, transcript, verify.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { SampleHolder, Verified, VerifyDeviceResponse } from '../mdoc/types';
import { askOnline, prepare, sampleWallet } from './index';

const ORIGIN = 'https://slavingia.github.io';
const RESPONSE = Uint8Array.from({ length: 300 }, (_, i) => i & 0xff);

function doubles() {
  const seen: { holder?: Uint8Array; verifier?: Uint8Array; response?: Uint8Array } = {};
  const holder: SampleHolder = async ({ sessionTranscript }) => {
    seen.holder = sessionTranscript;
    return RESPONSE;
  };
  const verify: VerifyDeviceResponse = async (deviceResponse, sessionTranscript) => {
    seen.verifier = sessionTranscript;
    seen.response = deviceResponse;
    return { ok: true, checks: [] } as unknown as Verified;
  };
  return { seen, holder, verify };
}

for (const protocol of ['org-iso-mdoc', 'openid4vp-v1-unsigned'] as const) {
  test(`${protocol}: the sample wallet's answer opens, and page and wallet build the same SessionTranscript`, async () => {
    const { seen, holder, verify } = doubles();
    const result = await askOnline({ use: 'birth', real: false, protocol, origin: ORIGIN, holder, verify });
    assert.equal(result.protocol, protocol);
    assert.equal(result.real, false);
    assert.deepEqual(seen.response, RESPONSE);
    assert.ok(seen.holder && seen.verifier);
    assert.deepEqual(seen.verifier, seen.holder);
  });

  test(`${protocol}: an answer made for another origin does not open or does not match`, async () => {
    const { holder } = doubles();
    const request = prepare(protocol, { docType: 'x', nameSpaces: { n: { e: false } } }, ORIGIN);
    const sealed = await sampleWallet(request, 'https://evil.example', holder);
    if (protocol === 'org-iso-mdoc') {
      // HPKE binds the transcript as info, so the page cannot open it.
      assert.throws(() => request.open(sealed));
    } else {
      // JWE opens, but the transcript the wallet signed differs from the page's, so DeviceAuth would fail.
      const { holder: h2, seen } = doubles();
      await sampleWallet(request, 'https://evil.example', h2);
      assert.notDeepEqual(request.open(sealed).sessionTranscript, seen.holder);
    }
  });
}

test('a real ask passes the requests to the browser and opens the one the wallet answered', async () => {
  const { seen, holder, verify } = doubles();
  let offered: string[] = [];
  const result = await askOnline({
    use: 'age',
    real: true,
    protocol: 'openid4vp-v1-unsigned',
    origin: ORIGIN,
    verify,
    ask: async (requests) => {
      offered = requests.map((r) => r.protocol);
      return { protocol: requests[0].protocol, data: await sampleWallet(requests[0], ORIGIN, holder) };
    },
  });
  assert.deepEqual(offered, ['openid4vp-v1-unsigned']);
  assert.equal(result.real, true);
  assert.deepEqual(seen.verifier, seen.holder);
});

test('outside a browser with the API there is nothing to ask, and it says so', async () => {
  await assert.rejects(askOnline({ use: 'age', real: true, origin: ORIGIN }), /cannot ask a wallet/);
});
