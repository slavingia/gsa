import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ANSWERS_KEY, WORDS_KEY } from '../../utah/desk-keys';
import { b64u, makeSigningKey, unb64u } from '../notify/envelope';
import { asked, lastWeek, makeMe, openSaid, openWord, sealSaid, sealWord, whole, type Said } from './form';

const claim = (back: Awaited<ReturnType<typeof makeMe>>['open']['jwk']): Said => ({ kind: 'claim', name: 'Jordan Rivera', week: 'w', answers: { worked: 'Yes', pay: '$420' }, back });

test('only the state opens a claim, and nothing that travels can be read', async () => {
  const me = await makeMe();
  const said = claim(me.open.jwk);
  const parcel = await sealSaid(said, me);
  assert.deepEqual(await openSaid(parcel, unb64u(ANSWERS_KEY)), said);
  assert.doesNotMatch(JSON.stringify(parcel), /Jordan|420|claim/);
  await assert.rejects(openSaid(parcel, me.open.privateKey), 'not even the phone that sent it');
});

test('a parcel that was changed or signed by another phone does not open', async () => {
  const [me, other] = [await makeMe(), await makeMe()];
  const parcel = await sealSaid(claim(me.open.jwk), me);
  for (const change of [{ id: 'another' }, { recipient: other.recipient }, { device: other.device }, { signer: other.sign.jwk }]) await assert.rejects(openSaid({ ...parcel, ...change }, unb64u(ANSWERS_KEY)));
});

test('what the state writes opens on that phone alone, and only if the state signed it', async () => {
  const [me, other] = [await makeMe(), await makeMe()];
  const parcel = await sealSaid(claim(me.open.jwk), me);
  const word = { kind: 'decision', about: parcel.id, allowed: true, why: null } as const;
  const envelope = await sealWord(word, parcel, me.open.jwk, unb64u(WORDS_KEY));
  assert.deepEqual(await openWord(envelope, me), word);
  assert.doesNotMatch(JSON.stringify(envelope), /decision|allowed/);
  await assert.rejects(openWord(envelope, other));
  const forged = await sealWord(word, parcel, me.open.jwk, unb64u((await makeSigningKey()).privateJwk.d!));
  await assert.rejects(openWord(forged, me));
});

test('pay is asked only of someone who worked, and every question needs an answer it offers', () => {
  const none = { worked: 'No', able: 'Yes', refused: 'No', search: 'Four or more' };
  assert.equal(whole(none), true);
  assert.equal(whole({ ...none, worked: 'Yes' }), false);
  assert.equal(whole({ ...none, able: 'Perhaps' }), false);
  assert.ok(!asked(none).some((q) => q.id === 'pay'));
});

test('the week is the last one that has ended, Sunday to Saturday', () => {
  assert.equal(lastWeek(new Date(2026, 11, 29)), 'December 20 to December 26');
  assert.equal(lastWeek(new Date(2026, 11, 27)), 'December 20 to December 26');
  assert.equal(lastWeek(new Date(2026, 11, 26)), 'December 13 to December 19');
  assert.equal(lastWeek(new Date(2027, 0, 3)), 'December 27 to January 2');
});

test('the state’s private keys are not in America: not in its code, and not in its built files', () => {
  const root = new URL('../../', import.meta.url);
  const files = (folder: URL, ends: RegExp) => readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => ends.test(f) && !f.includes('node_modules') && !f.endsWith('.test.ts')).map((f) => new URL(f, folder));
  for (const file of [...files(new URL('src/', root), /\.tsx?$/), ...files(new URL('america/', root), /\.tsx?$/), ...files(new URL('../prototype/america/', root), /\.js$/)]) {
    const text = readFileSync(file, 'utf8');
    assert.ok(!text.includes(ANSWERS_KEY) && !text.includes(WORDS_KEY) && !/'[^'\n]*desk-keys'/.test(text), file.pathname);
  }
  assert.equal(b64u(unb64u(ANSWERS_KEY)), ANSWERS_KEY);
});
