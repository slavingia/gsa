import { File, Paths } from 'expo-file-system';

import { REPORT } from './diagnostics';

export type Alerts = { token: string | null; kinds: string[]; previews: boolean };

export type Kept = { email: string | null; keys: string[]; attestation: string | null; alerts: Alerts | null };

export const EMPTY: Kept = { email: null, keys: [], attestation: null, alerts: null };

const file = () => new File(Paths.document, 'login-device.json');

export async function load(): Promise<Kept> {
  try {
    const saved = file();
    if (!saved.exists) return EMPTY;
    return { ...EMPTY, ...JSON.parse(await saved.text()) };
  } catch {
    return EMPTY;
  }
}

export function save(kept: Kept) {
  try {
    const saved = file();
    if (!saved.exists) saved.create({ intermediates: true });
    saved.write(JSON.stringify(kept));
  } catch {
    return;
  }
}

export function saveReport(report: unknown) {
  try {
    const saved = new File(Paths.document, REPORT);
    if (!saved.exists) saved.create({ intermediates: true });
    saved.write(JSON.stringify(report, null, 2));
  } catch {
    return;
  }
}
