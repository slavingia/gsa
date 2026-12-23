import { pages, wire } from '../session';
import { items } from './contract';
import { inbox, set } from './inbox';

const HEADERS = { 'X-Login-App': '1', Accept: 'application/json' };

export async function load(csrf: string | null) {
  if (!wire || !pages || inbox().busy) return;
  set({ busy: true, problem: null });
  try {
    const answer = await wire({ url: `${pages.origin}/api/internal/app/notices`, method: 'GET', headers: HEADERS, redirect: 'refuse' });
    if (answer.status === 401) return set({ busy: false, problem: 'signed_out', list: null });
    const read = answer.status === 200 ? items(JSON.parse(answer.body)) : null;
    if (!read) return set({ busy: false, problem: 'network' });
    set({ busy: false, list: read.items });
    if (read.unread) wire({ url: `${pages.origin}/api/internal/app/notices/seen`, method: 'POST', headers: { ...HEADERS, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) }, json: {}, redirect: 'refuse' }).catch(() => {});
  } catch {
    set({ busy: false, problem: 'network' });
  }
}
