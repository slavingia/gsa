import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeQR } from 'qr/decode.js';

import { utf8 } from '../online/b64';
import { answer, ask, seal } from './proof';
import { codeText, modules, readCode, renderCode, type Side } from './qr';
import { ages, grant, incomes } from './questions';
import { readRequest, requestBytes } from './request';
import { sampleRecords } from './samples';

test('Base45 matches the RFC 9285 examples and rejects malformed codes and the wrong direction', () => {
  for (const [input, expected] of [['AB', 'BB8'], ['Hello!!', '%69 VD92EX0'], ['base-45', 'UJCLQE7W581'], ['ietf!', 'QED8WEX0']]) {
    const text = 'L1Q:' + expected + '.';
    assert.equal(codeText('request', utf8(input)), text);
    assert.deepEqual(readCode('request', text), utf8(input));
    assert.equal(readCode('reply', text), null);
  }
  for (const text of ['', 'L1Q:.', 'L1Q:A.', 'L1Q:::.', 'L1Q::::.', 'L1Q:abc.', 'L1Q:BB8']) assert.equal(readCode('request', text), null);
});

function scan(side: Side, bytes: Uint8Array, size: number) {
  const matrix = modules(side, bytes);
  assert(matrix.length <= 129);
  const pixels = renderCode(matrix, size);
  const read = readCode(side, decodeQR(pixels));
  assert.deepEqual(read, bytes);
  return read;
}

test('two rendered QR scans suffice offline for Yes, No, a skip and decline with one symbol per phone', () => {
  for (const outcome of ['yes', 'no', 'skip', 'decline']) {
    const asker = ask('casey', [{ kind: 'veteran' }, ages[2], incomes[1]], grant);
    const request = requestBytes(asker.request);
    assert.equal(request.length, 194);
    const read = readRequest(scan('request', request, 520));
    assert(read);
    const records = sampleRecords('jordan', outcome === 'no');
    const payload = outcome === 'decline' ? 'declined' : answer(read, records, [true, true, outcome !== 'skip']);
    const sealed = seal(read, payload);
    assert.equal(sealed.length, outcome === 'decline' ? 49 : outcome === 'skip' ? 818 : 1010);
    const proof = scan('reply', sealed, 645);
    const result = asker.open(proof);
    if (outcome === 'decline') assert.equal(result, 'declined');
    else {
      assert(Array.isArray(result));
      assert.deepEqual(result.map((a) => a.result), [true, true, outcome === 'skip' ? null : outcome === 'yes']);
    }
    assert.equal(asker.open(proof), null);
  }
});

test('all seven question combinations scan as a single code with only the chosen proofs', () => {
  const questions = [{ kind: 'veteran' } as const, ages[0], incomes[0]];
  const bytes = [0, 242, 658, 818, 786, 946, 882, 1010];
  const records = sampleRecords('casey', false);
  for (let mask = 1; mask <= 7; mask++) {
    const selected = questions.filter((_, i) => mask & (1 << i));
    const asker = ask('jordan', selected);
    const request = readRequest(scan('request', requestBytes(asker.request), 580));
    assert(request);
    const proof = answer(request, records, selected.map(() => true));
    const reply = seal(request, proof);
    assert.equal(reply.length, bytes[mask]);
    const result = asker.open(scan('reply', reply, 580));
    assert(Array.isArray(result));
    assert.deepEqual(result.map((a) => a.result), selected.map((q) => q.kind === 'age'));
    assert.deepEqual(result.map((a) => a.issuer), selected.map((q) => records.attributes[q.kind].issuer));
  }
});
