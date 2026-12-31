// Kept apart from mine.ts so the store can start with it.
import type { Envelope } from '../notify/envelope';
import type { Me, Parcel, Word } from './form';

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
