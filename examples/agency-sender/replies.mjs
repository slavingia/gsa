// Reads the answers to one notice as the agency, with the demo agency's reply key. Demo service only.
import { parseArgs } from 'node:util';

import { agencyClient } from '../../notify/client.mjs';

const { values } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8793' }, agency: { type: 'string', default: 'irs' }, to: { type: 'string', default: 'jordan' }, id: { type: 'string' } } });
const { agencies } = await (await fetch(new URL('/demo/agencies', values.base))).json();
const agency = agencies.find((a) => a.id === values.agency);
const recipient = agency.recipients.find((r) => r.account === values.to).recipient;
const client = agencyClient({ base: values.base, agency: agency.id, privateJwk: agency.privateJwk });
const id = values.id ?? (await client.list('?limit=1')).notifications[0]?.id;
for (const r of await client.replies(id, { replyPrivateJwk: agency.replyPrivateJwk, recipient })) console.log(`${r.id}  ${r.sent_at}  “${r.body.text}”`);
