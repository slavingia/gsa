import { File, Paths } from 'expo-file-system';

import { NATIVE_PUSH } from '../notify/native';
import type { Picked } from './messages';

export const canPick = NATIVE_PUSH;
export const canDeliver = NATIVE_PUSH;

export async function pick(): Promise<Picked | null> {
  if (!canPick) return null;
  try {
    const Picker = await import('expo-document-picker');
    const chosen = await Picker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    const asset = chosen.canceled ? null : chosen.assets[0];
    if (!asset) return null;
    const bytes = await new File(asset.uri).bytes();
    return { name: asset.name, type: asset.mimeType ?? 'application/octet-stream', bytes: new Uint8Array(bytes) };
  } catch {
    return null;
  }
}

export async function deliver(picked: Picked) {
  if (!canDeliver) return false;
  try {
    const Sharing = await import('expo-sharing');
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
