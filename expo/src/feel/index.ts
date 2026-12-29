// How the app feels: springs, sounds and haptics in one place, so every screen moves and answers the same way.
import type { WithSpringConfig } from 'react-native-reanimated';

import { settings } from './settings';
import { playHaptic, type Haptic } from './haptics';
import type { Sfx } from './sfx';

export type { Haptic } from './haptics';
export type { Sfx } from './sfx';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const player: typeof import('./sound') | null = process.env.EXPO_PUBLIC_APP_PROFILE === 'production' ? null : require('./sound');

export const loadSounds = () => player?.loadSounds();

/**
 * Spring presets. `duration` is how long the move reads as taking; `dampingRatio` below 1 lets it overshoot and settle.
 * People who turn on Reduce Motion get the end state without the travel: Reanimated handles that for every preset.
 */
export const SPRING = {
  /** Finger down: quick, no bounce. */
  press: { duration: 150, dampingRatio: 1 },
  follow: { duration: 130, dampingRatio: 1 },
  open: { duration: 290, dampingRatio: 1 },
  /** Finger up: springs back with a little life. */
  release: { duration: 320, dampingRatio: 0.6 },
  /** Switch thumbs and check marks. */
  toggle: { duration: 260, dampingRatio: 0.78 },
  /** A selection pill sliding to a new place. */
  slide: { duration: 340, dampingRatio: 0.8 },
  /** Content settling in when a screen opens. */
  rise: { duration: 460, dampingRatio: 0.92 },
  /** A card arriving. */
  card: { duration: 560, dampingRatio: 0.72 },
  /** The land coming up under the flag as the app opens. */
  sky: { duration: 780, dampingRatio: 0.82 },
  /** The seal landing. */
  stamp: { duration: 300, dampingRatio: 0.48 },
  /** Small things popping in. */
  pop: { duration: 300, dampingRatio: 0.55 },
} satisfies Record<string, WithSpringConfig>;

/** Plays a sound and a haptic together, each only if the person has left it on. */
export function feel(sound?: Sfx | null, haptic?: Haptic | null) {
  const s = settings();
  if (sound && s.sound) player?.playSound(sound);
  if (haptic && s.haptics) playHaptic(haptic);
}

/** Runs steps at set times and returns a function that cancels whatever has not run yet. */
export function timeline(steps: [ms: number, run: () => void][]) {
  const timers = steps.map(([ms, run]) => setTimeout(run, ms));
  return () => timers.forEach(clearTimeout);
}
