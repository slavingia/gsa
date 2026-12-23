import type { LiveCapture } from './handoff';

export type LiveEnd = 'finished' | 'cancelled' | 'camera' | 'failed';

export const actedLive = true;

export const liveCheck: ((capture: LiveCapture) => Promise<LiveEnd>) | null = () => new Promise((done) => setTimeout(() => done('finished'), 900));
