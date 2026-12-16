import assert from 'node:assert/strict';
import test from 'node:test';

import { makeBoxKey, makeSigningKey, open, replyContext, seal, type Envelope, type Jwk } from '../notify/envelope';
import { messenger, threadsOf, usable, wordsOf, type Call } from './messages';

async function office() {
  const [signer, box] = [await makeSigningKey(), await makeBoxKey()];
  const state = { device: null as Jwk | null, pen: null as Jwk | null, inbox: [] as object[], replies: [] as Envelope[], threads: [{ id: 'thr_1', state: 'open', replies: [] as { id: string; state: string }[] }], gone: false, account: '' };
  const say = async (id: string, body: unknown, spoil = false) => {
    const context = { agency: 'ex', recipient: 'sub-1', category: 'status', template: 'question', device: 'dev_1', thread: 'thr_1' };
    const envelope = await seal({ body, context, deviceJwk: state.device!, signingJwk: signer.privateJwk });
    state.inbox.push({ id, agency: 'ex', recipient: 'sub-1', category: 'status', template: 'question', thread: 'thr_1', title: 'A question for you', sent_at: '2026-12-16T10:00:00Z', envelope: spoil ? { ...envelope, sig: envelope.sig.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')) } : envelope });
  };
  const call: Call = async (url, init) => {
    const path = new URL(url).pathname;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    const answer = (json: unknown, ok = true) => ({ ok, json: async () => json, arrayBuffer: async () => new ArrayBuffer(0) });
    if (path === '/v1/directory') return answer({ agencies: [{ id: 'ex', name: 'Example Office', domains: ['example.gov'], key: signer.jwk, box: box.jwk }] });
    if (path === '/v1/devices') {
      Object.assign(state, { device: body.key, pen: body.signing_key, account: body.account });
      return answer({ device_id: 'dev_1', token: 'secret' });
    }
    if (init.headers.authorization !== 'Bearer secret') return answer({}, false);
    if (path === '/v1/device/inbox') return answer({ notifications: state.inbox });
    if (path === '/v1/device/threads') return answer({ threads: state.threads });
    if (path === '/v1/device/threads/thr_1/replies') {
      state.replies.push(body.envelope);
      state.threads[0].replies.push({ id: 'rpl_1', state: 'waiting' });
      return answer({ id: 'rpl_1' });
    }
    if (path === '/v1/device' && init.method === 'DELETE') state.gone = true;
    return answer({});
  };
  return { call, say, state, box };
}

test('a sealed message is opened on the phone, its signature checked, and a reply goes back sealed to the sender', async () => {
  const { call, say, state, box } = await office();
  const mail = messenger(call, true);
  await mail.join({ service: 'http://127.0.0.1:8793', account: 'token-from-the-sign-in-server' });
  assert.equal(mail.now().status, 'on');
  assert.equal(state.account, 'token-from-the-sign-in-server');
  await say('ntf_2', { title: 'Forged', text: 'Send your code' }, true);
  await mail.collect();
  assert.deepEqual([mail.now().refused, threadsOf(mail.now().cards)], [1, []]);
  await say('ntf_1', { title: 'One question', text: 'Which address?', choices: ['First St', 'Second St'], action: { label: 'Confirm', url: 'https://example.gov.evil.test/confirm' } });
  await mail.collect();
  const [card] = mail.now().cards;
  assert.equal(mail.now().cards.length, 1);
  assert.equal(mail.now().refused, 1);
  assert.deepEqual([card.from, card.line, card.unread, card.words.title, card.words.choices.length, card.words.link, card.words.dropped], ['Example Office', 'A question for you', true, 'One question', 2, null, 'example.gov.evil.test']);
  let [thread] = threadsOf(mail.now().cards);
  assert.deepEqual([thread.from, thread.last, thread.unread, thread.open?.id], ['Example Office', 'One question', 1, 'ntf_1']);
  mail.seen('ex');
  assert.equal(threadsOf(mail.now().cards)[0].unread, 0);
  await mail.collect();
  assert.equal(mail.now().cards.length, 1);
  assert.equal(mail.now().refused, 1);
  await mail.reply('ntf_1', 'First St');
  assert.deepEqual(mail.now().cards[0].replies.map((reply) => [reply.text, reply.state]), [['First St', 'sent']]);
  const read = await open({ envelope: state.replies[0], context: replyContext({ agency: 'ex', recipient: 'sub-1', device: 'dev_1', thread: 'thr_1' }), privateKey: box.privateKey, agencyJwk: state.pen! });
  assert.deepEqual(read, { text: 'First St', n: 1 });
  state.threads[0].replies[0].state = 'received';
  state.threads[0].state = 'closed';
  await mail.collect();
  assert.equal(mail.now().cards[0].replies[0].state, 'received');
  assert.equal(mail.now().cards[0].closed, true);
  [thread] = threadsOf(mail.now().cards);
  assert.deepEqual([thread.last, thread.open], ['First St', null]);
  await mail.reply('ntf_1', 'too late');
  assert.equal(state.replies.length, 1);
  mail.leave();
  assert.deepEqual([mail.now().cards.length, state.gone], [0, false]);
  mail.leave(true);
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual([mail.now().status, mail.now().cards.length, state.gone], ['off', 0, true]);
});

test('a service that is not https is not used, and one that refuses leaves the conversation without messages', async () => {
  assert.equal(usable('http://127.0.0.1:8793', false), null);
  assert.equal(usable('http://127.0.0.1:8793', true), 'http://127.0.0.1:8793');
  assert.equal(usable('http://evil.test', true), null);
  assert.equal(usable('https://notify.example.gov/x', false), 'https://notify.example.gov');
  const mail = messenger(async () => ({ ok: false, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) }), true);
  await mail.join({ service: 'http://127.0.0.1:8793', account: 'a' });
  assert.equal(mail.now().status, 'down');
  const plain = messenger(async () => assert.fail('must not be called'), false);
  await plain.join({ service: 'http://127.0.0.1:8793', account: 'a' });
  assert.equal(plain.now().status, 'off');
});

test('a link in a message is kept only on the sender’s own sites', () => {
  assert.deepEqual(wordsOf({ title: 'T', text: 'X', action: { label: 'See it', url: 'https://www.example.gov/a' } }, ['example.gov']).link, { label: 'See it', address: 'www.example.gov/a' });
  assert.equal(wordsOf({ text: 'X', action: { label: 'See it', url: 'http://example.gov/a' } }, ['example.gov']).dropped, 'example.gov');
  assert.deepEqual(wordsOf(null, []), { title: '', text: '', link: null, choices: [], dropped: null });
});
