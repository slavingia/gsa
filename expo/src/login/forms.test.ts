import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';

import { createForms, PUBLISHED } from '../../../idp-mock/forms.mjs';
import { createIdp } from '../../../idp-mock/core.mjs';
import { createApp } from '../../../idp-mock/server.mjs';
import { nodeTransport } from '../../scripts/login-http';
import { fromSchema } from '../hosted/schema';
import { addItem, dropItem, every, left, record, understood, WITH_IDENTITY, type Answers } from '../hosted/types';
import { open, seal, unb64u } from '../notify/envelope';
import { formsClient, type FormsClient, type Published } from './forms/client';
import { away, comeBackTo, formIn, heldForm, holdForm, onHeld, wayBack } from './forms/held';
import { mine, type Store } from './forms/mine';
import { factRow, knownFrom, readPublished, settle, textOf, unfinished, wrongWith } from './forms/read';
import { proves, rs256 } from './forms/receipt';
import { fitsIn, keysFor, newId, openLetter, pack, packReply, thumbprint, wordIn, type Kept } from './forms/seal';
import { deliver, readThread, reply } from './forms/send';
import { F } from './forms/words';
import type { Request } from './wire';

const [VOLUNTEER, FEEDBACK] = PUBLISHED;
const servers: HttpServer[] = [];
after(() => servers.forEach((server) => (server.closeAllConnections(), server.close())));

const coded = (code: string) => (error: Error & { code?: string }) => error.code === code;
const memory = (): Store & { all: Map<string, string> } => {
  const all = new Map<string, string>();
  return { all, get: async (name) => all.get(name) ?? null, set: async (name, value) => void all.set(name, value), drop: async (name) => void all.delete(name) };
};

/** The mock server with an agency these tests play themselves, and someone signed in to it. */
async function rig(options: object = {}) {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const idp = createIdp({ issuer: base });
  const forms = createForms({ idp, issuer: base, desk: false, ...options });
  server.on('request', createApp({ idp, forms, fixtures: true }));
  const asked: Request[] = [];
  const person = async (as: 'jordan' | 'casey' | null) => {
    const carry = nodeTransport();
    if (as) await carry({ url: `${base}/mock/session?as=${as}`, method: 'GET' });
    return formsClient(base, (request) => (asked.push(request), carry(request)));
  };
  return { base, agency: forms.agency, person, asked };
}

/** Fills in the volunteer form the way the screen does, from what Login.gov gave and what the person typed. */
function answered(published: Published, prefill: Record<string, unknown>, typed: Answers) {
  const read = readPublished(published.definition);
  assert.ok('form' in read);
  const known = knownFrom(prefill, published.prefill);
  const answers = settle(read.form.fields, { name: known.FullName!, born: known.BirthDate!, mail: known.MailingAddress!, ...typed });
  assert.deepEqual(left(read.form, answers), []);
  return record(read.form, answers, '2027-01-01');
}
const TYPED = { work: 'Look after trails', hours: 4, start: '2027-02-01', before: false };

async function start(client: FormsClient, id = VOLUNTEER.id) {
  const published = await client.form(id);
  const started = await client.start(published, published.prefill);
  return { published, started, kept: await keysFor(started) };
}

test('a link gives the form’s ID, and nothing else does', () => {
  const id = VOLUNTEER.id;
  assert.equal(formIn(`https://idp.example/forms/${id}`), id);
  assert.equal(formIn(` https://idp.example/forms/${id.toUpperCase()}/?from=email#top `), id);
  for (const text of ['', id, `idp.example/forms/${id}`, `https://idp.example/forms/${id}/submissions`, `https://idp.example/forms/../${id}`, `https://idp.example/x/forms/${id}`, `login:///forms/${id}`, 'https://idp.example/forms/1']) assert.equal(formIn(text), null, text);
});

test('someone sent off to sign in comes back once, and not long after they gave up', () => {
  assert.equal(wayBack(), null);
  comeBackTo('/form', 0);
  assert.ok(away(1));
  assert.equal(wayBack(1000), '/form');
  assert.equal(wayBack(1000), null, 'once');
  comeBackTo('/forms', 0);
  assert.equal(away(31 * 60_000), false);
  assert.equal(wayBack(31 * 60_000), null, 'half an hour later they are doing something else');
  let heard = 0;
  const stop = onHeld(() => (heard += 1));
  holdForm('a');
  stop();
  holdForm(null);
  assert.deepEqual([heard, heldForm()], [1, null]);
});

test('one form from its link to the agency, and back', async () => {
  const { base, agency, person } = await rig();
  const jordan = await person('jordan');
  const { published, started, kept } = await start(jordan);
  assert.deepEqual([published.agency, published.days, published.version], ['Bureau of Lakes and Ferries', 30, 1]);

  const facts = answered(published, started.prefill, TYPED);
  assert.deepEqual([facts.name, facts.born, facts.mail], ['Jordan Rivera', '1988-04-12', '68 Elkstone Dr, Ogden, UT 84403']);
  const store = mine(memory(), memory());
  await store.keep(kept);
  const parcel = await pack({ started, kept, record: facts, words: 'These answers are true.' });
  assert.ok(fitsIn(parcel, published.most));
  assert.ok(!fitsIn(parcel, 200));
  const sent = await deliver(jordan, store, published, started, parcel);
  assert.ok('sent' in sent && sent.proven, 'the receipt is Login.gov’s and names what this phone sent');
  assert.deepEqual([sent.sent.status, sent.sent.agency, sent.sent.form.name], ['submitted', 'Bureau of Lakes and Ferries', 'Volunteer application']);

  // The agency opens it with its own key, and finds the record, the words and where to write.
  const got = (await agency.read(started.id)) as Record<string, any>;
  assert.deepEqual(got.record, facts);
  assert.equal(got.types, published.digest);
  assert.equal(got.signed.words, 'These answers are true.');
  assert.deepEqual(got.back, kept.open.jwk);

  agency.acknowledge(started.id);
  const question = await agency.write(started.id, { kind: 'question', ask: 'Which day?', replies: ['Saturday', 'Sunday'] });
  const [listed] = await jordan.sent();
  assert.deepEqual([listed.id, listed.status, listed.waiting], [started.id, 'acknowledged', 1]);

  const mineAgain = (await store.find(started.id))!;
  const first = await readThread(jordan, store, mineAgain);
  assert.deepEqual(first.said.map((s) => [s.mine, s.word]), [[false, { kind: 'question', ask: 'Which day?', replies: ['Saturday', 'Sunday'] }]]);
  assert.equal((await jordan.sent())[0].waiting, 0, 'the server let go of its copy');
  await reply(jordan, store, mineAgain, first.keys, question, 'Sunday');
  const second = await readThread(jordan, store, mineAgain);
  assert.deepEqual(second.said.map((s) => [s.mine, s.word?.kind]), [[false, 'question'], [true, 'reply']], 'both sides are still here to read');
  assert.deepEqual(await agency.readReply(started.id, second.said[1].id), { kind: 'reply', about: question, text: 'Sunday' });

  // Another phone signed in to the same account sees that it was sent, and has nothing to open it with.
  const elsewhere = await person('jordan');
  assert.equal((await elsewhere.sent()).length, 1);
  assert.equal(await mine(memory(), memory()).find(started.id), null);
  assert.deepEqual(await (await person('casey')).sent(), [], 'and someone else sees nothing');
  assert.equal(new URL(base).origin, jordan.origin);
});

test('nothing readable goes up, and each form has keys of its own', async () => {
  const { person, asked } = await rig();
  const jordan = await person('jordan');
  const one = await start(jordan);
  const two = await start(jordan);
  assert.notEqual(thumbprint(one.kept.sign.jwk), thumbprint(two.kept.sign.jwk));
  assert.notEqual(one.kept.open.jwk.x, one.kept.sign.jwk.x, 'one key opens and another signs');
  const record = answered(one.published, one.started.prefill, TYPED);
  await jordan.send(one.started.id, one.kept.sign.jwk, (await pack({ ...one, record, words: 'True.' })).envelopes);
  const up = asked.filter((request) => request.method !== 'GET').map((request) => JSON.stringify(request.json)).join('\n');
  assert.ok(up.includes(one.kept.sign.jwk.x));
  for (const secret of ['Jordan', 'Rivera', '1988', 'Elkstone', 'trails', 'True.', one.kept.open.jwk.x]) assert.ok(!up.includes(secret), secret);
});

test('a receipt that isn’t Login.gov’s word for exactly this is not taken for it', async () => {
  const { person } = await rig();
  const jordan = await person('jordan');
  const { published, started, kept } = await start(jordan, FEEDBACK.id);
  const parcel = await pack({ started, kept, record: { again: true }, words: F.review.plain });
  const sent = await jordan.send(started.id, parcel.device, parcel.envelopes);
  const keys = await jordan.jwks();
  const about = { origin: jordan.origin, started, device: thumbprint(parcel.device), envelopes: parcel.envelopes, keys };
  assert.ok(proves(sent, about));
  const [kid] = Object.keys(parcel.envelopes);
  const cases: [string, Parameters<typeof proves>][] = [
    ['another envelope', [sent, { ...about, envelopes: { ...parcel.envelopes, [kid]: { ...parcel.envelopes[kid], ct: 'AAAA' } } }]],
    ['one envelope fewer', [sent, { ...about, envelopes: { [kid]: parcel.envelopes[kid] } }]],
    ['another phone', [sent, { ...about, device: 'x' }]],
    ['another agency', [sent, { ...about, started: { ...started, issuer: 'urn:other' } }]],
    ['another person', [sent, { ...about, started: { ...started, subject: 'x' } }]],
    ['another form', [sent, { ...about, started: { ...started, form: { ...started.form, digest: 'x' } } }]],
    ['another server', [sent, { ...about, origin: 'https://elsewhere.example' }]],
    ['no keys', [sent, { ...about, keys: [] }]],
    ['a changed claim', [{ ...sent, statement: sent.statement.replace(/\.([^.]+)\./, (_, claims) => `.${Buffer.from(Buffer.from(claims, 'base64url').toString().replace('"sub"', '"who"')).toString('base64url')}.`) }, about]],
    ['no signature', [{ ...sent, statement: sent.statement.replace(/[^.]+$/, '') }, about]],
    ['nothing at all', [{ ...sent, statement: '' }, about]],
  ];
  for (const [name, args] of cases) assert.equal(proves(...args), false, name);
  // Not reaching the keys leaves it sent, and says that the receipt couldn't be checked.
  const quiet = await deliver({ ...jordan, jwks: async () => { throw new Error('offline'); } }, mine(memory(), memory()), published, started, parcel);
  assert.deepEqual('sent' in quiet && [quiet.sent.id, quiet.proven], [started.id, false], 'and the same parcel again gets the same receipt');
});

test('RS256 agrees with OpenSSL, and takes nothing else', () => {
  for (const modulusLength of [2048, 3072]) {
    const pair = generateKeyPairSync('rsa', { modulusLength });
    const { n, e } = pair.publicKey.export({ format: 'jwk' }) as { n: string; e: string };
    const key = { kid: 'k', n, e };
    const good = new Uint8Array(sign('sha256', Buffer.from('the words'), pair.privateKey));
    assert.ok(rs256('the words', good, key));
    assert.ok(!rs256('other words', good, key));
    assert.ok(!rs256('the words', good.map((b, i) => (i === 9 ? b ^ 1 : b)), key));
    assert.ok(!rs256('the words', good.slice(1), key));
    assert.ok(!rs256('the words', new Uint8Array(good.length).fill(255), key), 'a number larger than the key');
    assert.ok(!rs256('the words', new Uint8Array(sign('sha512', Buffer.from('the words'), pair.privateKey)), key));
  }
  const small = generateKeyPairSync('rsa', { modulusLength: 1024 });
  const { n, e } = small.publicKey.export({ format: 'jwk' }) as { n: string; e: string };
  assert.ok(!rs256('x', new Uint8Array(sign('sha256', Buffer.from('x'), small.privateKey)), { kid: 'k', n, e }), 'a key that is too short');
});

test('a message opens only from a key the agency had at the start, for this form and this phone', async () => {
  const { agency, person } = await rig();
  const jordan = await person('jordan');
  const { started, kept } = await start(jordan, FEEDBACK.id);
  const parcel = await pack({ started, kept, record: { again: true }, words: 'x' });
  await jordan.send(started.id, parcel.device, parcel.envelopes);
  await agency.write(started.id, { kind: 'note', text: 'Thank you.' });
  await agency.write(started.id, { kind: 'note', text: 'From someone else.' }, { as: await agency.newKey('current') });
  const store = mine(memory(), memory());
  const { said } = await readThread(jordan, store, kept);
  assert.deepEqual(said.map((s) => s.word), [{ kind: 'note', text: 'Thank you.' }, null], 'the one signed by another key doesn’t open, and is shown as that');

  const [real] = await store.thread(started.id);
  const other = await keysFor(started);
  await assert.rejects(openLetter(other, real), 'another phone');
  await assert.rejects(openLetter(kept, { ...real, id: newId() }), 'another message');
  await assert.rejects(openLetter(kept, { ...real, signedBy: 'toString' }), coded('unknown_key'));
  // Someone who somehow knew where to write still has to sign as the agency.
  const forged = await seal({ body: { kind: 'note', text: 'Pay here.' }, context: { agency: kept.issuer, recipient: kept.subject, category: 'status', template: `form/${kept.id}/${real.id}`, device: thumbprint(kept.sign.jwk) }, deviceJwk: kept.open.jwk, signingKey: other.sign.privateKey });
  await assert.rejects(openLetter(kept, { ...real, envelope: forged }));
});

test('this phone opens what the identity provider’s own Ruby code seals', async () => {
  // Made by `SealedEnvelope` in GSA-TTS/identity-idp#14312 with throwaway keys.
  const context = { agency: 'urn:gov:example:forms', recipient: 'p', category: 'status', template: 'form/1', device: 'phone-1' };
  const agencyJwk = { kty: 'EC', crv: 'P-256', x: '6o3cq47cWsdxrsFjiw3mA8aYcVsZgpb_TCJBAMHtVL4', y: 'BXdAqtFILFgnFRHE2yTKcED3Lr0pGgyGsdhfSb2j8Pc' };
  const envelope = { v: 1 as const, epk: 'BKQvycrj-HwJzw6JWX7X3h_SukALph99SV9snlhVNoUMe86wyh3mUNWlJxBYsQowVGZoADzede7iMMmZh9hSBsc', salt: 'i9RtN2qWKD531B8J2bFaww', iv: 'I25Cacq7-SIkNjgJ', ct: 'hBQZEizLUIuDUopNe4Q9jLJlO_uGLi0BoxA5cQ', sig: 'hUW87BO5g76iy50awtFbY1x6evafLeq6IDf8xssBgN6fJyczyUyD0aTGU3Htb-xInmnLmJ1icGmfJxuHXXci1g' };
  const privateKey = unb64u('SUVAk6LSpLnvsYB5tNclMnVUWGoiVeEbq-0CgG_l1dU');
  assert.deepEqual(await open({ envelope, context, privateKey, agencyJwk }), { say: 'hi' });
  await assert.rejects(open({ envelope, context: { ...context, template: 'form/2' }, privateKey, agencyJwk }));
});

test('what an agency can say is a note, a question or a decision, and anything else is not guessed at', () => {
  assert.deepEqual(wordIn({ kind: 'decision', allowed: false, why: 'It was late.' }), { kind: 'decision', allowed: false, why: 'It was late.' });
  assert.deepEqual(wordIn({ kind: 'question', ask: 'Why?', replies: ['A', 7, ''] }), { kind: 'question', ask: 'Why?', replies: ['A'] });
  for (const body of [null, 'text', [], {}, { kind: 'decision', allowed: 'yes' }, { kind: 'note', text: '' }, { kind: 'question' }, { kind: 'payment', text: 'x' }]) assert.deepEqual(wordIn(body), { kind: 'unknown' }, JSON.stringify(body));
});

test('a change at the agency starts it again with the same answers, and a changed form or person does not', async () => {
  const { agency, person } = await rig();
  const jordan = await person('jordan');
  const { published, started, kept } = await start(jordan);
  const secrets = memory();
  const store = mine(secrets, memory());
  await store.keep(kept);
  const record = answered(published, started.prefill, TYPED);
  const parcel = await pack({ started, kept, record, words: 'x' });
  agency.rotate();
  const again = await deliver(jordan, store, published, started, parcel);
  assert.ok('started' in again && again.same, 'the person looked these details over already');
  assert.notEqual(again.started.id, started.id);
  assert.equal(await store.find(started.id), null, 'the keys for the one that never went are gone');
  const fresh = await keysFor(again.started);
  const out = await deliver(jordan, store, published, again.started, await pack({ started: again.started, kept: fresh, record, words: 'x' }));
  assert.ok('sent' in out && out.proven);

  // Sent, and no answer came. The person then changes something: the first one counts, and they are told so.
  const edited = await pack({ started: again.started, kept: fresh, record: { ...record, hours: 9 }, words: 'x' });
  await assert.rejects(deliver(jordan, store, published, again.started, edited), coded('already_sent'));
  assert.ok(F.ended.already_sent);
  await assert.rejects(jordan.start({ ...published, version: 7 }, published.prefill), coded('version_changed'));
  await assert.rejects(jordan.start(published, ['given_name']), coded('consent_needed'));
  agency.retire(published.id);
  await assert.rejects(jordan.form(published.id), coded('retired'));
  assert.ok(F.ended.retired);
});

test('a refusal says what to do, and a link in it is followed only on this server', async () => {
  const { base, person } = await rig();
  const signedOut = await person(null);
  const published = await signedOut.form(FEEDBACK.id);
  await assert.rejects(signedOut.start(published, []), coded('unauthorized'), 'and not that a token is wrong');
  await assert.rejects(signedOut.sent(), coded('unauthorized'));
  const casey = await person('casey');
  const problem = await casey.start(await casey.form(VOLUNTEER.id), VOLUNTEER.prefill).catch((error) => error);
  assert.deepEqual([problem.code, problem.link], ['identity_verification_needed', `${base}/verify`]);
  await assert.rejects(casey.form('../account'), coded('not_found'));
  await assert.rejects(casey.form(newId()), coded('not_found'));

  const { person: refused } = await rig({ refuse: 'password_needed' });
  const jordan = await refused('jordan');
  const locked = await jordan.start(await jordan.form(FEEDBACK.id), []).catch((error) => error);
  assert.match(locked.link, /\/login\/password$/);
  // The server's word is only as good as its own address.
  const answer = (body: object, url = 'https://idp.example/api/forms') => formsClient('https://idp.example', async () => ({ url, status: 403, body: JSON.stringify(body), csrf: 't' }));
  const away = await answer({ error: 'password_needed', url: 'https://idp.example.evil.test/login' }).form(newId()).catch((error) => error);
  assert.deepEqual([away.code, away.link], ['password_needed', undefined]);
  await assert.rejects(answer({}, 'https://evil.test/api/forms').form(newId()), coded('left_origin'));
});

test('a form is shown only when its text is the one its name says, and the token is asked for again once', async () => {
  const definition = JSON.stringify(FEEDBACK.definition);
  const body = { id: FEEDBACK.id, version: 1, digest: 'not it', definition, agency: 'Bureau of Lakes and Ferries', prefill: [], retention_days: 1, max_bytes: 9 };
  const wrong = formsClient('https://idp.example', async ({ url }) => ({ url, status: 200, body: JSON.stringify(body) }));
  await assert.rejects(wrong.form(FEEDBACK.id), coded('server'));

  const asked: string[] = [];
  let token = 'old';
  const client = formsClient('https://idp.example', async ({ url, method, headers }) => {
    asked.push(`${method} ${new URL(url).pathname.replace(/[0-9a-f-]{36}/g, ':id')}`);
    if (method === 'GET') return { url, status: 200, body: '{"submissions":[]}', csrf: token };
    return headers?.['X-CSRF-Token'] === 'new' ? { url, status: 204, body: '' } : { url, status: 422, body: '{"error":"csrf"}' };
  });
  await client.sent();
  token = 'new'; // Signing in made a new session.
  await client.have(newId(), newId());
  assert.deepEqual(asked, ['GET /api/form_submissions', 'DELETE /api/form_submissions/:id/messages/:id', 'GET /api/form_submissions', 'DELETE /api/form_submissions/:id/messages/:id']);
  token = 'never';
  await client.sent();
  await assert.rejects(client.have(newId(), newId()), coded('csrf'), 'once, and not for ever');
});

test('this phone keeps keys by form, gives the whole set back, and forgets in time', async () => {
  const [secrets, papers] = [memory(), memory()];
  const store = mine(secrets, papers);
  const started = { id: newId(), issuer: 'urn:a', subject: 's', form: { id: FEEDBACK.id, version: 1, digest: 'd' }, keys: [], prefill: {} };
  const kept: Kept = await keysFor(started, Date.parse('2026-01-01'));
  await store.keep(kept, Date.parse('2026-01-01'));
  assert.deepEqual(await store.find(started.id), kept);
  const { copy } = await packReply(kept, [], newId(), 'about', 'Hello');
  await store.add(started.id, { ...copy, at: '2026-01-02' });
  await store.add(started.id, { ...copy, at: '2026-01-02' });
  assert.equal((await store.thread(started.id)).length, 1, 'the same letter twice is one letter');
  assert.ok(![...papers.all.values()].join('').includes('Hello'), 'letters stay sealed');
  assert.ok(![...papers.all.keys()].some((name) => secrets.all.has(name)), 'keys and letters are kept apart');
  const later = await keysFor({ ...started, id: newId() });
  await store.keep(later, Date.parse('2027-03-01'));
  assert.equal(await store.find(started.id), null);
  assert.deepEqual(await store.thread(started.id), []);
  assert.ok(await store.find(later.id));
  secrets.all.set(`form.${later.id}`, '{broken');
  assert.equal(await store.find(later.id), null);
});

test('every published example can be drawn here or says why not, before anyone starts it', () => {
  const examples = new URL('../../../schema/examples/', import.meta.url);
  const names = readdirSync(examples).filter((name) => name.endsWith('.json') && !name.endsWith('.record.json'));
  const answers = names.map((name) => [name, readPublished(readFileSync(new URL(name, examples), 'utf8'))] as const);
  const cannot = Object.fromEntries(answers.flatMap(([name, read]) => ('cannot' in read ? [[name, read.cannot]] : [])));
  assert.ok(answers.length - Object.keys(cannot).length >= 10, JSON.stringify(cannot, null, 1));
  for (const why of Object.values(cannot)) assert.ok([F.cannot.signers, F.cannot.document, F.cannot.guarded, F.cannot.finish].includes(why as never), why);
  assert.deepEqual(readPublished('{}'), { cannot: F.cannot.unread });
  assert.deepEqual(readPublished('not json'), { cannot: F.cannot.unread });
});

test('the Social Security number is promised and never shown', () => {
  const known = knownFrom({ given_name: 'Ana', family_name: 'Lima', address: { formatted: '1 Sample St\nApt 2\nSample City, DC 20001' } }, ['given_name', 'social_security_number']);
  assert.deepEqual(known, { FullName: 'Ana Lima', MailingAddress: '1 Sample St, Apt 2, Sample City, DC 20001', SocialSecurityNumber: WITH_IDENTITY });
  assert.deepEqual(knownFrom({}, []), {});
  const form = fromSchema(JSON.stringify({ $schema: 'https://slavingia.github.io/gsa/schema/form.v1.json', name: 'x', fields: [{ name: 'ssn', type: 'fact', fact: 'SocialSecurityNumber' }, { name: 'name', type: 'fact', fact: 'FullName' }] }));
  const [ssn, name] = every(form.fields);
  const answers = { ssn: WITH_IDENTITY, name: 'Ana Lima' };
  assert.match(factRow(ssn, answers, known, 'Bureau of Lakes and Ferries').note!, /Login\.gov sends it to Bureau of Lakes and Ferries/);
  assert.equal(factRow(name, answers, known, 'Bureau of Lakes and Ferries').note, F.ask.known);
  assert.equal(factRow(name, { name: 'Typed Name' }, known, 'Bureau of Lakes and Ferries').note, undefined, 'only what came from Login.gov says so');
  assert.deepEqual([ssn, name].map((f) => factRow(f, answers, known, 'Bureau of Lakes and Ferries').label), ['Social Security number', 'Full name'], 'a fact the agency didn’t word has a name of its own');
});

test('what is wrong with an answer is said in words', () => {
  const form = fromSchema(JSON.stringify({ $schema: 'https://slavingia.github.io/gsa/schema/form.v1.json', name: 'x', fields: [{ name: 'n', type: 'number', min: 1, max: 20 }, { name: 'most', type: 'dollars', max: 50 }, { name: 'day', type: 'date' }, { name: 'mail', type: 'email' }, { name: 'note', type: 'text', max: 5 }] }));
  const [n, most, day, mail, note] = every(form.fields);
  assert.equal(wrongWith(n, '4'), null);
  assert.equal(wrongWith(n, ''), null, 'nothing typed is missing and not wrong');
  assert.equal(wrongWith(n, '40'), 'Enter a number from 1 to 20.');
  assert.equal(wrongWith(n, 'four'), F.wrong.number);
  assert.equal(wrongWith(most, '60'), 'Enter 50 or less.');
  assert.equal(wrongWith(day, '13/45/2026'), F.wrong.date);
  assert.equal(wrongWith(mail, 'me'), F.wrong.email);
  assert.equal(wrongWith(note, 'far too long'), F.wrong.text);
  assert.equal(understood(day, '02/01/2027'), '2027-02-01');
});

test('words that are not an answer stop a form even where the answer is optional', () => {
  const form = fromSchema(JSON.stringify({ $schema: 'https://slavingia.github.io/gsa/schema/form.v1.json', name: 'x', fields: [{ name: 'hours', type: 'number', min: 1, max: 20, optional: true }, { name: 'again', type: 'yesno' }] }));
  const [hours] = every(form.fields);
  assert.equal(unfinished(form, settle(form.fields, {}), {}), 1, 'only the one that has to be answered');
  const answers = settle(form.fields, { again: true });
  assert.equal(unfinished(form, answers, {}), 0, 'an optional one left empty is fine');
  assert.equal(unfinished(form, answers, { hours: '   ' }), 0);
  assert.equal(unfinished(form, answers, { hours: 'four' }), 1, 'and one that was typed wrong is never dropped unsaid');
  assert.equal(unfinished(form, settle(form.fields, { again: true, hours: 4 }), { hours: '4' }), 0);
  assert.equal(textOf(hours, answers, { hours: 'four' }), 'four');
  assert.equal(textOf(hours, { hours: 4 }, {}), '4', 'an answer with no words of its own is put back as someone would type it');
});

test('taking one out of a list keeps the words of the others with them', () => {
  const form = fromSchema(JSON.stringify({ $schema: 'https://slavingia.github.io/gsa/schema/form.v1.json', name: 'x', fields: [{ name: 'people', ask: 'Who lives with you?', type: 'list', fields: [{ name: 'age', ask: 'Age', type: 'number' }] }] }));
  const [list] = form.fields;
  const two = addItem(list, addItem(list, {}));
  const answers: Answers = { ...two, 'people.0.age': 40 };
  const texts: Answers = { 'people.0.age': '40', 'people.1.age': 'six' };
  const [kept, words] = [dropItem(list, answers, 0), dropItem(list, texts, 0)];
  const [age] = every(form.fields).filter((f) => f.kind === 'typed');
  assert.equal(kept['people.0.age'], undefined);
  assert.equal(textOf({ ...age, path: 'people.0.age' }, kept, words), 'six');
});
