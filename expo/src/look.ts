// How America looks. The look the shared screens start with is denim: dark, stitched, white type in Public Sans.
// America is paper: a warm white page, one deep navy for whatever can be pressed, and the phone's own font. That look follows America.gov and Treasury's
// Trump Accounts app. The look in force is kept in theme.ts, where the production Login app can reach it, so shared
// screens ask `look()` instead of carrying two sets of colours each. This file holds America's side of it.
//
// America has a night as well. From sunset to sunrise where the person is, the paper and the ink change places:
// the page is the navy of the night sky, words are the paper's ivory, and the one thing to press is ivory with navy
// words on it. Home's sky says the hour in its colours; everything else only knows day from night.
//
// It loads before an app has finished saying which one it is, so it imports nothing that keeps state.
import { Platform } from 'react-native';

import { thisApp } from './apps/which';
import { harnessHour, isNight, moment, place } from './sun';
import { C, LIFT, look, onDenim, setFace, setLook, type, type Look } from './theme';

export { LIFT, look, onPage, type Look, type Tone } from './theme';

/** The navy America.gov keeps for the things a person can press. */
export const NAVY = '#002664';
/** Money that is on its way or has arrived, as the Trump Accounts app prints it. */
export const MONEY = '#2F7A46';
/** Coin and seal gold from the same app. */
export const GOLD = '#A98B52';
/** Something to put right: a warm slip on the page, an amber mark and what is drawn on it, and brown for its words. */
export const ALERT = { slip: '#FFF3D4', edge: 'rgba(170,112,0,0.26)', mark: '#C96A00', onMark: '#FFFFFF', words: '#62491A' };

const PAPER: Look = {
  paper: true,
  night: false,
  page: '#FAF8F3',
  stage: NAVY,
  title: '#0D1424',
  text: '#3D4554',
  quiet: '#5E6573',
  link: NAVY,
  line: 'rgba(13,20,36,0.10)',
  wash: '#EFECE4',
  control: '#0D1424',
  sheet: '#FFFFFF',
  rim: 'rgba(13,20,36,0.06)',
  lift: LIFT,
  frost: 'rgba(255,255,255,0.72)',
  tile: '#F2EFE8',
  down: 'rgba(20,33,61,0.07)',
  fill: NAVY,
  onFill: '#FFFFFF',
  faint: '#718096',
};

// America after sunset. It is still America's flat look, so `paper` stays true: what changes is which is the paper
// and which is the ink.
const NIGHT: Look = {
  paper: true,
  night: true,
  page: '#0A0F26',
  stage: '#050816',
  title: '#F4F1EA',
  text: '#C8CCDB',
  quiet: '#9BA3B9',
  link: '#A9C2FF',
  line: 'rgba(255,255,255,0.13)',
  wash: 'rgba(255,255,255,0.09)',
  control: '#F4F1EA',
  sheet: '#151B38',
  rim: 'rgba(255,255,255,0.07)',
  lift: '0px 1px 2px rgba(0,0,0,0.20)',
  frost: 'rgba(14,20,52,0.55)',
  tile: 'rgba(255,255,255,0.08)',
  down: 'rgba(255,255,255,0.07)',
  fill: '#F4F1EA',
  onFill: '#0B1433',
  faint: '#7F89A6',
};

/**
 * America by day, whatever the hour. A page that stands in for someone else’s (an agency’s app, a state’s website)
 * keeps its daylight at night, and asks this for its paper. Every other app has one look, and gets it.
 */
export const daylight = (): Look => (look().paper ? PAPER : look());

// The inks the shared screens print in. At night the blue, the green and the red are light enough to read on a dark
// sheet, and `seal` and `pass` are the blue and the green that still carry a white mark.
const BY_DAY = { blue: NAVY, ink: '#0D1424', ink2: '#5A6170', body: '#3A4354', hair: 'rgba(13,20,36,0.09)', seal: NAVY, pass: '#126D3E' };
const BY_NIGHT = { blue: '#A9C2FF', ink: '#F4F1EA', ink2: '#A7AEC2', body: '#C8CCDB', hair: 'rgba(255,255,255,0.10)', green: '#6FD39A', red: '#FF9A8F', seal: '#3E6BEB', pass: '#17824A' };
/**
 * What a card is printed in. A card is printed once, on stock of its own, so its ink is the day's whatever the hour:
 * the page around it turns dark at night and the card does not.
 */
export const PRINT = { ink: BY_DAY.ink, blue: BY_DAY.blue };
const ALERT_BY_NIGHT: typeof ALERT = { slip: '#34280F', edge: 'rgba(255,196,96,0.30)', mark: '#F2A33A', onMark: '#2A1D05', words: '#F1D9A7' };

/**
 * The America font: a serif like the one America.gov sets its headlines in. It is Newsreader, cut for a headline
 * and for a line of text (scripts/make_fonts.py). Only the `americaFont` flag prints it in a title; see `title`. The
 * app's name and the greeting are the two things always set in it; see `wordmark` and `greetingType`.
 */
export function serif(size: number, line: number, color: string = look().title) {
  return { fontFamily: size >= 26 ? 'NewsreaderDisplay' : 'NewsreaderText', fontSize: size, lineHeight: line, color, letterSpacing: size >= 26 ? -size * 0.022 : -size * 0.008 } as const;
}

/**
 * The app's name as its mark: “America” in the serif, whatever the `americaFont` flag says. A mark is drawn once and
 * is not the phone's type, so `AppFrame` always loads the headline cut for it, in every app that shows the name.
 *
 * The serif draws its letters high on the line. Its line runs from 0.265 of the type size under the baseline to
 * 0.735 over it, and the word's ink from the baseline to 0.7365 over, so the middle of “America” is 0.128 of the size
 * above the middle of its line. `top` puts the word back on the middle, level with the flag beside it and with the
 * words of a button (Sahil, 2026-12-29: “America should be vertically centered”). `phone/computer.css` has the same
 * number for the computer's pages. Measure again if the typeface changes.
 */
export function wordmark(size: number, color: string = look().title) {
  const set = Math.round(size * 1.16);
  return { fontFamily: 'NewsreaderDisplay', fontSize: set, lineHeight: Math.round(set * 1.2), color, letterSpacing: -set * 0.016, top: set * 0.128 } as const;
}

/**
 * The greeting: “Hello, America” on the opening screen and “Hello, Jordan” on Home, which the first turns into. It
 * is the serif the app's name is set in, whatever the `americaFont` flag says, and every word of it is the one
 * regular weight that serif is cut in: no part of it is bold (Sahil, 2026-12-29: “Opening and hero should be serif
 * and same font weight. Not bold.”). `size` is the size a title would be; the serif is set a little larger, as in
 * `title`.
 */
export function greetingType(size: number, line: number, color: string = look().title) {
  return { ...serif(Math.round(size * 1.09), line, color), fontWeight: '400' } as const;
}

/**
 * A title or a figure in America. With the `americaFont` flag on it is the serif, a little larger because a serif
 * reads smaller. With it off it is the phone's own font, bold.
 */
export function title(size: number, line: number, america: boolean, color: string = look().title) {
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

/** A line in the phone's own font in whichever app, for something of America's shown on another agency's page. */
export function system(size: number, line: number, weight: 400 | 500 | 600 | 700, color: string) {
  return { fontFamily: SYSTEM, fontWeight: `${weight}`, fontSize: size, lineHeight: line, color } as const;
}

/**
 * America prints in its own inks and in the phone's own font. Its name.ts calls this once, before any screen's code
 * has loaded, so every `C.blue` and every `type()` in the code the apps share is America's there.
 *
 * It is also where day or night is chosen: by where the sun is as the app opens, from the phone's clock and time
 * zone (see sun.ts). The look does not change under someone who is in the middle of something. In a browser
 * `?hour=` asks for an hour, as it does for the sky.
 */
export function dress() {
  if (thisApp() !== 'america') return;
  const dark = isNight(moment(new Date(), harnessHour(typeof location === 'undefined' ? undefined : location.search)), place());
  setLook(dark ? NIGHT : PAPER);
  Object.assign(C, dark ? BY_NIGHT : BY_DAY);
  if (dark) Object.assign(ALERT, ALERT_BY_NIGHT);
  setFace((weight) => ({ fontFamily: SYSTEM, fontWeight: `${weight}` }));
}
