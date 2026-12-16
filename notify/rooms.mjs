import { randomBytes } from 'node:crypto';

import { ROOM_LINE, ROOMS } from './directory.mjs';
import { roomContext, signedBy, unb64u, verifyNote } from './envelope.mjs';
import { inQuietHours, Refused } from './service.mjs';

const iso = (ms) => new Date(ms).toISOString();
const agencyKey = (id) => `agency:${id}`;
const deviceKey = (id) => `person:${id}`;

function checkSealed(e) {
  const sized = (s, n) => typeof s === 'string' && unb64u(s).length === n;
  if (!e || e.v !== 1 || !sized(e.epk, 65) || !sized(e.salt, 16) || !sized(e.iv, 12) || !sized(e.sig, 64) || typeof e.ct !== 'string' || e.ct.length < 24 || e.ct.length > ROOMS.sealed) {
    throw new Refused(400, 'bad_envelope', `Each envelope needs v, epk, salt, iv, ct and sig, with at most ${ROOMS.sealed} characters of ciphertext`);
  }
  return { v: 1, epk: e.epk, salt: e.salt, iv: e.iv, ct: e.ct, sig: e.sig };
}

export class Rooms {
  constructor(service) {
    this.service = service;
    this.rooms = new Map();
  }

  get now() {
    return this.service.now();
  }

  facts(room) {
    return { room: room.id };
  }

  devices(room) {
    return [...this.service.devices.values()].filter((d) => d.account === room.account && d.signing);
  }

  members(room) {
    return {
      agencies: [...room.agencies].map(([id, joined]) => {
        const agency = this.service.agencies.get(id);
        return { id, name: agency.name, domains: agency.domains, key: agency.key, box: agency.box, since: joined.seq };
      }),
      devices: this.devices(room).map((d) => ({ id: d.id, key: d.key, signing_key: d.signing })),
    };
  }

  async change(room, signedNote, { from, signer, ops }) {
    const note = signedNote?.note;
    if (!note || note.v !== 1 || note.kind !== 'members' || note.room !== room || note.from !== from || !ops.includes(note.op)) throw new Refused(400, 'bad_change', 'A change of members is a signed note of kind members, naming this conversation, its signer and what changes');
    if (typeof note.id !== 'string' || note.id.length < 16 || Math.abs(Date.parse(note.at) - this.now) > 600000) throw new Refused(400, 'bad_change', 'A change of members needs an id and the current time');
    if (!(await verifyNote(signedNote, signer))) throw new Refused(400, 'bad_signature', 'The change is not signed by the one making it');
    return { note, sig: signedNote.sig };
  }

  invitable(room, id) {
    const agency = this.service.agencies.get(id);
    if (!agency?.key || !agency.box) throw new Refused(404, 'unknown_agency', 'No agency that takes part in conversations has this id');
    const known = [...this.service.subs].some(([key, account]) => account === room.account && key.startsWith(`${id}\n`));
    if (!known || this.service.prefsOf(room.account).agencies[id] === false) throw new Refused(409, 'not_reachable', 'This agency cannot be added to your conversations');
    return agency;
  }

  log(room, entry) {
    const kept = { seq: room.log.length + 1, at: this.now, ...entry };
    room.log.push(kept);
    room.touched = this.now;
    return kept;
  }

  async create(device, request) {
    const id = request?.change?.note?.room;
    if (typeof id !== 'string' || !/^room_[A-Za-z0-9_-]{22}$/.test(id) || this.rooms.has(id)) throw new Refused(400, 'bad_room', 'Name the conversation room_ and 22 random characters that are not in use');
    if (!device.signing) throw new Refused(409, 'no_signing_key', 'This phone enrolled without a key to sign with');
    const signed = await this.change(id, request.change, { from: deviceKey(device.id), signer: device.signing, ops: ['create'] });
    const asked = signed.note.agencies;
    if (!Array.isArray(asked) || asked.length < 1 || asked.length > ROOMS.agencies || new Set(asked).size !== asked.length) throw new Refused(400, 'bad_change', `A conversation starts with one to ${ROOMS.agencies} agencies`);
    const room = { id, account: device.account, state: 'open', created: this.now, touched: this.now, agencies: new Map(), log: [], blobs: new Map(), by: new Map() };
    const thread = this.service.threads.get(request.thread);
    if (!thread || thread.account !== device.account || !this.service.reached(thread) || !asked.includes(thread.agency)) throw new Refused(409, 'no_thread', 'A conversation with several agencies starts from a conversation one of them opened with you');
    for (const agency of asked) this.invitable(room, agency);
    if ([...this.rooms.values()].filter((r) => r.account === device.account && r.state === 'open').length >= ROOMS.open) throw new Refused(429, 'too_many_rooms', `One person has at most ${ROOMS.open} open conversations with several agencies`);
    this.rooms.set(id, room);
    const entry = this.log(room, { type: 'members', signed });
    for (const agency of asked) room.agencies.set(agency, { seq: entry.seq });
    this.service.record(`device:${device.id}`, 'room_created', { ...this.facts(room), agencies: asked });
    for (const agency of asked) this.service.tell(this.service.agencies.get(agency), { type: 'room.joined', room: id });
    return this.forDevice(device, room);
  }

  mine(device, id) {
    const room = this.rooms.get(id);
    if (!room || room.account !== device.account) throw new Refused(404, 'not_found', 'No such conversation');
    return room;
  }

  theirs(agency, id) {
    const room = this.rooms.get(id);
    if (!room || !room.agencies.has(agency.id)) throw new Refused(404, 'not_found', 'No conversation you are in has this id');
    return room;
  }

  async setMembers(device, id, request) {
    const room = this.mine(device, id);
    if (room.state !== 'open') throw new Refused(409, 'room_closed', 'This conversation is closed');
    const signed = await this.change(id, request?.change, { from: deviceKey(device.id), signer: device.signing, ops: ['add', 'remove'] });
    const agency = signed.note.agency;
    if (signed.note.op === 'add') {
      if (room.agencies.has(agency)) throw new Refused(409, 'already_member', 'This agency is already in the conversation');
      if (room.agencies.size >= ROOMS.agencies) throw new Refused(409, 'room_full', `A conversation has at most ${ROOMS.agencies} agencies`);
      this.invitable(room, agency);
      const entry = this.log(room, { type: 'members', signed });
      room.agencies.set(agency, { seq: entry.seq });
      this.service.tell(this.service.agencies.get(agency), { type: 'room.joined', room: id });
    } else {
      if (!room.agencies.has(agency)) throw new Refused(404, 'not_member', 'This agency is not in the conversation');
      this.drop(room, agency);
      this.log(room, { type: 'members', signed });
    }
    this.service.record(`device:${device.id}`, `room_${signed.note.op}`, { ...this.facts(room), agency });
    return this.forDevice(device, room);
  }

  drop(room, agency) {
    room.agencies.delete(agency);
    for (const entry of room.log) if (entry.envelopes) delete entry.envelopes[agencyKey(agency)];
  }

  async leave(agency, id, request) {
    const room = this.theirs(agency, id);
    const signed = await this.change(id, request?.change, { from: agencyKey(agency.id), signer: agency.key, ops: ['leave', 'decline'] });
    this.drop(room, agency.id);
    this.log(room, { type: 'members', signed });
    this.service.record(`agency:${agency.id}`, 'room_leave', { ...this.facts(room), agency: agency.id });
    return { ok: true };
  }

  async sealedFor(room, envelopes, { from, signer, allowed, required }) {
    if (!envelopes || typeof envelopes !== 'object' || Array.isArray(envelopes)) throw new Refused(400, 'no_envelopes', 'Send envelopes: one for each member the message is sealed to');
    const missing = required.find((key) => !(key in envelopes));
    if (missing) throw new Refused(400, 'missing_member', `Seal the message to every agency in the conversation. Missing: ${missing}`);
    const kept = {};
    for (const [key, envelope] of Object.entries(envelopes)) {
      if (!allowed.includes(key)) throw new Refused(403, 'not_a_member', `${key} is not in this conversation`);
      const sealed = checkSealed(envelope);
      if (!(await signedBy({ envelope: sealed, context: roomContext({ room: room.id, to: key, from }), signerJwk: signer }).catch(() => false))) throw new Refused(400, 'bad_signature', 'An envelope is not signed by its sender for this conversation and member');
      kept[key] = sealed;
    }
    return kept;
  }

  limit(room, from) {
    const day = Math.floor(this.now / 86400000);
    const used = room.by.get(from);
    const count = used?.day === day ? used.count + 1 : 1;
    if (count > ROOMS.daily) throw new Refused(429, 'quota', `One member sends at most ${ROOMS.daily} messages a day in one conversation`);
    room.by.set(from, { day, count });
  }

  async post(who, id, request) {
    const isAgency = !!who.templates;
    const room = isAgency ? this.theirs(who, id) : this.mine(who, id);
    if (room.state !== 'open') throw new Refused(409, 'room_closed', 'This conversation is closed');
    if (!isAgency && !who.signing) throw new Refused(409, 'no_signing_key', 'This phone enrolled without a key to sign with');
    const from = isAgency ? agencyKey(who.id) : deviceKey(who.id);
    const devices = this.devices(room).map((d) => deviceKey(d.id));
    const agencies = [...room.agencies.keys()].map(agencyKey);
    const held = isAgency && request?.hold === true;
    const envelopes = await this.sealedFor(room, request?.envelopes, {
      from,
      signer: isAgency ? who.key : who.signing,
      allowed: held ? [...devices, from] : [...devices, ...agencies],
      required: held ? [] : agencies.filter((key) => key !== from),
    });
    if (request?.blob !== undefined && room.blobs.get(request.blob)?.by !== from) throw new Refused(400, 'bad_blob', 'Name a file you uploaded to this conversation');
    this.limit(room, from);
    const entry = this.log(room, { type: 'note', from, held, envelopes, via: {}, blob: request?.blob });
    this.service.record(isAgency ? `agency:${who.id}` : `device:${who.id}`, 'room_note', { ...this.facts(room), seq: entry.seq, held, bytes: Object.values(envelopes).reduce((sum, e) => sum + e.ct.length, 0) });
    for (const agency of room.agencies.keys()) if (envelopes[agencyKey(agency)] && agencyKey(agency) !== from) this.service.tell(this.service.agencies.get(agency), { type: 'room.note', room: id, seq: entry.seq });
    if (isAgency) await this.announce(room, who, entry);
    return { seq: entry.seq, at: iso(entry.at), held };
  }

  async announce(room, agency, entry) {
    const prefs = this.service.prefsOf(room.account);
    if (prefs.categories.general === false || prefs.muted[agency.id] === true || inQuietHours(prefs.quiet, this.service.now())) return;
    for (const device of this.devices(room)) {
      if (!device.push || !entry.envelopes[deviceKey(device.id)]) continue;
      const lock = { id: `${room.id}.${entry.seq}`, from: prefs.names ? agency.name : 'Login.gov', text: prefs.names ? ROOM_LINE[device.language] ?? ROOM_LINE.en : device.language === 'es' ? 'Tiene un mensaje nuevo' : 'You have a new message', category: 'general' };
      const result = await this.service.push(device, lock, { expiresAt: this.service.now() + 86400000 }).catch(() => ({ ok: false }));
      if (result.gone) device.push = null;
      this.service.record('service', result.ok ? 'pushed' : result.gone ? 'push_gone' : 'push_failed', { ...this.facts(room), seq: entry.seq, channel: device.push?.kind ?? 'none' });
    }
  }

  async share(device, id, seq, request) {
    const room = this.mine(device, id);
    const entry = room.log[Number(seq) - 1];
    if (!entry || entry.type !== 'note') throw new Refused(404, 'not_found', 'No such message');
    const from = deviceKey(device.id);
    const lacking = [...room.agencies.keys()].map(agencyKey).filter((key) => !entry.envelopes[key] && key !== entry.from);
    const envelopes = await this.sealedFor(room, request?.envelopes, { from, signer: device.signing, allowed: lacking, required: [] });
    for (const [key, envelope] of Object.entries(envelopes)) {
      entry.envelopes[key] = envelope;
      entry.via[key] = from;
      this.service.tell(this.service.agencies.get(key.slice(7)), { type: 'room.note', room: id, seq: entry.seq });
    }
    if (entry.held && Object.keys(envelopes).length) entry.released = this.now;
    this.service.record(`device:${device.id}`, 'room_share', { ...this.facts(room), seq: entry.seq, to: Object.keys(envelopes) });
    return { seq: entry.seq, shared: Object.keys(envelopes) };
  }

  entries(room, key, after = 0, since = 0) {
    const out = [];
    for (const entry of room.log) {
      if (entry.seq <= Number(after) || 0) continue;
      if (entry.type === 'members') {
        if (entry.seq >= since) out.push({ seq: entry.seq, at: iso(entry.at), type: 'members', change: entry.signed });
      } else if (entry.envelopes[key]) {
        out.push({ seq: entry.seq, at: iso(entry.at), type: 'note', from: entry.from, via: entry.via[key], held: entry.held && !entry.released ? true : undefined, sealed_to: Object.keys(entry.envelopes).filter((k) => k.startsWith('agency:')), passed_on: key.startsWith('person:') && Object.keys(entry.via).length ? Object.keys(entry.via) : undefined, blob: entry.blob, envelope: entry.envelopes[key] });
      } else if (key.startsWith('person:')) {
        out.push({ seq: entry.seq, at: iso(entry.at), type: 'note', from: entry.from, sealed_to: Object.keys(entry.envelopes).filter((k) => k.startsWith('agency:')), envelope: null });
      }
    }
    return out;
  }

  forDevice(device, room) {
    return { id: room.id, state: room.state, created_at: iso(room.created), ...this.members(room), last: room.log.length };
  }

  listMine(device) {
    return { rooms: [...this.rooms.values()].filter((r) => r.account === device.account).map((r) => this.forDevice(device, r)) };
  }

  readMine(device, id, { after } = {}) {
    const room = this.mine(device, id);
    return { ...this.forDevice(device, room), entries: this.entries(room, deviceKey(device.id), after) };
  }

  forAgency(agency, room) {
    return { id: room.id, state: room.state, recipient: this.service.sub(agency.id, room.account), since: room.agencies.get(agency.id).seq, ...this.members(room), last: room.log.length };
  }

  listTheirs(agency) {
    return { rooms: [...this.rooms.values()].filter((r) => r.agencies.has(agency.id)).map((r) => this.forAgency(agency, r)) };
  }

  readTheirs(agency, id, { after } = {}) {
    const room = this.theirs(agency, id);
    return { ...this.forAgency(agency, room), entries: this.entries(room, agencyKey(agency.id), after, room.agencies.get(agency.id).seq) };
  }

  putBlob(who, id, bytes) {
    const isAgency = !!who.templates;
    const room = isAgency ? this.theirs(who, id) : this.mine(who, id);
    if (!Buffer.isBuffer(bytes) || bytes.length < 17 || bytes.length > ROOMS.file) throw new Refused(413, 'bad_file', `A file is sealed before it is sent and is at most ${ROOMS.file} bytes sealed`);
    if (room.blobs.size >= ROOMS.files) throw new Refused(429, 'too_many_files', `A conversation holds at most ${ROOMS.files} files`);
    const blob = `blob_${randomBytes(12).toString('base64url')}`;
    room.blobs.set(blob, { bytes, by: isAgency ? agencyKey(who.id) : deviceKey(who.id) });
    this.service.record(isAgency ? `agency:${who.id}` : `device:${who.id}`, 'room_file', { ...this.facts(room), bytes: bytes.length });
    return { blob, bytes: bytes.length };
  }

  getBlob(who, id, blob) {
    const room = who.templates ? this.theirs(who, id) : this.mine(who, id);
    const kept = room.blobs.get(blob);
    if (!kept) throw new Refused(404, 'not_found', 'No such file');
    return kept.bytes;
  }

  forget(device) {
    for (const room of this.rooms.values()) {
      if (room.account === device.account) for (const entry of room.log) if (entry.envelopes) delete entry.envelopes[deviceKey(device.id)];
    }
  }
}
