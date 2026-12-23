import { root } from './channel';
import type { AgencyId } from './facts';

const KEY = 'login-sample-agency-apps';
const NAMES: AgencyId[] = ['irs', 'va', 'ssa'];

function allowed(address: string | null) {
  try {
    const url = new URL(address ?? '');
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    return (url.protocol === 'https:' || (url.protocol === 'http:' && local)) && !url.search && !url.hash && address!.length <= 120 ? url.href : null;
  } catch {
    return null;
  }
}

function read(): Partial<Record<AgencyId, string>> {
  if (typeof location === 'undefined' || typeof sessionStorage === 'undefined') return {};
  try {
    const saved: Partial<Record<AgencyId, string>> = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    const query = new URLSearchParams(location.search);
    const found: Partial<Record<AgencyId, string>> = {};
    for (const agency of NAMES) {
      const address = allowed(query.get(agency + '-app') ?? saved[agency] ?? null);
      if (address) found[agency] = address;
    }
    if (Object.keys(found).length) sessionStorage.setItem(KEY, JSON.stringify(found));
    return found;
  } catch {
    return {};
  }
}

const APPS = read();

export const agencyApp = (agency: AgencyId) => APPS[agency] ?? null;
export const ownAddress = () => root().href;
