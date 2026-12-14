// A browser has no way to be a Bluetooth central for a wallet (Web Bluetooth cannot reach these services in Safari at
// all), so here the reader reaches only the stand-in holder, through the same session code a phone uses.
import type { Engagement } from './engagement';
import { standInFor } from './holder';
import type { Transport } from './session';

export async function bleAvailable(): Promise<boolean> {
  return false;
}

export async function connectBle(engagement: Engagement): Promise<Transport> {
  const standIn = standInFor(engagement);
  if (!standIn) throw new Error('A browser can read only the sample ID.');
  // A short wait, as finding a phone over Bluetooth would take, so the steps can be seen.
  await new Promise((r) => setTimeout(r, 600));
  return standIn.connect();
}
