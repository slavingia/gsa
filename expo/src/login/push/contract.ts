export const VERSION = 1;

export const KINDS = ['sign_in', 'account_change'] as const;

export type Kind = (typeof KINDS)[number];

export type Notice = { kind: Kind | 'other'; id: string };

export type Item = { id: string; kind: Kind | 'other'; at: string; text: string };

const ID = /^[A-Za-z0-9_-]{8,64}$/;

const known = (kind: unknown): Kind | 'other' => (KINDS.includes(kind as Kind) ? (kind as Kind) : 'other');

function envelope(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== 'object') return null;
  let inner: unknown = (payload as Record<string, unknown>).login;
  if (typeof inner === 'string') {
    try {
      inner = JSON.parse(inner);
    } catch {
      return null;
    }
  }
  return inner && typeof inner === 'object' && !Array.isArray(inner) ? (inner as Record<string, unknown>) : null;
}

export function parse(payload: unknown): Notice | null {
  const inner = envelope(payload);
  if (!inner || Number(inner.v) !== VERSION || typeof inner.kind !== 'string' || typeof inner.id !== 'string' || !ID.test(inner.id)) return null;
  return { kind: known(inner.kind), id: inner.id };
}

export const pathOf = (notice: Notice) => `/notice/${notice.kind}/${notice.id}`;

export function noticeIn(path: string): Notice | null {
  const found = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/]*)?\/notice\/([a-z_]{2,32})\/([A-Za-z0-9_-]{8,64})(?:[?#]|$)/.exec(path);
  return found ? { kind: known(found[1]), id: found[2] } : null;
}

export function items(body: unknown): { items: Item[]; unread: number } | null {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { notices?: unknown }).notices)) return null;
  const said = body as { notices: unknown[]; unread?: unknown };
  const list: Item[] = [];
  for (const one of said.notices.slice(0, 50)) {
    if (!one || typeof one !== 'object') continue;
    const { id, kind, at, text } = one as Record<string, unknown>;
    if (typeof id !== 'string' || !ID.test(id) || typeof at !== 'string' || typeof text !== 'string' || !text.trim()) continue;
    list.push({ id, kind: known(kind), at, text: text.slice(0, 200) });
  }
  return { items: list, unread: typeof said.unread === 'number' && said.unread > 0 ? Math.floor(said.unread) : 0 };
}

export type Choice = { kinds: Kind[]; previews: boolean };

export const DEFAULT: Choice = { kinds: [...KINDS], previews: false };

export const chosen = (value: unknown): Choice => {
  const said = (value ?? {}) as { kinds?: unknown; previews?: unknown };
  return { kinds: Array.isArray(said.kinds) ? KINDS.filter((kind) => (said.kinds as unknown[]).includes(kind)) : [...KINDS], previews: said.previews === true };
};
