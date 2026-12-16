import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { agencyClient } from '../../../notify/client.mjs';
import { messenger, type Call, type Said, type Saved } from './messages';

type Demo = { id: string; privateJwk: unknown; boxPrivateJwk: unknown; templates: Record<string, { category: string }>; recipients: { account: string; recipient: string }[] };

const viaFetch: Call = (url, init) => fetch(url, init);

test('over HTTP, with the app’s own client: a group, a held statement passed on, a file, a refusal and a removal', async (t) => {
  const port = 18000 + Math.floor(Math.random() * 2000);
  const child = spawn(process.execPath, [join(__dirname, '../../../notify/server.mjs')], { env: { ...process.env, PORT: String(port), NOTIFY_DATA_DIR: mkdtempSync(join(tmpdir(), 'notify-rooms-')) }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  await new Promise((done) => child.stdout.once('data', done));
  const base = `http://127.0.0.1:${port}`;
  const demo = ((await (await fetch(`${base}/demo/agencies`)).json()) as { agencies: Demo[] }).agencies;
  const as = (id: string) => {
    const mine = demo.find((agency) => agency.id === id)!;
    return { mine, recipient: mine.recipients.find((r) => r.account === 'jordan')!.recipient, client: (agencyClient as (options: unknown) => Record<string, (...given: any[]) => Promise<any>>)({ base, agency: id, privateJwk: mine.privateJwk, boxPrivateJwk: mine.boxPrivateJwk }) };
  };
  const [irs, dws, state] = [as('irs'), as('utah-dws'), as('state')];

  let saved: Saved | null = null;
  const app = messenger(viaFetch, true, { load: async () => saved, save: (next) => (saved = next) });
  await app.join({ service: base, account: 'jordan' });
  assert.equal(app.now().status, 'on');

  const thread = await irs.client.openThread({ recipient: irs.recipient, reference: 'income' });
  await irs.client.send({ recipient: irs.recipient, template: 'letter-ready', category: irs.mine.templates['letter-ready'].category, body: { title: 'Proof of income', text: 'Add the agency that asked.' }, thread: thread.id });
  for (let tries = 0; tries < 20 && !app.now().cards.length; tries += 1) {
    await new Promise((done) => setTimeout(done, 300));
    await app.collect();
  }
  assert.deepEqual(app.now().cards.map((card) => card.agency), ['irs']);

  const room = await app.start('irs', 'utah-dws');
  assert.ok(room);
  await assert.rejects(state.client.readRoom(room), (error: { status?: number }) => error.status === 404);
  assert.equal((await fetch(`${base}/v1/rooms/${room}/members`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 404);
  assert.equal((await fetch(`${base}/v1/device/rooms/${room}/members`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);

  const statement = await irs.client.say(room, { kind: 'statement', hold: true, statement: 'income', fields: { tax_year: '2025', amount: '$41,200 to $41,299', basis: 'Wages employers reported for you', for: 'utah-dws', program: 'Medicaid review', expires: '2027-03-31' }, text: 'For your review.' });
  const letter = new TextEncoder().encode('%PDF-1.4 a test letter');
  await irs.client.sendFile(room, { name: 'letter.pdf', type: 'application/pdf', data: letter, hold: true, text: 'The same as a letter.' });
  assert.deepEqual((await dws.client.readRoom(room)).notes, []);

  await app.collect();
  const notes = () => app.now().rooms[0].lines.filter((line): line is Said => line.kind === 'note');
  assert.deepEqual(notes().map((line) => [line.sender?.agency, line.held, !!line.facts, !!line.file]), [['irs', true, true, false], ['irs', true, false, true]]);
  assert.equal(await app.pass(room, statement.seq), true);
  assert.equal(await app.pass(room, notes()[1].seq), true);

  const theirs = await dws.client.readRoom(room);
  assert.deepEqual(theirs.notes.map((item: { refused?: boolean; via?: string; signed: { note: { from: string; kind: string } } }) => [item.refused ?? false, !!item.via, item.signed.note.from, item.signed.note.kind]), [[false, true, 'agency:irs', 'statement'], [false, true, 'agency:irs', 'file']]);
  assert.deepEqual(await dws.client.fetchFile(room, theirs.notes[1].signed.note.file), letter);
  const changed = { ...theirs.notes[1].signed.note.file, sha256: theirs.notes[0].signed.note.id };
  await assert.rejects(dws.client.fetchFile(room, changed));

  const mine = new TextEncoder().encode('pay stub, invented');
  assert.equal(await app.attach(room, { name: 'pay-stub.txt', type: 'text/plain', bytes: mine }), true);
  const after = await dws.client.readRoom(room, theirs.notes[1].seq);
  assert.deepEqual(await dws.client.fetchFile(room, after.notes[0].signed.note.file), mine);
  const fetched = await app.fetchFile(room, notes()[1].file!);
  assert.deepEqual(fetched?.bytes, letter);
  const blob = await fetch(`${base}/v1/device/rooms/${room}/files/${notes()[1].file!.blob}`);
  assert.equal(blob.status, 401);
  const oversize = await fetch(`${base}/v1/device/rooms/${room}/files`, { method: 'POST', headers: { authorization: `Bearer ${saved!.token}` }, body: new Uint8Array(1200 * 1024) }).catch(() => ({ ok: false }));
  assert.equal(oversize.ok, false);

  assert.equal(await app.remove(room, 'utah-dws'), true);
  await assert.rejects(dws.client.readRoom(room), (error: { status?: number }) => error.status === 404);
  await irs.client.say(room, { kind: 'text', text: 'Only you and we read this.' });
  await app.collect();
  assert.equal(notes().at(-1)!.text, 'Only you and we read this.');
  assert.match(app.now().rooms[0].lines.filter((line) => line.kind === 'members').at(-1)!.text, /You removed Utah DWS/);

  const again = messenger(viaFetch, true, { load: async () => saved, save: (next) => (saved = next) });
  await again.join({ service: base, account: 'jordan' });
  await again.collect();
  assert.equal(again.now().rooms[0].lines.filter((line) => line.kind === 'note').length, notes().length);
});
