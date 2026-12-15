#!/usr/bin/env node
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';

import { agencyClient } from '../../notify/client.mjs';
import { CONVERSATIONS } from './messages.mjs';

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: process.env.NOTIFY_URL ?? 'http://127.0.0.1:8793' },
    agency: { type: 'string', default: 'state' },
    to: { type: 'string', default: 'jordan' },
    reference: { type: 'string', default: 'case-2291' },
    poll: { type: 'boolean', default: false },
    wait: { type: 'string', default: '300' },
  },
});

const { base, agency } = values;
const response = await fetch(new URL('/demo/agencies', base)).catch(() => null);
if (!response?.ok) {
  console.error(`No notification service in demo mode at ${base}. Start one with: node notify/server.mjs`);
  process.exit(1);
}
const demo = (await response.json()).agencies.find((a) => a.id === agency);
const recipient = demo?.recipients.find((r) => r.account === values.to)?.recipient;
const said = CONVERSATIONS[agency];
if (!demo || !recipient || !said) {
  console.error(`Nothing to say for agency "${agency}" to "${values.to}".`);
  process.exit(1);
}

const client = agencyClient({ base, agency, privateJwk: demo.privateJwk, boxPrivateJwk: demo.boxPrivateJwk });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const deadline = Date.now() + Number(values.wait) * 1000;

function listen() {
  let secret = null;
  let heard = () => {};
  const arrived = new Promise((resolve) => (heard = resolve));
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const [, at, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(req.headers['login-notify-signature'] ?? '') ?? [];
      const expected = secret && at ? createHmac('sha256', secret).update(`${at}.${body}`).digest('hex') : '';
      const good = v1?.length === expected.length && timingSafeEqual(Buffer.from(v1), Buffer.from(expected)) && Math.abs(Date.now() / 1000 - Number(at)) < 300;
      res.writeHead(good ? 204 : 401).end();
      if (!good) return;
      const event = JSON.parse(body);
      if (event.type === 'thread.reply') heard(event.reply);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', async () => {
    secret = (await client.webhook(`http://127.0.0.1:${server.address().port}/hook`)).secret;
    resolve({ arrived, stop: async () => {
      await client.webhook(null);
      server.close();
      server.closeAllConnections();
    } });
  }));
}

const hook = values.poll ? null : await listen();
const thread = await client.openThread({ recipient, reference: values.reference });
console.log(`${agency} opened ${thread.id} with ${recipient}`);
const asked = await client.send({ recipient, template: 'question', category: demo.templates.question.category, body: said.question, thread: thread.id });
console.log(`${asked.id}  ${asked.state}  lock screen: “${demo.templates.question.title.en}”`);
console.log(values.poll ? 'Waiting for a reply, asking every two seconds…' : 'Waiting for a reply, to be told by webhook…');

let reply = null;
if (hook) {
  let timer;
  reply = await Promise.race([hook.arrived, new Promise((resolve) => (timer = setTimeout(resolve, Math.max(0, deadline - Date.now()), null)))]);
  clearTimeout(timer);
}
if (!hook) {
  while (!reply && Date.now() < deadline) {
    [reply] = (await client.waiting(thread.id)).replies;
    if (!reply) await sleep(2000);
  }
}
if (!reply) {
  console.log('No reply yet. The conversation stays open; use the channel you would have used without this service.');
  await hook?.stop();
  process.exit(0);
}

const body = await client.read(reply);
console.log(`${reply.id}  opened with our key, signed by the phone ${reply.device}`);
console.log(`  “${body.text}”`);
const answered = await client.send({ recipient, template: 'answer', category: demo.templates.answer.category, body: said.answer, thread: thread.id });
console.log(`${answered.id}  ${answered.state}  lock screen: “${demo.templates.answer.title.en}”`);
for (let i = 0; i < 20; i++) {
  await sleep(500);
  if (['delivered', 'opened', 'undelivered'].includes((await client.status(answered.id)).state)) break;
}
const closed = await client.close(thread.id);
console.log(`${closed.id}  ${closed.state}: ${closed.messages.map((m) => `${m.from} ${m.state}`).join(', ')}`);
await hook?.stop();
