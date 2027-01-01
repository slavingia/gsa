/** Which form a link opened, and whether someone who left it to sign in is on their way back. Never put in a route's address. */
const LINK = /^https?:\/\/[^/\s]+\/forms\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?(?:[?#].*)?$/i;

/** The form's ID in a link. Only the ID is used: the form is always asked of this build's own server. */
export const formIn = (text: string): string | null => LINK.exec(text.trim())?.[1].toLowerCase() ?? null;

type Route = '/form' | '/forms';

/** Long enough to sign in and verify, and not so long that it turns up as a surprise. */
const PATIENCE = 30 * 60_000;

let form: string | null = null;
let back: { route: Route; until: number } | null = null;
const listeners = new Set<() => void>();

export const holdForm = (id: string | null) => {
  form = id;
  listeners.forEach((listener) => listener());
};

export const heldForm = () => form;

/** A link can be tapped while another form is open. */
export const onHeld = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Set when a screen here sends someone off to sign in or to finish a step, and used once. */
export const comeBackTo = (route: Route, now = Date.now()) => {
  back = { route, until: now + PATIENCE };
};

/** Whether someone is off doing that now. */
export const away = (now = Date.now()) => !!back && back.until > now;

export const wayBack = (now = Date.now()): Route | null => {
  const way = back && back.until > now ? back.route : null;
  back = null;
  return way;
};
