import { b64u, unb64u, type Jwk } from '../../notify/envelope';
import type { Letter } from './client';
import type { Kept, Keys } from './seal';

/** Somewhere to keep a few words by name: the phone's keychain for keys, a file for what is sealed anyway. */
export type Store = { get(name: string): Promise<string | null>; set(name: string, value: string): Promise<void>; drop(name: string): Promise<void> };

/** The server forgets who sent a form after a year. Past that there is nothing left to open. */
const KEEP_DAYS = 400;
const INDEX = 'forms';
const keysAt = (id: string) => `form.${id}`;
const lettersAt = (id: string) => `letters.${id}`;

type Flat = { privateKey: string; jwk: Jwk };
const flat = ({ privateKey, jwk }: Keys): Flat => ({ privateKey: b64u(privateKey), jwk });
const whole = ({ privateKey, jwk }: Flat): Keys => ({ privateKey: unb64u(privateKey), jwk });

async function parsed<T>(store: Store, name: string, otherwise: T): Promise<T> {
  try {
    return (JSON.parse((await store.get(name)) ?? 'null') as T | null) ?? otherwise;
  } catch {
    return otherwise;
  }
}

/** What this phone keeps about the forms sent from it. Letters stay sealed here and are opened each time they are read. */
export function mine(keys: Store, letters: Store) {
  const forget = async (id: string) => {
    await keys.drop(keysAt(id));
    await letters.drop(lettersAt(id));
    await letters.set(INDEX, JSON.stringify((await parsed<[string, string][]>(letters, INDEX, [])).filter(([other]) => other !== id)));
  };
  return {
    forget,
    /** Kept before the form is sent: if the app stops between the two, what the agency writes can still be read. */
    async keep(kept: Kept, now = Date.now()) {
      await keys.set(keysAt(kept.id), JSON.stringify({ ...kept, open: flat(kept.open), sign: flat(kept.sign) }));
      const index = await parsed<[string, string][]>(letters, INDEX, []);
      for (const [id, at] of index) if (now - Date.parse(at) > KEEP_DAYS * 864e5) await forget(id);
      await letters.set(INDEX, JSON.stringify([...(await parsed<[string, string][]>(letters, INDEX, [])).filter(([id]) => id !== kept.id), [kept.id, kept.at]]));
    },
    async find(id: string): Promise<Kept | null> {
      const found = await parsed<(Omit<Kept, 'open' | 'sign'> & { open: Flat; sign: Flat }) | null>(keys, keysAt(id), null);
      return found && { ...found, open: whole(found.open), sign: whole(found.sign) };
    },
    thread: (id: string) => parsed<Letter[]>(letters, lettersAt(id), []),
    async add(id: string, letter: Letter) {
      const had = await parsed<Letter[]>(letters, lettersAt(id), []);
      if (!had.some((l) => l.id === letter.id)) await letters.set(lettersAt(id), JSON.stringify([...had, letter]));
    },
  };
}

export type Mine = ReturnType<typeof mine>;
