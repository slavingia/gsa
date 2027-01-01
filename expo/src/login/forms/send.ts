import { ServerError } from '../wire';
import type { FormsClient, Published, Sent, Started } from './client';
import type { Mine } from './mine';
import { proves } from './receipt';
import { openLetter, packReply, newId, thumbprint, type Kept, type Parcel, type Word } from './seal';

/** The server wants it started again: the agency changed its keys, the person's verification changed, or a day went by. */
const AGAIN = ['keys_changed', 'identity_changed', 'start_expired'];

export type Delivered = { sent: Sent; proven: boolean } | { started: Started; /** Whether the person's details are the ones they looked over. */ same: boolean };

/**
 * Sends what was sealed. When the server wants a fresh start, it makes one, and the caller seals the same answers again:
 * the person is asked only if what Login.gov says about them is no longer what they looked over.
 */
export async function deliver(client: FormsClient, mine: Mine, form: Published, started: Started, parcel: Parcel): Promise<Delivered> {
  try {
    const sent = await client.send(started.id, parcel.device, parcel.envelopes);
    // The receipt is checked against keys fetched apart from it. Not getting them doesn't undo the sending.
    const keys = await client.jwks().catch(() => []);
    return { sent, proven: proves(sent, { origin: client.origin, started, device: thumbprint(parcel.device), envelopes: parcel.envelopes, keys }) };
  } catch (problem) {
    if (!(problem instanceof ServerError) || !AGAIN.includes(problem.code)) throw problem;
    await mine.forget(started.id);
    const fresh = await client.start(form, form.prefill);
    return { started: fresh, same: JSON.stringify(fresh.prefill) === JSON.stringify(started.prefill) };
  }
}

export type Said = { id: string; at: string; mine: boolean; /** Null when it didn't open: it may not be from the agency. */ word: Word | null };

/**
 * Takes in what the agency wrote and gives the whole thread, opened. Each letter is saved here, still sealed, before the
 * server is told to let go of its copy.
 */
export async function readThread(client: FormsClient, mine: Mine, kept: Kept): Promise<{ said: Said[]; keys: Awaited<ReturnType<FormsClient['letters']>>['keys'] }> {
  const { keys, letters } = await client.letters(kept.id);
  for (const letter of letters) {
    await mine.add(kept.id, letter);
    await client.have(kept.id, letter.id).catch(() => {});
  }
  const said: Said[] = [];
  for (const letter of await mine.thread(kept.id)) {
    const word = await openLetter(kept, letter).catch(() => null);
    said.push({ id: letter.id, at: letter.at, mine: letter.signedBy === kept.id, word });
  }
  return { said: said.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), keys };
}

export async function reply(client: FormsClient, mine: Mine, kept: Kept, keys: Parameters<typeof packReply>[1], about: string, text: string, now = Date.now()) {
  const { envelopes, copy } = await packReply(kept, keys, newId(), about, text);
  await client.answer(kept.id, copy.id, envelopes);
  await mine.add(kept.id, { ...copy, at: new Date(now).toISOString() });
}
