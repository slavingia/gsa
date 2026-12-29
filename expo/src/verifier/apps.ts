import { root } from './channel';
import type { AgencyId } from './facts';

const KEY = 'login-sample-agency-apps';
const NAMES: AgencyId[] = ['irs', 'va', 'ssa'];

// Another app on this phone, by its own scheme and name and nothing after them (`irs://agency/`).
const OWN_SCHEME = /^[a-z][a-z0-9+.-]{0,30}:\/\/[a-z0-9-]{1,40}\/$/;
const NOT_AN_APP = /^(https?|javascript|data|file|blob|about|ws|wss):/;

function allowed(address: string | null) {
  if (address && OWN_SCHEME.test(address) && !NOT_AN_APP.test(address)) return address;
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

/** A native build is given the IRS app's address when it is built (`EXPO_PUBLIC_IRS_APP=irs://agency/`). */
function built(): Partial<Record<AgencyId, string>> {
  const address = allowed(process.env.EXPO_PUBLIC_IRS_APP ?? null);
  return address ? { irs: address } : {};
}

const native = typeof document === 'undefined';
const APPS = native ? built() : read();

/** Where an agency's app sends its answer back to America's native build: `#back=` lands on the checklist. */
export const NATIVE_ADDRESS = 'america-concept://checklist';

export const agencyApp = (agency: AgencyId) => APPS[agency] ?? null;
export const ownAddress = () => (native ? NATIVE_ADDRESS : root().href);
