// America's sky: one soft gradient from the top of the screen to the bottom, and nothing else. No drawing, no sun,
// no stars. Its colours follow the hour where the person is (see sun.ts). Home is this sky from edge to edge, and
// the opening screen is the same one, so one becomes the other without a seam. Behind flags of their own, a few
// faint things cross Home's sky once the sun is down (overhead.tsx). They are not part of this gradient.
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { look } from '../../look';
import { dark, harnessHour, hues, moment, place, shade, sun, type Hues } from '../../sun';
import { LinearGradient } from '../gradient';

/** Where down the screen each of a sky's four colours is, as fractions of its height. */
const PLACES = [0, 0.3, 0.62, 1] as const;

/** The colour of a sky at a fraction of the way down the screen. */
export const skyAt = (sky: Hues, at: number) => shade(sky, PLACES, at);

type Stops = { colors: [string, string, ...string[]]; locations: [number, number, ...number[]] };

/** The sky behind a whole screen. */
export function Sky({ sky }: { sky: Hues }) {
  const { colors, locations } = useMemo(() => {
    const where = Array.from({ length: 25 }, (_, i) => i / 24);
    return { colors: where.map((p) => skyAt(sky, p)), locations: where } as Stops;
  }, [sky]);
  return <LinearGradient aria-hidden colors={colors} locations={locations} style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]} />;
}

const clear = (hex: string, alpha: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;

type VeilProps = {
  sky: Hues;
  /** Where the strip is on the screen: its top and its height, and how tall the screen is. */
  top: number;
  height: number;
  screen: number;
  /** How solid the strip is at places down it, each from 0 at its top to 1 at its bottom. */
  solid: readonly (readonly [at: number, alpha: number])[];
  style?: StyleProp<ViewStyle>;
};

/**
 * A strip of the same sky, over the sky, solid at one end and clear at the other. Whatever scrolls behind it goes
 * the way it would go behind the sky itself, and the strip cannot be seen, because it is the colour of what is
 * behind it at every height.
 */
export function Veil({ sky, top, height, screen, solid, style }: VeilProps) {
  const { colors, locations } = useMemo(() => {
    // Sampled every few points, between the places its solidity turns.
    const steps = Math.max(2, Math.ceil(height / 12));
    const where = [...new Set([...Array.from({ length: steps + 1 }, (_, i) => i / steps), ...solid.map(([at]) => at)])].sort((a, b) => a - b);
    const alpha = (p: number) => {
      for (let i = 1; i < solid.length; i++) {
        const [from, a] = solid[i - 1];
        const [to, b] = solid[i];
        if (p <= to) return to === from ? b : a + ((b - a) * (p - from)) / (to - from);
      }
      return solid[solid.length - 1][1];
    };
    return { colors: where.map((p) => clear(skyAt(sky, (top + p * height) / screen), alpha(p))), locations: where } as Stops;
  }, [sky, top, height, screen, solid]);
  return <LinearGradient aria-hidden colors={colors} locations={locations} style={[{ height, pointerEvents: 'none' }, style]} />;
}

// Browser harness: an hour asked for in the address, to look at a sky without waiting for it.
const HOUR = harnessHour(typeof location === 'undefined' ? undefined : location.search);

/** The moment the app is drawing, looked at again every minute. */
export function useMoment() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => moment(new Date(now), HOUR), [now]);
}

/** The sky where the person is now, on the side of the look the app is in: light by day, dark at night. */
export function useSky() {
  const at = useMoment();
  const night = look().night;
  return useMemo(() => {
    const { height, rising } = sun(at, place());
    return { at, sky: hues(height, rising, night) };
  }, [at, night]);
}

/** Which part of the dark it is where the person is: dusk, the night or first light. Nothing while the sun is up. */
export function useDark() {
  const at = useMoment();
  return useMemo(() => {
    const { height, rising } = sun(at, place());
    return dark(height, rising);
  }, [at]);
}
