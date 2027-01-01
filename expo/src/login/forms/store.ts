import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import type { Store } from './mine';

/**
 * The keychain, for this phone only: never in a backup and never on another device. It doesn't use the keychain's own
 * Face ID lock, because that throws a key away when someone sets Face ID up again, and with it every message still to
 * come. The screens ask for Face ID before they show one (../push/unlock.ts).
 */
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY, keychainService: 'login-forms' };

export const secrets: Store = {
  get: (name) => SecureStore.getItemAsync(name, options),
  set: (name, value) => SecureStore.setItemAsync(name, value, options),
  drop: (name) => SecureStore.deleteItemAsync(name, options),
};

const file = (name: string) => new File(Paths.document, `login-${name}.json`);

export const papers: Store = {
  async get(name) {
    const saved = file(name);
    return saved.exists ? saved.text() : null;
  },
  async set(name, value) {
    const saved = file(name);
    if (!saved.exists) saved.create({ intermediates: true });
    saved.write(value);
  },
  async drop(name) {
    const saved = file(name);
    if (saved.exists) saved.delete();
  },
};
