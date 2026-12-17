export type Kept = { email: string | null; keys: string[]; attestation: string | null };

export const EMPTY: Kept = { email: null, keys: [], attestation: null };

const NAME = 'login-device';

export async function load(): Promise<Kept> {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(NAME) ?? '{}') };
  } catch {
    return EMPTY;
  }
}

export function save(kept: Kept) {
  try {
    localStorage.setItem(NAME, JSON.stringify(kept));
  } catch {
    return;
  }
}

export const REPORT = 'passport-read-result.json';

export function saveReport(report: unknown) {
  try {
    localStorage.setItem(REPORT, JSON.stringify(report));
  } catch {
    return;
  }
}
