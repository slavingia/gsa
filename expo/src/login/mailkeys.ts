import { kept } from '../notify/envelope';
import type { Keep, Saved } from './messages';

export const mailKeys: Keep = {
  async load() {
    try {
      return JSON.parse((await kept()?.load()) ?? 'null') as Saved | null;
    } catch {
      return null;
    }
  },
  save(saved) {
    const safe = kept();
    if (!safe) return;
    safe.save(saved ? JSON.stringify(saved) : null).catch(() => {});
    if (!saved) safe.forget().catch(() => {});
  },
};
