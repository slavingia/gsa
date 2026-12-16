#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { agencyClient } from '../../notify/client.mjs';
import { report, verify } from '../../notify/verify.mjs';
import { quoteOf } from '../../notify/statement.mjs';
import { GROUP } from './messages.mjs';

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: process.env.NOTIFY_URL ?? 'http://127.0.0.1:8793' },
    agency: { type: 'string', default: 'irs' },
    role: { type: 'string', default: 'issuer' },
    to: { type: 'string', default: 'jordan' },
    out: { type: 'string' },
    wait: { type: 'string', default: '300' },
    decline: { type: 'boolean', default: false },
  },
});

const { base, agency, role } = values;
const response = await fetch(new URL('/demo/agencies', base)).catch(() => null);
if (!response?.ok) {
  console.error(`No notification service in demo mode at ${base}. Start one with: node notify/server.mjs`);
  process.exit(1);
}
const demo = (await response.json()).agencies.find((a) => a.id === agency);
const recipient = demo?.recipients.find((r) => r.account === values.to)?.recipient;
if (!demo || !recipient || !['issuer', 'receiver'].includes(role)) {
  console.error(`Nothing to do as "${agency}" in the role "${role}" for "${values.to}".`);
  process.exit(1);
}
const client = agencyClient({ base, agency, privateJwk: demo.privateJwk, boxPrivateJwk: demo.boxPrivateJwk });
const directory = (await (await fetch(new URL('/v1/directory', base))).json()).agencies;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const deadline = Date.now() + Number(values.wait) * 1000;
const say = (line) => console.log(`[${demo.name}] ${line}`);

function pdf(lines) {
  const text = lines.map((line, at) => `BT /F1 ${at ? 11 : 15} Tf 56 ${740 - at * 22} Td (${line.replace(/[\\()]/g, '\\$&')}) Tj ET`).join('\n');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const at = [];
  objects.forEach((object, n) => {
    at.push(out.length);
    out += `${n + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

async function joined(after = new Set()) {
  while (Date.now() < deadline) {
    const room = (await client.rooms()).rooms.find((r) => r.recipient === recipient && !after.has(r.id));
    if (room) return room;
    await sleep(1500);
  }
  return null;
}

if (role === 'issuer') {
  const thread = await client.openThread({ recipient, reference: 'income-statement' });
  const first = await client.send({ recipient, template: 'letter-ready', category: demo.templates['letter-ready'].category, body: GROUP.offer, thread: thread.id });
  say(`opened ${thread.id} and sent ${first.id}: “${GROUP.offer.title}”`);
  say('Waiting for the person to start a conversation and add the program’s agency…');
  let room = null;
  while (Date.now() < deadline) {
    room = (await client.rooms()).rooms.find((r) => r.recipient === recipient && r.agencies.length > 1);
    if (room) break;
    await sleep(1500);
  }
  if (!room) {
    say('Nobody was added. Nothing was sent.');
    process.exit(0);
  }
  const other = room.agencies.find((a) => a.id !== agency);
  say(`in ${room.id} with ${other.name}, added by the person`);
  const statement = await client.say(room.id, { kind: 'statement', hold: true, statement: 'income', fields: { ...GROUP.income, for: other.id }, text: GROUP.statementText });
  say(`statement ${statement.seq} sent to the person only, held until they pass it on`);
  const letter = pdf(GROUP.letter(demo.recipients.find((r) => r.recipient === recipient).name));
  const file = await client.sendFile(room.id, { name: 'income-letter-2025.pdf', type: 'application/pdf', data: letter, hold: true, text: GROUP.letterText });
  say(`file ${file.seq} (${letter.length} bytes, sealed before upload) sent to the person only`);
  say('Done. What the other agency does with a signed statement is decided by its own rules.');
  process.exit(0);
}

const room = await joined();
if (!room) {
  say('No one added this agency to a conversation.');
  process.exit(0);
}
say(`added to ${room.id} by the person. Members: ${room.agencies.map((a) => a.name).join(', ')}. Our identifier for them: ${room.recipient}`);
if (values.decline) {
  await client.leaveRoom(room.id, 'decline');
  say('declined. This agency reads nothing further in that conversation.');
  process.exit(0);
}
const out = values.out;
if (out) mkdirSync(out, { recursive: true });
const done = new Set();
let after = 0;
let replied = false;
while (Date.now() < deadline) {
  let now;
  try {
    now = await client.readRoom(room.id, after);
  } catch (e) {
    if (e.status === 404) {
      say('removed from the conversation by the person. Nothing further is delivered here.');
      process.exit(0);
    }
    throw e;
  }
  const members = now.agencies.map((a) => a.id);
  const deviceKey = now.devices[0]?.signing_key;
  for (const item of now.notes) {
    after = Math.max(after, item.seq);
    if (done.has(item.seq)) continue;
    done.add(item.seq);
    if (item.refused) {
      say(`message ${item.seq} did not open or its signature did not check. Ignored.`);
      continue;
    }
    const { note } = item.signed;
    if (note.from === `agency:${agency}`) continue;
    if (out) writeFileSync(join(out, `message-${item.seq}.json`), JSON.stringify(item.signed, null, 2));
    let bytes;
    if (note.kind === 'file') {
      bytes = await client.fetchFile(room.id, note.file);
      if (out) writeFileSync(join(out, note.file.name), bytes);
    }
    const result = await verify({ message: item.signed, file: bytes, directory, deviceKey, members });
    say(`message ${item.seq}${item.via ? ', passed on by the person' : ''}:\n${report(result, item.signed).replace(/^/gm, '    ')}`);
    if (note.kind === 'file' && result.ok) {
      const changed = Uint8Array.from(bytes);
      changed[changed.length - 20] ^= 1;
      const tampered = await verify({ message: item.signed, file: changed, directory, deviceKey, members });
      say(`the same file with one byte changed: ${tampered.ok ? 'VERIFIED (this is a bug)' : `NOT VERIFIED. ${tampered.problems[0]}`}`);
      if (out) writeFileSync(join(out, `tampered-${note.file.name}`), changed);
    }
    if (note.kind === 'statement' && result.ok && !replied) {
      replied = true;
      const signer = directory.find((a) => `agency:${a.id}` === note.from).name;
      const answer = await client.say(room.id, { kind: 'text', text: GROUP.accepted(signer, note.at.slice(0, 10)), quotes: await quoteOf(item.signed) });
      say(`replied in the conversation, quoting the statement (message ${answer.seq})`);
    }
  }
  await sleep(1500);
}
say('Stopped waiting.');
