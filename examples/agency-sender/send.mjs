#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { agencyClient } from '../../notify/client.mjs';
import { MESSAGES, OFF_SITE } from './messages.mjs';

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: process.env.NOTIFY_URL ?? 'http://127.0.0.1:8793' },
    agency: { type: 'string', default: 'irs' },
    template: { type: 'string' },
    to: { type: 'string', default: 'jordan' },
    at: { type: 'string' },
    'off-site-link': { type: 'boolean', default: false },
    'key-file': { type: 'string' },
    recipient: { type: 'string' },
  },
});

const { base, agency } = values;
let privateJwk, recipient, templates;
if (values['key-file']) {
  privateJwk = JSON.parse(readFileSync(values['key-file'], 'utf8'));
  recipient = values.recipient;
  templates = (await (await fetch(new URL('/v1/directory', base))).json()).agencies.find((a) => a.id === agency)?.templates;
} else {
  const response = await fetch(new URL('/demo/agencies', base)).catch(() => null);
  if (!response?.ok) {
    console.error(`No notification service in demo mode at ${base}. Start one with: node notify/server.mjs`);
    process.exit(1);
  }
  const demo = (await response.json()).agencies.find((a) => a.id === agency);
  privateJwk = demo?.privateJwk;
  recipient = demo?.recipients.find((r) => r.account === values.to)?.recipient;
  templates = demo?.templates;
}
const template = values.template ?? Object.keys(MESSAGES[agency] ?? {})[0];
if (!privateJwk || !recipient || !templates?.[template] || !MESSAGES[agency]?.[template]) {
  console.error(`Nothing to send for agency "${agency}", template "${template}", person "${values.to}".`);
  process.exit(1);
}

const body = { ...MESSAGES[agency][template] };
if (values['off-site-link']) body.action = OFF_SITE;
const client = agencyClient({ base, agency, privateJwk });
const { devices } = await client.keys(recipient);
console.log(`${agency} → ${recipient} (${devices.length} phone${devices.length === 1 ? '' : 's'} with a key)`);
const sent = await client.send({ recipient, template, category: templates[template].category, body, sendAt: values.at });
console.log(`${sent.id}  ${sent.state}  lock screen: “${templates[template].title.en}”`);

let last = sent.state;
for (let i = 0; i < 40 && !['delivered', 'opened', 'undelivered', 'cancelled'].includes(last) && !values.at; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const { state } = await client.status(sent.id);
  if (state !== last) console.log(`${sent.id}  ${(last = state)}`);
}
if (last === 'undelivered') console.log('Not delivered. Use the channel you would have used without this service.');
