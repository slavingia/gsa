// How the America app looks, by day and by night (Sahil, 2026-12-30: "Splash needs to be updated to the dark mode
// light mode etc beautiful look the denim is gone!"). It follows the phone's appearance: America's paper and navy ink
// in light mode, America's night in dark mode, as the concept app is (`PAPER` and `NIGHT` in src/look.ts, which a
// production module may not import, so change them together). The native launch image, the web boot mark and the
// welcome's first frame are the same mark on the same page colour, one for each look: `splash` in app.config.ts,
// `#boot` in public/index.html and `Wordmark` in marks.tsx. Change the three together.
import { Appearance } from 'react-native';

import { C, LIFT, setLook, type Look } from '../theme';

const NAVY = '#002664';

export const LIGHT: Look = {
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

export const DARK: Look = {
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

// The inks the shared parts print in (`C`), for each look. Every key is set for both, so a switch leaves nothing behind.
const INK_LIGHT = { blue: NAVY, ink: '#0D1424', ink2: '#5A6170', body: '#3A4354', hair: 'rgba(13,20,36,0.09)', soft: '#C9D6EE', green: '#126D3E', red: '#B3261E', seal: NAVY, pass: '#126D3E' };
const INK_DARK = { blue: '#A9C2FF', ink: '#F4F1EA', ink2: '#A7AEC2', body: '#C8CCDB', hair: 'rgba(255,255,255,0.10)', soft: '#C8CCDB', green: '#6FD39A', red: '#FF9A8F', seal: '#3E6BEB', pass: '#17824A' };

/** The error slip: a warm slip by day, a dark one at night. */
export const SLIP = {
  light: { bg: '#FDECEA', edge: '#B3261E', title: '#7A1712', text: '#7A1712' },
  dark: { bg: '#3A1714', edge: '#FF9A8F', title: '#FFD2CC', text: '#FFD2CC' },
};

/**
 * Which look the phone was in when the app opened. It is chosen once and does not change under someone in the middle
 * of a task (a passport read, a form), the way America's night is chosen once in `dress()`; the next launch follows
 * the phone again.
 */
export const dark = Appearance.getColorScheme() === 'dark';

/** Put a look in force: the page, the inks and the type colours every shared part reads. */
export function apply(dark: boolean) {
  setLook(dark ? DARK : LIGHT);
  Object.assign(C, dark ? INK_DARK : INK_LIGHT);
  return dark;
}

/** The error slip for a look. */
export const slip = (night: boolean) => (night ? SLIP.dark : SLIP.light);

// Every screen of this app asks for the look through this file or `ui.tsx`, so it is in force before any of them draws.
apply(dark);
