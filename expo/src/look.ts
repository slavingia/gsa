// How America looks. Login is denim: dark, stitched, white type in Public Sans. America is paper: a warm white page,
// one deep navy for whatever can be pressed, and the phone's own font. That look follows America.gov and Treasury's
// Trump Accounts app. The look in force is kept in theme.ts, where the production Login app can reach it, so shared
// screens ask `look()` instead of carrying two sets of colours each. This file holds America's side of it.
//
// It loads before an app has finished saying which one it is, so it imports nothing that keeps state.
import { Platform } from 'react-native';

import { thisApp } from './apps/which';
import { C, look, onDenim, setFace, setLook, type, type Look } from './theme';

export { LIFT, look, onPage, type Look, type Tone } from './theme';

/** The navy America.gov keeps for the things a person can press. */
export const NAVY = '#002664';
/** Money that is on its way or has arrived, as the Trump Accounts app prints it. */
export const MONEY = '#2F7A46';
/** Coin and seal gold from the same app. */
export const GOLD = '#A98B52';
/** Something to put right: a warm slip on the page, an amber mark, and brown for its words. */
export const ALERT = { slip: '#FFF3D4', edge: 'rgba(170,112,0,0.26)', mark: '#C96A00', words: '#62491A' } as const;

const PAPER: Look = {
  paper: true,
  page: '#FAF8F3',
  stage: NAVY,
  title: '#0D1424',
  text: '#3D4554',
  quiet: '#5E6573',
  link: NAVY,
  line: 'rgba(13,20,36,0.10)',
  wash: '#EFECE4',
  control: '#0D1424',
};

/**
 * The America font: a serif like the one America.gov sets its headlines in. It is Newsreader, cut for a headline
 * and for a line of text (scripts/make_fonts.py). Only the `americaFont` flag prints it; see `title`.
 */
export function serif(size: number, line: number, color: string = PAPER.title) {
  return { fontFamily: size >= 26 ? 'NewsreaderDisplay' : 'NewsreaderText', fontSize: size, lineHeight: line, color, letterSpacing: size >= 26 ? -size * 0.022 : -size * 0.008 } as const;
}

/**
 * A title or a figure in America. With the `americaFont` flag on it is the serif, a little larger because a serif
 * reads smaller. With it off it is the phone's own font, bold.
 */
export function title(size: number, line: number, america: boolean, color: string = PAPER.title) {
  if (america) return serif(Math.round(size * 1.09), line, color);
  return { ...type(size, line, 700, color), letterSpacing: size < 26 ? -0.2 : -size * 0.024 } as const;
}

/** A screen's title: heavy Public Sans on denim, and on paper whatever `title` gives. */
export function headline(size: number, line: number, america: boolean) {
  const l = look();
  if (l.paper) return title(size, line, america, l.title);
  return { ...type(size, line, size < 26 ? 700 : 800, l.title), ...onDenim, letterSpacing: size < 26 ? -0.2 : -0.8 } as const;
}

// The phone's own font. On the web that is the system's, with Helvetica behind it.
const SYSTEM = Platform.OS === 'web' ? 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Helvetica, Arial, sans-serif' : undefined;

/**
 * America prints in its own inks and in the phone's own font. Its name.ts calls this once, before any screen's code
 * has loaded, so every `C.blue` and every `type()` in the code the apps share is America's there and Login's in Login.
 */
export function dress() {
  if (thisApp() !== 'america') return;
  setLook(PAPER);
  Object.assign(C, { blue: NAVY, ink: '#0D1424', ink2: '#5A6170', hair: 'rgba(13,20,36,0.09)' });
  setFace((weight) => ({ fontFamily: SYSTEM, fontWeight: `${weight}` }));
}
