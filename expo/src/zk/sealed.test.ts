import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';

import { lifetime } from '../proof/income';
import { decode45, encode45 } from './base45';
import { bases, generator, msm, Point, q, toBytes, utf8 } from './group';
import { askLogin } from './login';
import { squares } from './qr';
import { prove, PROOF_BYTES, verify } from './range';
import {
  acceptSeals,
  ANSWER,
  ASK,
  askIsCurrent,
  b64,
  canAnswer,
  check,
  header,
  newAsk,
  parseAsk,
  present,
  sealAmount,
  sealDay,
  unb64,
  type Ask,
  type Sealed,
  type Status,
  type Trust,
  FACTS,
  PROGRAMS,
  inWords,
  programFor,
  type Fact,
} from './sealed';

const now = 1800000000;
const day = sealDay(now);
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

// A stand-in for Login.gov with its own disposable key, signing the way the service does.
function login(issuer = 'http://127.0.0.1:4180', kid = 'test-key') {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const { kty, crv, x, y } = publicKey.export({ format: 'jwk' });
  const trust: Trust = { issuer, keys: { [kid]: { kty, crv, x, y } } };
  const token = (seal: string, year: number, status: Status, changes: object = {}) => {
    const claims = { iss: issuer, fact: 'agi', year, status, seal, iat: day, exp: day + lifetime, ...changes };
    const input = header(kid) + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url');
    return input + '.' + sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  };
  return { trust, token };
}

function card(amount: number, status: Status = 'single', service = login(), count = 3): Sealed {
  const openings = sealAmount(amount, count);
  const sealed = acceptSeals('agi', amount, 2025, status, openings, openings.map((o) => service.token(o.seal, 2025, status)), service.trust, now);
  assert.ok(sealed);
  return sealed;
}

const ask = (changes: Partial<Ask> = {}) => {
  const made = newAsk(undefined, now).ask;
  return ASK + encode45(utf8(JSON.stringify({ ...made, ...changes })));
};

test('generators come from their labels alone and are the ones the other implementations use', () => {
  const { H, U, Gs, Hs } = bases();
  assert.equal(hex(H.toBytes(true)), hex(generator('H').toBytes(true)));
  assert.equal(new Set([H, U, ...Gs, ...Hs].map((point) => hex(point.toBytes(true)))).size, 66);
  for (const point of [H, U, ...Gs, ...Hs]) assert.equal(point.toBytes(true)[0], 2);
  // The same four are pinned in scripts/sealed_verify.py and in the service's own tests.
  assert.equal(hex(H.toBytes(true)), '02616810cc97fa3092580e6b565f04d553da4cce08a39a60c37a7be9c0ee7bf95a');
  assert.equal(hex(U.toBytes(true)), '02804087e9d43dcb7572c97558ba6f0127f151f57c5ca0a705d81910319a97005a');
  assert.equal(hex(Gs[0].toBytes(true)), '02dfc62af7f35a08ae91a5a49192e75220c37f629b8cf888d36fecd8ae7c5f12e9');
  assert.equal(hex(Hs[31].toBytes(true)), '02030109ef683dc39809d93a86c9cad5854fe67526faae57a7a0fbd952bcaa80c4');
});

test('a range proof passes for every in-range number and no other', () => {
  const { G, H } = bases();
  const context = utf8('test');
  for (const value of [0n, 1n, 54999n, 2n ** 31n, 2n ** 32n - 1n]) {
    const proof = prove(value, 7n, context);
    assert.equal(proof.length, PROOF_BYTES);
    assert.equal(PROOF_BYTES, 622);
    assert.equal(verify(msm([G, H], [value, 7n]), proof, context), true);
    assert.equal(verify(msm([G, H], [value + 1n, 7n]), proof, context), false);
    assert.equal(verify(msm([G, H], [value, 8n]), proof, context), false);
    assert.equal(verify(msm([G, H], [value, 7n]), proof, utf8('other')), false);
  }
  assert.throws(() => prove(2n ** 32n, 7n, context));
  assert.throws(() => prove(-1n, 7n, context));
});

test('a proof with any byte changed, cut short, padded or out of range fails', () => {
  const { G, H } = bases();
  const context = utf8('test');
  const sealed = msm([G, H], [41n, 9n]);
  const proof = prove(41n, 9n, context);
  for (let at = 0; at < proof.length; at += 13) {
    const changed = proof.slice();
    changed[at] ^= 1;
    assert.equal(verify(sealed, changed, context), false, 'byte ' + at);
  }
  assert.equal(verify(sealed, proof.subarray(1), context), false);
  assert.equal(verify(sealed, new Uint8Array([...proof, 0]), context), false);
  const big = proof.slice();
  big.set(toBytes(q), PROOF_BYTES - 32);
  assert.equal(verify(sealed, big, context), false);
  assert.equal(verify(sealed, new Uint8Array(PROOF_BYTES), context), false);
  assert.equal(verify(Point.ZERO, proof, context), false);
});

test('a number outside the range cannot be passed off with a proof for the number it wraps round to', () => {
  // q − 1 is −1. A cheat would need a proof for −1; the best it can do is prove some in-range number, for another seal.
  const { G, H } = bases();
  const context = utf8('test');
  const negative = msm([G, H], [q - 1n, 9n]);
  assert.equal(verify(negative, prove(0n, 9n, context), context), false);
  assert.equal(verify(negative, prove(2n ** 32n - 1n, 9n, context), context), false);
});

test('under, not under and the limit itself, for a plain, a joint and a negative amount', () => {
  const service = login();
  for (const [amount, under] of [[45050, true], [46771, true], [46772, false], [72410, false], [-12000, true], [0, true]] as const) {
    for (const status of ['single', 'joint'] as const) {
      const sealed = card(amount, status, service);
      const question = ask();
      const answer = present(sealed, question);
      assert.deepEqual(check(answer, question, service.trust, now), {
        under, fact: 'agi', verifier: 'Marshall White Center', purpose: 'Marshall White Center scholarship', limit: 46772, year: 2025, status, iat: day, exp: day + lifetime,
      });
    }
  }
});

test('the answer holds no amount and nothing that opens the seal', () => {
  const sealed = card(45050);
  const answer = present(sealed, ask());
  const bytes = decode45(answer.slice(ANSWER.length));
  const r = unb64(sealed.seals[0].r, 32);
  assert.equal(Buffer.from(bytes).includes(Buffer.from(r)), false);
  const body = Buffer.from(bytes).toString('latin1');
  for (const hidden of ['45050', '45,050', 'amount']) assert.equal(body.includes(hidden), false);
  assert.ok(answer.length < 1400, 'fits a QR code: ' + answer.length);
  assert.ok(squares(answer).length <= 105, 'QR size ' + squares(answer).length);
  assert.match(answer, /^[0-9A-Z $%*+\-./:]+$/);
});

test('an answer is for one question: another nonce, limit, year or checker gets nothing from it', () => {
  const service = login();
  const sealed = card(45050, 'single', service);
  const question = ask();
  const answer = present(sealed, question);
  assert.equal(check(answer, ask(), service.trust, now), 'mismatch');
  const sameNonce = { nonce: (parseAsk(question) as Ask).nonce };
  assert.equal(check(answer, ask({ ...sameNonce, iat: now + 1 }), service.trust, now), 'invalid');
  assert.equal(check(answer, ask({ ...sameNonce, limit: 54000 }), service.trust, now), 'invalid');
  assert.equal(typeof check(answer, question, service.trust, now), 'object');
});

test('the wallet answers only the listed question, and only while it is fresh', () => {
  const sealed = card(45050);
  for (const changes of [{ limit: 46771 }, { limit: 60000 }, { year: 2024 }, { verifier: 'Other Pool' }, { purpose: 'Other waiver' }] as Partial<Ask>[]) {
    assert.equal(parseAsk(ask(changes)), 'unknown');
    assert.throws(() => present(sealed, ask(changes)));
  }
  for (const changes of [{ v: 2 }, { fact: 'wages' }, { nonce: 'short' }, { nonce: 'A'.repeat(22) + '=' }, { iat: 1.5 }, { extra: 1 }] as object[]) {
    assert.equal(parseAsk(ask(changes)), 'invalid');
  }
  const made = newAsk(undefined, now);
  assert.deepEqual(parseAsk(made.text), made.ask);
  assert.notEqual(newAsk(undefined, now).ask.nonce, made.ask.nonce);
  assert.equal(unb64(made.ask.nonce, 16).length, 16);
  const { iat, ...rest } = made.ask;
  const reordered = ASK + encode45(utf8(JSON.stringify({ iat, ...rest })));
  assert.equal(parseAsk(reordered), 'invalid');
  assert.equal(parseAsk(made.text.toLowerCase()), 'invalid');
  assert.equal(parseAsk(made.text + '0'), 'invalid');
  assert.equal(parseAsk('LGP1:' + made.text.slice(5)), 'invalid');
  assert.equal(askIsCurrent(made.ask, now), true);
  assert.equal(askIsCurrent(made.ask, now + 299), true);
  assert.equal(askIsCurrent(made.ask, now + 300), false);
  assert.equal(askIsCurrent(made.ask, now - 61), false);
  assert.ok(squares(made.text).length <= 61);
});

test('a flipped answer, a changed claim, another signer and an expired seal are all refused', () => {
  const service = login();
  const sealed = card(72410, 'joint', service);
  const question = ask();
  const answer = present(sealed, question);
  const bytes = decode45(answer.slice(ANSWER.length));
  const edit = (change: (copy: Uint8Array) => void) => {
    const copy = bytes.slice();
    change(copy);
    return ANSWER + encode45(copy);
  };
  assert.equal(check(edit((b) => { b[1] = 1; }), question, service.trust, now), 'invalid');
  assert.equal(check(edit((b) => { b[0] = 2; }), question, service.trust, now), 'invalid');
  assert.equal(check(edit((b) => { b[1] = 2; }), question, service.trust, now), 'invalid');
  const text = Buffer.from(bytes).toString('latin1');
  const status = text.indexOf('"joint"');
  const year = text.indexOf('"year":2025');
  assert.ok(status > 0 && year > 0);
  assert.equal(check(edit((b) => { b[status + 1] = 0x4a; }), question, service.trust, now), 'invalid');
  assert.equal(check(edit((b) => { b[year + 10] = 0x34; }), question, service.trust, now), 'untrusted');
  assert.equal(check(edit((b) => { b[b.length - 650] ^= 1; }), question, service.trust, now), 'untrusted');
  assert.equal(check(answer, question, login().trust, now), 'untrusted');
  assert.equal(check(answer, question, login('http://127.0.0.1:4180', 'other-key').trust, now), 'untrusted');
  assert.equal(check(answer, question, { ...service.trust, issuer: 'https://other.example' }, now), 'untrusted');
  assert.equal(typeof check(answer, question, service.trust, day + lifetime - 1), 'object');
  assert.equal(check(answer, question, service.trust, day + lifetime), 'expired');
  assert.equal(check(answer, question, service.trust, day - 1), 'invalid');
  assert.equal(check(answer + '00', question, service.trust, now), 'invalid');
  assert.equal(check('', question, service.trust, now), 'invalid');
  assert.equal(check(answer, 'LGR1:', service.trust, now), 'invalid');
});

test('a seal signed for another amount cannot back an answer', () => {
  const service = login();
  const rich = card(72410, 'single', service);
  const poor = card(45050, 'single', service);
  // The holder of 72,410 swaps in a token signed for someone else's seal: it has no opening for it.
  const forged: Sealed = { ...rich, seals: [{ r: rich.seals[0].r, token: poor.seals[0].token }] };
  const question = ask();
  assert.equal(check(present({ ...forged, amount: 45050 }, question), question, service.trust, now), 'invalid');
  assert.deepEqual((check(present(rich, question), question, service.trust, now) as { under: boolean }).under, false);
});

test('the IRS app takes only what it asked Login.gov to sign', () => {
  const service = login();
  const openings = sealAmount(45050, 4);
  const tokens = openings.map((o) => service.token(o.seal, 2025, 'single'));
  const good = acceptSeals('agi', 45050, 2025, 'single', openings, tokens, service.trust, now);
  assert.equal(good?.seals.length, 4);
  assert.equal(good?.made, 4);
  assert.equal(new Set(openings.map((o) => o.seal)).size, 4);
  const other = sealAmount(45050, 1)[0];
  for (const bad of [
    acceptSeals('agi', 45051, 2025, 'single', openings, tokens, service.trust, now),
    acceptSeals('agi', 45050, 2024, 'single', openings, tokens, service.trust, now),
    acceptSeals('agi', 45050, 2025, 'joint', openings, tokens, service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, tokens, login().trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, tokens.slice(1), service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, [tokens[1], tokens[0], ...tokens.slice(2)], service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, [service.token(other.seal, 2025, 'single'), ...tokens.slice(1)], service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, [tokens[0] + 'A', ...tokens.slice(1)], service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, tokens, service.trust, day + lifetime),
    acceptSeals('agi', 45050, 2025, 'single', [], [], service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, openings.map((o) => service.token(o.seal, 2025, 'single', { exp: day + lifetime + 1 })), service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, openings.map((o) => service.token(o.seal, 2025, 'single', { iat: day + 1, exp: day + 1 + lifetime })), service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, openings.map((o) => service.token(o.seal, 2025, 'single', { name: 'Example' })), service.trust, now),
    acceptSeals('agi', 45050, 2025, 'single', openings, openings.map((o) => service.token(o.seal, 2025, 'single', { fact: 'wages' })), service.trust, now),
  ]) assert.equal(bad, undefined);
});

test('amounts too far from the limit to prove are refused, not wrapped', () => {
  const far = card(46772 + 2 ** 32);
  const question = ask();
  assert.equal(canAnswer(far, parseAsk(question) as Ask, now), false);
  assert.throws(() => present(far, question));
  assert.equal(canAnswer(card(46772 + 2 ** 32 - 1), parseAsk(question) as Ask, now), true);
  assert.equal(canAnswer(card(46771 - (2 ** 32 - 1)), parseAsk(question) as Ask, now), true);
  assert.equal(canAnswer(card(46771 - 2 ** 32), parseAsk(question) as Ask, now), false);
  assert.throws(() => sealAmount(1.5));
});

test('the acted Login.gov signs with a key that exists for the visit only, and only its own answers check out', async () => {
  const openings = sealAmount(45050, 2);
  const first = await askLogin({ fact: 'agi', year: 2025, status: 'single', seals: openings.map((o) => o.seal) });
  const second = await askLogin({ fact: 'agi', year: 2025, status: 'single', seals: openings.map((o) => o.seal) });
  assert.notDeepEqual(first.trust.keys, second.trust.keys);
  const sealed = acceptSeals('agi', 45050, 2025, 'single', openings, first.tokens, first.trust);
  assert.ok(sealed);
  assert.equal(acceptSeals('agi', 45050, 2025, 'single', openings, first.tokens, second.trust), undefined);
  const made = newAsk();
  const result = check(present(sealed, made.text), made.text, first.trust);
  assert.equal(typeof result === 'object' && result.under, true);
  assert.equal(sealed.iat % 86400, 0);
});

test('base45 writes what RFC 9285 writes and reads nothing else', () => {
  assert.equal(encode45(utf8('AB')), 'BB8');
  assert.equal(encode45(utf8('Hello!!')), '%69 VD92EX0');
  assert.equal(encode45(utf8('base-45')), 'UJCLQE7W581');
  assert.equal(new TextDecoder().decode(decode45('QED8WEX0')), 'ietf!');
  for (const length of [0, 1, 2, 3, 64, 65]) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    assert.deepEqual(decode45(encode45(bytes)), bytes);
  }
  for (const bad of ['A', 'abc', 'GGW', ':::', 'AAAA', '::']) assert.throws(() => decode45(bad), bad);
});

test('the seal hides the amount: the same amount sealed twice looks unrelated, and b64 is strict', () => {
  const [a, b] = sealAmount(45050, 2);
  assert.notEqual(a.seal, b.seal);
  assert.equal(unb64(a.seal, 33).length, 33);
  assert.throws(() => unb64(a.seal + '=', 33));
  assert.throws(() => unb64(a.seal.slice(1), 33));
  assert.throws(() => unb64('!', 1));
  assert.equal(b64(unb64(a.r, 32)), a.r);
});

// Every listed question, from the fact it is about: a holding on the yes side and one on the no side.
const HOLDINGS: Record<Fact, [yes: number, no: number]> = {
  agi: [45050, 61200],
  ssa_earnings: [38400, 72000],
  va_rating: [40, 0],
  medicare_b: [1, 0],
  medicaid_ut: [1, 0],
};

function holding(fact: Fact, amount: number, service = login()): Sealed {
  const program = PROGRAMS.find((p) => p.fact === fact)!;
  const status = FACTS[fact][0];
  const openings = sealAmount(amount, 2);
  const sealed = acceptSeals(fact, amount, program.year, status, openings, openings.map((o) => service.token(o.seal, program.year, status, { fact })), service.trust, now);
  assert.ok(sealed);
  return sealed;
}

test('each agency’s question is answered yes and no in its own words, and the proof says which', () => {
  assert.deepEqual(PROGRAMS.map((p) => p.fact).sort(), Object.keys(FACTS).sort());
  for (const program of PROGRAMS) {
    const service = login();
    const [yes, no] = HOLDINGS[program.fact];
    for (const [amount, word] of [[yes, 'Yes'], [no, 'No']] as const) {
      const sealed = holding(program.fact, amount, service);
      const question = newAsk(program, now).text;
      const told = check(present(sealed, question), question, service.trust, now);
      assert.ok(typeof told === 'object', `${program.fact} ${amount}: ${String(told)}`);
      assert.equal(told.fact, program.fact);
      assert.equal(told.under, amount < program.limit);
      assert.ok(inWords(program, told.under).startsWith(word), `${program.fact} ${amount}`);
      assert.equal(programFor(told), program);
    }
  }
});

test('a seal for one fact answers no question about another, however the answer is put together', () => {
  const service = login();
  const rating = holding('va_rating', 40, service);
  const partB = holding('medicare_b', 1, service);
  const medicaid = PROGRAMS.find((p) => p.fact === 'medicaid_ut')!;
  const question = newAsk(medicaid, now);
  // The wallet will not answer from the wrong holding.
  assert.equal(canAnswer(rating, question.ask), false);
  assert.equal(canAnswer(partB, question.ask), false);
  assert.throws(() => present(partB, question.text));
  // A wallet changed to say its Part B seal is a Medicaid one makes a proof, and the signed fact gives it away.
  const forged = present({ ...partB, fact: 'medicaid_ut' }, question.text);
  assert.equal(check(forged, question.text, service.trust, now), 'mismatch');
  // Nor does Login.gov's signature carry over: the same seal signed as another fact is another token.
  const opening = sealAmount(1, 1);
  assert.equal(acceptSeals('medicaid_ut', 1, 2026, 'current', opening, [service.token(opening[0].seal, 2026, 'current', { fact: 'medicare_b' })], service.trust, now), undefined);
  assert.equal(acceptSeals('va_rating', 40, 2026, 'single', opening, [service.token(opening[0].seal, 2026, 'single', { fact: 'va_rating' })], service.trust, now), undefined);
});

test('a limit that is not the listed one is no question at all, for every agency', () => {
  for (const program of PROGRAMS) {
    const made = newAsk(program, now).ask;
    for (const changes of [{ limit: program.limit + 1 }, { limit: program.limit - 1 }, { year: program.year - 1 }, { purpose: 'Something else' }, { fact: 'wages' }]) {
      const text = ASK + encode45(utf8(JSON.stringify({ ...made, ...changes })));
      assert.equal(typeof parseAsk(text), 'string', `${program.fact} ${JSON.stringify(changes)}`);
    }
  }
});
