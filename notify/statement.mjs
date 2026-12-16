import { STATEMENTS } from './directory.mjs';
import { b64u, digest, noteDigest, open, roomContext, verifyNote } from './envelope.mjs';

export const KINDS = ['text', 'statement', 'file'];

export function makeNote({ room, from, kind, now = Date.now(), ...rest }) {
  return { v: 1, room, id: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))), kind, from, at: new Date(now).toISOString(), ...rest };
}

export function statementProblems(note, { now = Date.now(), members } = {}) {
  const kind = STATEMENTS[note.statement];
  if (!kind) return ['It names no known kind of statement'];
  const problems = [];
  for (const [field, pattern] of Object.entries(kind.fields)) if (typeof note.fields?.[field] !== 'string' || !pattern.test(note.fields[field])) problems.push(`Its ${field} is missing or malformed`);
  for (const field of Object.keys(note.fields ?? {})) if (!(field in kind.fields)) problems.push(`It carries a field this kind of statement does not have: ${field}`);
  if (!note.from.startsWith('agency:')) problems.push('A statement is made by an agency');
  if (!problems.length && Date.parse(`${note.fields.expires}T23:59:59Z`) < now) problems.push(`It expired on ${note.fields.expires}`);
  if (!problems.length && members && !members.includes(note.fields.for)) problems.push(`It is addressed to ${note.fields.for}, which is not in this conversation`);
  return problems;
}

export async function check(signedNote, { signers, file, now = Date.now(), members } = {}) {
  const note = signedNote?.note;
  const problems = [];
  if (!note || note.v !== 1 || typeof note.from !== 'string' || typeof note.room !== 'string' || !KINDS.concat('members').includes(note.kind)) return { ok: false, problems: ['This is not a signed message'] };
  const signer = await signers(note.from);
  if (!signer) problems.push(`No key is known for ${note.from}`);
  else if (!(await verifyNote(signedNote, signer.key))) problems.push(`The signature is not ${signer.name}’s for these exact words`);
  if (note.kind === 'statement') problems.push(...statementProblems(note, { now, members }));
  if (file !== undefined) {
    if (note.kind !== 'file') problems.push('The message does not carry a file');
    else if (file.byteLength !== note.file.size || (await digest(file)) !== note.file.sha256) problems.push('The file is not the one that was signed: its contents differ');
  }
  return { ok: !problems.length, problems, signer: signer?.name ?? null, from: note.from, at: note.at, room: note.room, kind: note.kind, digest: await noteDigest(signedNote) };
}

export async function readEntry({ room, entry, me, privateKey, keyOf }) {
  const outer = entry.via ?? entry.from;
  const outerKey = await keyOf(outer);
  const innerKey = await keyOf(entry.from);
  if (!outerKey || !innerKey) throw new Error('No key is known for the sender');
  const signedNote = await open({ envelope: entry.envelope, context: roomContext({ room, to: me, from: outer }), privateKey, agencyJwk: outerKey });
  if (signedNote?.note?.room !== room || signedNote.note.from !== entry.from || !(await verifyNote(signedNote, innerKey))) throw new Error('The sender’s signature does not match');
  return signedNote;
}

export const quoteOf = async (signedNote) => ({ digest: await noteDigest(signedNote), from: signedNote.note.from, at: signedNote.note.at });
