import type { Form } from './schema.mjs';
import { acknowledged, makeAgency, receive, schemaDigest, seal, usable, type AgencyKeys, type Receipt, type Signed } from './submission.mjs';

const acted = new Map<string, Promise<AgencyKeys>>();
let count = 0;

function keysFor(id: string) {
  let keys = acted.get(id);
  if (!keys) acted.set(id, (keys = makeAgency()));
  return keys;
}

export async function publish(form: Form, endpoint?: string | null): Promise<Form> {
  if (endpoint) {
    const reply = await fetch(`${endpoint}/forms/${form.id}.json`);
    if (!reply.ok) throw new Error('unreachable');
    const live = (await reply.json()) as Form;
    if (usable({ ...live, submit: { ...live.submit, url: form.submit.url } }).length) throw new Error('refused');
    if ((await schemaDigest(live)) !== (await schemaDigest(form))) throw new Error('changed');
    return live;
  }
  const keys = await keysFor(form.id);
  return { ...form, submit: { ...form.submit, key: keys.key, receipt: keys.receipt } };
}

export async function deliver(form: Form, signed: Signed, endpoint?: string | null): Promise<Receipt> {
  const envelope = await seal(form, signed);
  let receipt: Receipt;
  if (endpoint) {
    const reply = await fetch(form.submit.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(envelope) });
    if (!reply.ok) throw new Error('refused');
    receipt = (await reply.json()) as Receipt;
  } else {
    const number = `${form.agency.id.slice(0, 3).toUpperCase()}-${String(4100 + ++count)}`;
    receipt = (await receive({ form, envelope, agency: await keysFor(form.id), number })).receipt;
  }
  if (!(await acknowledged({ form, signed, receipt }))) throw new Error('unsigned');
  return receipt;
}
