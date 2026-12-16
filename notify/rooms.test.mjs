import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AGENCIES } from './directory.mjs';
import { importBoxKey, makeBoxKey, makeDeviceKey, makeSigningKey, openFile, roomContext, seal, sealFile, signNote, b64u } from './envelope.mjs';
import { apnsPayload } from './native.mjs';
import { Rooms } from './rooms.mjs';
import { Refused, Service } from './service.mjs';
import { check, makeNote, quoteOf, readEntry } from './statement.mjs';

const refused = (code) => (e) => e instanceof Refused && e.code === code;
const INCOME = { statement: 'income', fields: { tax_year: '2025', amount: '$41,200 to $41,299', basis: 'Wages reported to the IRS by employers', for: 'utah-dws', program: 'Medicaid review', expires: '2027-01-31' }, text: 'Income for the review you asked about.' };

async function world() {
  const signing = {};
  const boxes = {};
  for (const a of AGENCIES) {
    signing[a.id] = await makeSigningKey();
    boxes[a.id] = await makeBoxKey();
  }
  const clock = { at: Date.parse('2026-06-03T18:00:00Z') };
  const service = new Service({ keys: Object.fromEntries(Object.entries(signing).map(([id, k]) => [id, k.jwk])), boxes: Object.fromEntries(Object.entries(boxes).map(([id, k]) => [id, k.jwk])), secret: 'test-secret', now: () => clock.at });
  const rooms = new Rooms(service);
  const key = await makeDeviceKey();
  const pen = await makeSigningKey();
  const device = service.devices.get(service.enrol({ account: 'jordan', key: key.jwk, signing_key: pen.jwk }).device_id);
  const agency = (id) => service.agencies.get(id);
  const me = `person:${device.id}`;
  const thread = service.openThread(agency('irs'), 'open-key-1', { recipient: service.sub('irs', 'jordan') });
  const first = await seal({ body: { title: 'A question', text: 'Hello' }, context: { agency: 'irs', recipient: service.sub('irs', 'jordan'), category: 'action_required', template: 'question', device: device.id, thread: thread.id }, deviceJwk: key.jwk, signingJwk: signing.irs.privateJwk });
  service.send(agency('irs'), 'say-key-1', { recipient: service.sub('irs', 'jordan'), template: 'question', thread: thread.id, envelopes: { [device.id]: first } });
  await service.tick();
  const id = `room_${b64u(globalThis.crypto.getRandomValues(new Uint8Array(16)))}`;
  const change = (op, rest, by = pen.privateJwk, from = me) => signNote(makeNote({ room: id, from, kind: 'members', op, now: clock.at, ...rest }), by);
  const keyOf = (room) => (who) => (who.startsWith('agency:') ? room.agencies.find((a) => `agency:${a.id}` === who)?.key : room.devices.find((d) => `person:${d.id}` === who)?.signing_key) ?? null;
  const sealTo = async (signed, from, by, targets) => {
    const envelopes = {};
    for (const [to, jwk] of targets) envelopes[to] = await seal({ body: signed, context: roomContext({ room: id, to, from }), deviceJwk: jwk, signingJwk: by });
    return envelopes;
  };
  const targets = (room, except) => [[me, key.jwk], ...room.agencies.filter((a) => a.id !== except).map((a) => [`agency:${a.id}`, a.box])];
  const agencySays = async (from, content, { hold = false } = {}) => {
    const room = rooms.readTheirs(agency(from), id);
    const signed = await signNote(makeNote({ room: id, from: `agency:${from}`, now: clock.at, ...content }), signing[from].privateJwk);
    const to = hold ? [[me, key.jwk]] : targets(room, from);
    return { signed, ...(await rooms.post(agency(from), id, { hold, envelopes: await sealTo(signed, `agency:${from}`, signing[from].privateJwk, to) })) };
  };
  const personSays = async (content) => {
    const room = rooms.readMine(device, id);
    const signed = await signNote(makeNote({ room: id, from: me, now: clock.at, ...content }), pen.privateJwk);
    return { signed, ...(await rooms.post(device, id, { envelopes: await sealTo(signed, me, pen.privateJwk, targets(room)) })) };
  };
  const agencyReads = async (who) => {
    const room = rooms.readTheirs(agency(who), id);
    const privateKey = await importBoxKey(boxes[who].privateJwk);
    const out = [];
    for (const entry of room.entries.filter((e) => e.type === 'note')) out.push(await readEntry({ room: id, entry, me: `agency:${who}`, privateKey, keyOf: keyOf(room) }));
    return out;
  };
  const personReads = async () => {
    const room = rooms.readMine(device, id);
    const out = [];
    for (const entry of room.entries.filter((e) => e.type === 'note' && e.envelope)) out.push({ entry, signed: await readEntry({ room: id, entry, me, privateKey: key.privateKey, keyOf: keyOf(room) }) });
    return out;
  };
  const share = async (seq, to) => {
    const room = rooms.readMine(device, id);
    const { signed } = (await personReads()).find((r) => r.entry.seq === seq);
    const box = room.agencies.find((a) => a.id === to).box;
    return rooms.share(device, id, seq, { envelopes: await sealTo(signed, me, pen.privateJwk, [[`agency:${to}`, box]]) });
  };
  const start = async (agencies = ['irs']) => rooms.create(device, { thread: thread.id, change: await change('create', { agencies }) });
  const add = async (who) => rooms.setMembers(device, id, { change: await change('add', { agency: who }) });
  const remove = async (who) => rooms.setMembers(device, id, { change: await change('remove', { agency: who }) });
  const signers = (room) => async (from) => {
    const jwk = keyOf(room)(from);
    return jwk ? { key: jwk, name: from.startsWith('agency:') ? agency(from.slice(7)).name : 'the person' } : null;
  };
  return { service, rooms, clock, device, agency, id, me, key, pen, signing, boxes, thread, change, start, add, remove, agencySays, personSays, agencyReads, personReads, share, signers, sealTo };
}

test('only the person starts a conversation with several agencies, from one an agency opened, and each agency is told its own identifier for them', async () => {
  const w = await world();
  await assert.rejects(w.rooms.create(w.device, { thread: 'thr_none', change: await w.change('create', { agencies: ['irs'] }) }), refused('no_thread'));
  await assert.rejects(w.rooms.create(w.device, { thread: w.thread.id, change: await w.change('create', { agencies: ['utah-dws'] }) }), refused('no_thread'));
  await assert.rejects(w.rooms.create(w.device, { thread: w.thread.id, change: await w.change('create', { agencies: ['irs'] }, w.signing.irs.privateJwk) }), refused('bad_signature'));
  const room = await w.start(['irs', 'utah-dws']);
  assert.deepEqual(room.agencies.map((a) => a.id), ['irs', 'utah-dws']);
  const irs = w.rooms.readTheirs(w.agency('irs'), w.id);
  const dws = w.rooms.readTheirs(w.agency('utah-dws'), w.id);
  assert.equal(irs.recipient, w.service.sub('irs', 'jordan'));
  assert.equal(dws.recipient, w.service.sub('utah-dws', 'jordan'));
  assert.ok(!JSON.stringify(dws).includes(irs.recipient) && !JSON.stringify(irs).includes(dws.recipient));
  assert.throws(() => w.rooms.readTheirs(w.agency('state'), w.id), refused('not_found'));
});

test('a message is signed by its sender and sealed to every member; the service holds no words; someone outside cannot read or post', async () => {
  const w = await world();
  await w.start(['irs', 'utah-dws']);
  await w.agencySays('irs', { kind: 'text', text: 'Unmistakable words from the IRS' });
  await w.personSays({ kind: 'text', text: 'Unmistakable words from Jordan' });
  assert.deepEqual((await w.agencyReads('utah-dws')).map((s) => [s.note.from, s.note.text]), [['agency:irs', 'Unmistakable words from the IRS'], [w.me, 'Unmistakable words from Jordan']]);
  assert.equal((await w.personReads()).length, 2);
  assert.ok(!JSON.stringify([...w.rooms.rooms.values()]).includes('Unmistakable') && !JSON.stringify(w.service.entries).includes('Unmistakable'));
  const outsider = await signNote(makeNote({ room: w.id, from: 'agency:state', kind: 'text', text: 'Let me in', now: w.clock.at }), w.signing.state.privateJwk);
  await assert.rejects(w.rooms.post(w.agency('state'), w.id, { envelopes: await w.sealTo(outsider, 'agency:state', w.signing.state.privateJwk, [[w.me, w.key.jwk]]) }), refused('not_found'));
  const short = await signNote(makeNote({ room: w.id, from: 'agency:irs', kind: 'text', text: 'Only to the person', now: w.clock.at }), w.signing.irs.privateJwk);
  await assert.rejects(w.rooms.post(w.agency('irs'), w.id, { envelopes: await w.sealTo(short, 'agency:irs', w.signing.irs.privateJwk, [[w.me, w.key.jwk]]) }), refused('missing_member'));
  const forged = await w.sealTo(short, 'agency:irs', w.signing['utah-dws'].privateJwk, [[w.me, w.key.jwk], ['agency:utah-dws', w.boxes['utah-dws'].jwk]]);
  await assert.rejects(w.rooms.post(w.agency('irs'), w.id, { envelopes: forged }), refused('bad_signature'));
  await assert.rejects(w.rooms.post(w.agency('irs'), w.id, { envelopes: {}, text: 'plain' }), refused('missing_member'));
});

test('an agency cannot add a member, itself or another; the person adds and removes, and a removed agency gets nothing more', async () => {
  const w = await world();
  await w.start(['irs']);
  await assert.rejects(w.rooms.setMembers(w.device, w.id, { change: await w.change('add', { agency: 'utah-dws' }, w.signing.irs.privateJwk, 'agency:irs') }), refused('bad_change'));
  await assert.rejects(w.rooms.setMembers(w.device, w.id, { change: await w.change('add', { agency: 'utah-dws' }, w.signing.irs.privateJwk) }), refused('bad_signature'));
  assert.throws(() => w.rooms.mine(w.agency('irs'), w.id), refused('not_found'));
  await w.add('utah-dws');
  await assert.rejects(w.add('utah-dws'), refused('already_member'));
  await w.agencySays('irs', { kind: 'text', text: 'While both are here' });
  assert.equal((await w.agencyReads('utah-dws')).length, 1);
  await w.remove('utah-dws');
  assert.throws(() => w.rooms.readTheirs(w.agency('utah-dws'), w.id), refused('not_found'));
  assert.deepEqual(w.rooms.listTheirs(w.agency('utah-dws')).rooms, []);
  const after = await w.agencySays('irs', { kind: 'text', text: 'After the removal' });
  assert.deepEqual(Object.keys(w.rooms.rooms.get(w.id).log.at(-1).envelopes), [w.me]);
  assert.equal(after.held, false);
  const late = await signNote(makeNote({ room: w.id, from: 'agency:utah-dws', kind: 'text', text: 'Still here?', now: w.clock.at }), w.signing['utah-dws'].privateJwk);
  await assert.rejects(w.rooms.post(w.agency('utah-dws'), w.id, { envelopes: await w.sealTo(late, 'agency:utah-dws', w.signing['utah-dws'].privateJwk, [[w.me, w.key.jwk]]) }), refused('not_found'));
  const lines = w.rooms.readMine(w.device, w.id).entries.filter((e) => e.type === 'members').map((e) => [e.change.note.op, e.change.note.agency ?? e.change.note.agencies.join()]);
  assert.deepEqual(lines, [['create', 'irs'], ['add', 'utah-dws'], ['remove', 'utah-dws']]);
});

test('what was said before an agency joined is not delivered to it unless the person shares it, and a shared message keeps its sender’s signature', async () => {
  const w = await world();
  await w.start(['irs']);
  const early = await w.agencySays('irs', { kind: 'text', text: 'Before anyone else joined' });
  const second = await w.agencySays('irs', { kind: 'text', text: 'Also before' });
  await w.add('utah-dws');
  await w.agencySays('irs', { kind: 'text', text: 'After joining' });
  assert.deepEqual((await w.agencyReads('utah-dws')).map((s) => s.note.text), ['After joining']);
  assert.deepEqual((await w.share(early.seq, 'utah-dws')).shared, ['agency:utah-dws']);
  const read = await w.agencyReads('utah-dws');
  assert.deepEqual(read.map((s) => s.note.text), ['Before anyone else joined', 'After joining']);
  assert.equal(read[0].sig, early.signed.sig);
  const entry = w.rooms.readTheirs(w.agency('utah-dws'), w.id).entries.find((e) => e.seq === early.seq);
  assert.equal(entry.via, w.me);
  assert.ok(!w.rooms.readTheirs(w.agency('utah-dws'), w.id).entries.some((e) => e.seq === second.seq));
  const changed = await signNote({ ...early.signed.note, text: 'Something the IRS never said' }, w.pen.privateJwk);
  await assert.rejects(w.rooms.share(w.device, w.id, second.seq, { envelopes: await w.sealTo(changed, w.me, w.pen.privateJwk, [['agency:utah-dws', w.boxes['utah-dws'].jwk]]) }).then(() => w.agencyReads('utah-dws')), /signature/);
});

test('a signed statement is held for the person, reaches the other agency only when released, and a changed or wrongly signed one fails that agency’s check', async () => {
  const w = await world();
  await w.start(['irs', 'utah-dws']);
  const sent = await w.agencySays('irs', { kind: 'statement', ...INCOME }, { hold: true });
  assert.equal(sent.held, true);
  assert.equal((await w.agencyReads('utah-dws')).length, 0);
  assert.equal(w.rooms.readMine(w.device, w.id).entries.at(-1).held, true);
  await w.share(sent.seq, 'utah-dws');
  const [got] = await w.agencyReads('utah-dws');
  const room = w.rooms.readTheirs(w.agency('utah-dws'), w.id);
  const options = { signers: w.signers(room), members: room.agencies.map((a) => a.id), now: w.clock.at };
  const good = await check(got, options);
  assert.deepEqual([good.ok, good.signer, good.kind, good.at], [true, 'IRS', 'statement', sent.signed.note.at]);
  const raised = { note: { ...got.note, fields: { ...got.note.fields, amount: '$12,000 to $12,099' } }, sig: got.sig };
  assert.match((await check(raised, options)).problems[0], /signature is not IRS’s/);
  const self = await signNote({ ...got.note }, w.signing['utah-dws'].privateJwk);
  assert.equal((await check(self, options)).ok, false);
  const person = await signNote({ ...got.note, from: w.me }, w.pen.privateJwk);
  assert.ok((await check(person, options)).problems.includes('A statement is made by an agency'));
  assert.match((await check(got, { ...options, now: Date.parse('2027-03-01T00:00:00Z') })).problems[0], /expired/);
  assert.match((await check(got, { ...options, members: ['irs', 'state'] })).problems[0], /not in this conversation/);
  const reply = await w.agencySays('utah-dws', { kind: 'text', text: 'We used the IRS statement for your review.', quotes: await quoteOf(got) });
  const seen = (await w.personReads()).at(-1).signed.note;
  assert.deepEqual(seen.quotes, { digest: good.digest, from: 'agency:irs', at: sent.signed.note.at });
  assert.equal(reply.held, false);
});

test('a file is sealed before it is sent, its hash is inside the signed message, and a changed byte fails', async () => {
  const w = await world();
  await w.start(['irs', 'utah-dws']);
  const letter = new TextEncoder().encode('%PDF-1.4 an invented income letter');
  const sealed = await sealFile(letter);
  const { blob } = w.rooms.putBlob(w.agency('irs'), w.id, Buffer.from(sealed.ct));
  assert.ok(!Buffer.from(w.rooms.rooms.get(w.id).blobs.get(blob).bytes).includes('invented income letter'));
  await w.agencySays('irs', { kind: 'file', file: { name: 'income-letter.pdf', type: 'application/pdf', size: sealed.size, sha256: sealed.sha256, blob, lock: sealed.lock }, text: 'Your income letter' });
  const [got] = await w.agencyReads('utah-dws');
  const bytes = await openFile(got.note.file, new Uint8Array(w.rooms.getBlob(w.agency('utah-dws'), w.id, blob)));
  const room = w.rooms.readTheirs(w.agency('utah-dws'), w.id);
  assert.equal((await check(got, { signers: w.signers(room), file: bytes })).ok, true);
  const changed = Uint8Array.from(bytes);
  changed[10] ^= 1;
  assert.match((await check(got, { signers: w.signers(room), file: changed })).problems[0], /contents differ/);
  const swapped = Buffer.from(sealed.ct);
  swapped[3] ^= 1;
  await assert.rejects(openFile(got.note.file, new Uint8Array(swapped)));
  assert.throws(() => w.rooms.getBlob(w.agency('state'), w.id, blob), refused('not_found'));
  assert.throws(() => w.rooms.putBlob(w.agency('irs'), w.id, Buffer.alloc(2 * 1048576)), refused('bad_file'));
  const mine = await w.personSays({ kind: 'file', file: { name: 'pay-stub.pdf', type: 'application/pdf', size: sealed.size, sha256: sealed.sha256, blob, lock: sealed.lock } });
  const verdict = await check(mine.signed, { signers: w.signers(w.rooms.readMine(w.device, w.id)) });
  assert.deepEqual([verdict.ok, verdict.signer], [true, 'the person']);
});

test('a group message raises only a template line and an id, and obeys the person’s switches', async () => {
  const w = await world();
  const pushed = [];
  w.service.push = async (device, lock) => (pushed.push(lock), { ok: true });
  w.service.setPush(w.device, { kind: 'apns', token: 'simulator' });
  await w.start();
  await w.agencySays('irs', { kind: 'text', text: 'Your 2025 wages were $41,250.' });
  assert.deepEqual(pushed, [{ id: `${w.id}.2`, from: 'IRS', text: 'Wrote in a conversation with you', category: 'general' }]);
  assert.ok(!JSON.stringify(pushed).includes('41,250'));
  assert.deepEqual(Object.keys(apnsPayload(pushed[0])).sort(), ['aps', 'category', 'id']);
  await w.personSays({ kind: 'text', text: 'Thank you.' });
  assert.equal(pushed.length, 1);
  w.service.setPrefs(w.device, { muted: { irs: true } });
  await w.agencySays('irs', { kind: 'text', text: 'Again.' });
  assert.equal(pushed.length, 1);
  w.service.setPrefs(w.device, { muted: { irs: false }, names: false });
  await w.agencySays('irs', { kind: 'text', text: 'Again.' });
  assert.deepEqual([pushed[1].from, pushed[1].text], ['Login.gov', 'You have a new message']);
});

test('an agency that was added can decline, signed by its own key, and then reads nothing', async () => {
  const w = await world();
  await w.start();
  await w.add('utah-dws');
  const decline = (by) => signNote(makeNote({ room: w.id, from: 'agency:utah-dws', kind: 'members', op: 'decline', agency: 'utah-dws', now: w.clock.at }), by);
  await assert.rejects(w.rooms.leave(w.agency('utah-dws'), w.id, { change: await decline(w.signing.irs.privateJwk) }), refused('bad_signature'));
  await w.rooms.leave(w.agency('utah-dws'), w.id, { change: await decline(w.signing['utah-dws'].privateJwk) });
  assert.throws(() => w.rooms.readTheirs(w.agency('utah-dws'), w.id), refused('not_found'));
  const mine = w.rooms.readMine(w.device, w.id);
  assert.deepEqual(mine.agencies.map((a) => a.id), ['irs']);
  assert.equal(mine.entries.at(-1).change.note.op, 'decline');
  await w.agencySays('irs', { kind: 'text', text: 'Only the person reads this.' });
});
