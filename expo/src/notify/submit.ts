import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';

import type { AgencyFile, Files, RecordId } from '../records/files';
import { recordPDF } from '../records/pdf';
import type { Ask, Wanted } from './directory';
import { b64u, statementOf } from './envelope';

/** One document going to an agency: a record from the wallet, or a file the person picked. */
export type Doc = { want: string; name: string; type: string; bytes: Uint8Array; from: string };

export const hex = (bytes: Uint8Array) => Array.from(sha256(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

/** At most this much in all, because the answer is sealed in one envelope. */
export const MAX_BYTES = 1_000_000;

/** The records in the wallet that can answer a request for a document, in the agency's order. */
export function offered(want: Wanted, files: Files): { id: RecordId; file: AgencyFile }[] {
  return (want.from ?? []).flatMap((id) => (files[id as RecordId] ? [{ id: id as RecordId, file: files[id as RecordId]! }] : []));
}

export async function fromRecord(want: Wanted, id: RecordId, file: AgencyFile): Promise<Doc> {
  const bytes = await recordPDF(id, file);
  return { want: want.id, name: `${file.short}-${file.title}.pdf`.toLowerCase().replace(/[^a-z0-9.]+/g, '-'), type: 'application/pdf', bytes, from: `${file.agency}, ${file.title}` };
}

/**
 * What goes back sealed: the person's answer, each document whole, and the signature over the statement and every
 * document's hash. The agency checks the signature against the phone's key and each hash against what it received.
 */
export function submission({ ask, docs, signature, signedAt, signer }: { ask: Ask; docs: Doc[]; signature: Uint8Array; signedAt: string; signer: string }) {
  return {
    text: `Sent ${docs.length} ${docs.length === 1 ? 'document' : 'documents'} and signed`,
    documents: docs.map((d) => ({ for: d.want, name: d.name, type: d.type, from: d.from, sha256: hex(d.bytes), data: b64u(d.bytes) })),
    signature: { statement: ask.statement, signed_at: signedAt, method: 'Face ID on this phone, with the key this phone enrolled', key: signer, sig: b64u(signature) },
  };
}

/** The phone's signature over the statement and every document's hash, as `checkSigned` in the service's client checks it. */
export function signAnswer({ ask, docs, agency, recipient, notice, signedAt, privateKey }: { ask: Ask; docs: Doc[]; agency: string; recipient: string; notice: string; signedAt: string; privateKey: Uint8Array }) {
  const about = statementOf({ agency, recipient, notice, statement: ask.statement, documents: docs.map((d) => hex(d.bytes)), signedAt });
  return p256.sign(new TextEncoder().encode(about), privateKey);
}
