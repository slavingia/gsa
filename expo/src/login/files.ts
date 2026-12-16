import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Picked } from './messages';

export const canPick = false;

export async function pick(): Promise<Picked | null> {
  return null;
}

export async function deliver(picked: Picked) {
  try {
    const file = new File(Paths.cache, picked.name.replace(/[^\w.-]/g, '_'));
    if (file.exists) file.delete();
    file.create();
    file.write(picked.bytes);
    await Sharing.shareAsync(file.uri, { mimeType: picked.type });
    return true;
  } catch {
    return false;
  }
}
