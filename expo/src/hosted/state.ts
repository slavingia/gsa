// Kept apart from mine.ts so the store can start with it.
import type { Envelope } from '../notify/envelope';
import type { Me, Parcel, Word } from './form';
import type { AgencyId, Attached } from './typed';
import type { Answers, Language } from './types';

export type Hosted = {
  me: Me | null;
  sent: { id: string; at: number; week: string } | null;
  /** Sealed parcels waiting for the state to pick up. Once it has, America keeps none of it. */
  carrying: Parcel[];
  /** The last thing that came back, still sealed until the person opens it. */
  arrived: Envelope | null;
  question: Extract<Word, { kind: 'question' }> | null;
  replied: string | null;
  decision: Extract<Word, { kind: 'decision' }> | null;
};
export const NOTHING: Hosted = { me: null, sent: null, carrying: [], arrived: null, question: null, replied: null, decision: null };

/** Documents picked for a form, by their SHA-256. */
export type Files = Record<string, Omit<Attached, 'path'>>;
/** A form an agency published as a type and this person opened, and what became of it. */
export type Posted = {
  agency: AgencyId;
  /** The type, as the agency wrote it. */
  source: string;
  /** The answers so far, so a long form can be closed and opened again. Gone once it is sent. */
  draft: { answers: Answers; files: Files; language: Language | null } | null;
  /** Once sent: the sealed record until the agency has it, and then nothing but that it went. */
  sent: { id: string; at: number; parcel: Parcel | null } | null;
};
