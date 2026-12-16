import { b64u, importBoxKey, open, openFile, replyContext, roomContext, seal, sealFile, signNote } from './envelope.mjs';
import { makeNote, readEntry } from './statement.mjs';

const text = new TextEncoder();

export async function assertion({ agency, privateJwk, audience = 'login-notify', now = Date.now() }) {
  const key = await globalThis.crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(text.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const claims = b64u(text.encode(JSON.stringify({ iss: agency, sub: agency, aud: audience, exp: Math.floor(now / 1000) + 120, jti: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))) })));
  const signature = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(signature)}`;
}

export function agencyClient({ base, agency, privateJwk, boxPrivateJwk, audience, fetcher = fetch }) {
  const me = `agency:${agency}`;
  const bytes = async (method, path, body) => {
    const response = await fetcher(new URL(path, base), { method, headers: { authorization: `Bearer ${await assertion({ agency, privateJwk, audience })}`, ...(body ? { 'content-type': 'application/octet-stream' } : {}) }, body });
    if (!response.ok) throw Object.assign(new Error('refused'), { status: response.status, code: (await response.json().catch(() => ({}))).error });
    return body ? response.json() : new Uint8Array(await response.arrayBuffer());
  };
  const keysIn = (room) => (who) => (who.startsWith('agency:') ? room.agencies.find((a) => `agency:${a.id}` === who)?.key : room.devices.find((d) => `person:${d.id}` === who)?.signing_key) ?? null;
  const call = async (method, path, body, headers = {}) => {
    const response = await fetcher(new URL(path, base), {
      method,
      headers: { authorization: `Bearer ${await assertion({ agency, privateJwk, audience })}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const answer = await response.json();
    if (!response.ok) throw Object.assign(new Error(answer.message ?? answer.error), { status: response.status, code: answer.error, answer });
    return answer;
  };
  return {
    keys: (recipient) => call('GET', `/v1/recipients/${recipient}/keys`),
    async send({ recipient, template, category, body, thread, sendAt, expiresAt, reference, idempotencyKey = globalThis.crypto.randomUUID() }) {
      const { devices } = await call('GET', `/v1/recipients/${recipient}/keys`);
      const envelopes = {};
      for (const device of devices) {
        envelopes[device.id] = await seal({ body, context: { agency, recipient, category, template, device: device.id, thread }, deviceJwk: device.key, signingJwk: privateJwk });
      }
      return call('POST', '/v1/notifications', { recipient, template, thread, envelopes, send_at: sendAt, expires_at: expiresAt, reference }, { 'idempotency-key': idempotencyKey });
    },
    status: (id) => call('GET', `/v1/notifications/${id}`),
    cancel: (id) => call('DELETE', `/v1/notifications/${id}`),
    list: (query = '') => call('GET', `/v1/notifications${query}`),
    openThread: ({ recipient, reference, idempotencyKey = globalThis.crypto.randomUUID() }) => call('POST', '/v1/threads', { recipient, reference }, { 'idempotency-key': idempotencyKey }),
    thread: (id) => call('GET', `/v1/threads/${id}`),
    threads: (query = '') => call('GET', `/v1/threads${query}`),
    close: (id) => call('POST', `/v1/threads/${id}/close`),
    waiting: (thread) => call('GET', `/v1/replies${thread ? `?thread=${thread}` : ''}`),
    async read(reply) {
      const context = replyContext({ agency, recipient: reply.recipient, device: reply.device, thread: reply.thread });
      const body = await open({ envelope: reply.envelope, context, privateKey: await importBoxKey(boxPrivateJwk), agencyJwk: reply.signing_key });
      await call('POST', `/v1/replies/${reply.id}/ack`);
      return body;
    },
    rooms: () => call('GET', '/v1/rooms'),
    room: (id, after = 0) => call('GET', `/v1/rooms/${id}?after=${after}`),
    async readRoom(id, after = 0) {
      const room = await call('GET', `/v1/rooms/${id}?after=${after}`);
      const privateKey = await importBoxKey(boxPrivateJwk);
      const notes = [];
      for (const entry of room.entries) {
        if (entry.type !== 'note') continue;
        const signed = await readEntry({ room: id, entry, me, privateKey, keyOf: keysIn(room) }).catch(() => null);
        notes.push({ seq: entry.seq, from: entry.from, via: entry.via, signed, refused: !signed });
      }
      return { ...room, notes };
    },
    async say(id, { hold = false, blob, ...content }) {
      const room = await call('GET', `/v1/rooms/${id}?after=999999`);
      const signed = await signNote(makeNote({ room: id, from: me, ...content }), privateJwk);
      const to = [...room.devices.map((d) => [`person:${d.id}`, d.key]), ...(hold ? [] : room.agencies.filter((a) => a.id !== agency).map((a) => [`agency:${a.id}`, a.box]))];
      const envelopes = {};
      for (const [key, jwk] of to) envelopes[key] = await seal({ body: signed, context: roomContext({ room: id, to: key, from: me }), deviceJwk: jwk, signingJwk: privateJwk });
      return { ...(await call('POST', `/v1/rooms/${id}/notes`, { envelopes, hold, blob })), signed };
    },
    async sendFile(id, { name, type, data, hold = false, ...content }) {
      const sealed = await sealFile(data);
      const { blob } = await bytes('POST', `/v1/rooms/${id}/files`, sealed.ct);
      return this.say(id, { kind: 'file', hold, blob, file: { name, type, size: sealed.size, sha256: sealed.sha256, blob, lock: sealed.lock }, ...content });
    },
    async fetchFile(id, file) {
      return openFile(file, await bytes('GET', `/v1/rooms/${id}/files/${file.blob}`));
    },
    async leaveRoom(id, op = 'leave') {
      return call('POST', `/v1/rooms/${id}/leave`, { change: await signNote(makeNote({ room: id, from: me, kind: 'members', op: op === 'decline' ? 'decline' : 'leave', agency }), privateJwk) });
    },
    webhook: (url) => call('PUT', '/v1/webhook', { url }),
    reports: () => call('GET', '/v1/reports'),
    audit: () => call('GET', '/v1/audit'),
  };
}
