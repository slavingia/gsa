// The sky America keeps, and the words under it. The sky follows the sun where the person is: pale blue down to
// gold by day, rose at sunrise and sunset, deep blue at night. Home is that sky from edge to edge. When the sun is
// under the horizon the rest of the app is dark to match (see look.ts), and the greeting follows the clock.
//
// Where the sun stands is worked out from the phone's clock and its time zone, and from nothing else. The app asks
// for no location, and nothing here leaves the phone. A time zone is wide, so a sunset can be half an hour out.
// That is near enough for the colour of a sky.

/** Down the sky, from the top of the screen to the bottom: overhead, two steps on the way down, and the glow at the horizon. */
export type Hues = readonly [string, string, string, string];

/**
 * How high the sun stands when its top edge meets the horizon, in degrees: half its own width, and the bending of
 * its light by the air. Below this it is night, the app is dark, and words on the sky are white. It is the same
 * line a phone uses for a dark mode that runs from sunset to sunrise.
 */
export const HORIZON = -0.833;

/**
 * How far under the horizon the sun is when the last of the day has left the sky, in degrees. From the horizon down
 * to here is dusk in the evening and first light in the morning. Below it is the dark of the night.
 */
export const TWILIGHT = -12;

/** Which part of the dark it is for a height of the sun: dusk, the night or first light. Nothing while the sun is up. */
export function dark(height: number, rising: boolean) {
  if (height >= HORIZON) return null;
  if (height < TWILIGHT) return 'night' as const;
  return rising ? ('dawn' as const) : ('dusk' as const);
}

const NIGHT: Hues = ['#0A1130', '#111A44', '#1B285C', '#3F4F8C'];
const DAY: Hues = ['#BCD6F5', '#D3E3F6', '#EAEFF3', '#FAEFDC'];

type Keys = readonly (readonly [number, Hues])[];

// The sun's height in degrees, and the sky at that height. Mornings are cooler and pinker than evenings.
//
// The sky has two sides, as the app has two looks. While the sun is up every colour in it is light enough for dark
// words, all the way down the screen. Once it is under the horizon every colour is dark enough for white ones. So
// the sky does not pass through a grey that neither ink reads on: at the horizon it steps from one side to the
// other, in the same hues, as the app turns dark. sun.test.ts holds every colour here to its side.
const DAWN: Keys = [
  [-18, NIGHT],
  [-12, ['#0E1740', '#17204F', '#272D68', '#5A5391']],
  [-6, ['#162259', '#28306F', '#473D82', '#8C5383']],
  [HORIZON, ['#25357A', '#46468F', '#774F91', '#B05A78']],
];
const SUNRISE: Keys = [
  [HORIZON, ['#8AA3DA', '#BDB7DE', '#EFCBD3', '#FDD7BA']],
  [2, ['#9DB6E6', '#CBCBEA', '#F4D9D6', '#FDE1C2']],
  [8, ['#CFDEF3', '#E1E9F4', '#F5ECDF', '#FAEBD5']],
  [22, DAY],
];
const SUNSET: Keys = [
  [HORIZON, ['#7C93D0', '#B5ABD8', '#EFC2C4', '#FBCD9F']],
  [2, ['#8FA8DE', '#C4C0E2', '#F3D2CC', '#FCD9AE']],
  [8, ['#B7CCEE', '#D5DDF0', '#F3E6DA', '#FBE6C0']],
  [22, DAY],
];
const DUSK: Keys = [
  [-18, NIGHT],
  [-12, ['#0F1840', '#182152', '#2A2F6C', '#5F5590']],
  [-6, ['#18245A', '#2B2F72', '#4B3B80', '#8A4E6E']],
  [HORIZON, ['#27367A', '#4B4490', '#7D4F8C', '#B25C50']],
];

/** Every sky there is a key for, by side, for the test that holds them to their inks. */
export const SKIES = { night: [...DAWN, ...DUSK].map(([, sky]) => sky), day: [...SUNRISE, ...SUNSET].map(([, sky]) => sky) };

const INK = '#0D1424';
const WHITE = '#FFFFFF';

const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);

export function mix(a: string, b: string, t: number) {
  const at = Math.max(0, Math.min(1, t));
  const part = (i: number) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * at).toString(16).padStart(2, '0');
  return `#${part(1)}${part(3)}${part(5)}`.toUpperCase();
}

/** How light a colour is, from 0 to 1, as the contrast rules count it. */
export function light(hex: string) {
  const part = (i: number) => {
    const v = channel(hex, i) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}

export const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

const RAD = Math.PI / 180;

/** Places whose latitude is far from the middle of the lower forty-eight states, by time zone. */
const FAR: Record<string, readonly [number, number]> = {
  'America/Anchorage': [61, -150],
  'America/Juneau': [58, -134],
  'America/Nome': [64, -165],
  'Pacific/Honolulu': [21, -158],
  'America/Puerto_Rico': [18, -66],
  'America/St_Thomas': [18, -65],
  'Pacific/Guam': [13, 145],
  'Pacific/Saipan': [15, 146],
  'Pacific/Pago_Pago': [-14, -171],
};

/**
 * Roughly where a time zone puts someone: a latitude and a longitude. The longitude is the meridian the zone keeps
 * its standard time by, `standard` being its minutes behind Greenwich in winter. The latitude is the middle of the
 * country unless the zone is one of the few that are far from it.
 */
export function whereabouts(zone: string | undefined, standard: number): readonly [number, number] {
  return (zone && FAR[zone]) || [39, -standard / 4];
}

/** Roughly where the phone is, from the time zone it keeps. */
export function place(): readonly [number, number] {
  const year = new Date().getFullYear();
  // Summer time moves a clock ahead, so the larger of the two is the zone's standard time.
  const standard = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  let zone: string | undefined;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = undefined;
  }
  return whereabouts(zone, standard);
}

/** How high the sun stands at a moment and a place, in degrees above the horizon, and whether it is still climbing. */
export function sun(at: Date, [latitude, longitude]: readonly [number, number]) {
  const days = (at.getTime() - Date.UTC(at.getUTCFullYear(), 0, 1)) / 86400000;
  const g = ((2 * Math.PI) / 365) * (days - 0.5);
  // The sun runs a few minutes fast or slow of the clock through the year, and stands north or south of the equator.
  const fast = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tilt = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const minutes = at.getUTCHours() * 60 + at.getUTCMinutes() + at.getUTCSeconds() / 60 + fast + 4 * longitude;
  // Degrees past the sun's highest point of the day: negative in the morning.
  const past = ((((minutes / 4 - 180) % 360) + 540) % 360) - 180;
  const up = Math.sin(latitude * RAD) * Math.sin(tilt) + Math.cos(latitude * RAD) * Math.cos(tilt) * Math.cos(past * RAD);
  return { height: Math.asin(Math.max(-1, Math.min(1, up))) / RAD, rising: past < 0 };
}

/**
 * The sky for a height of the sun, on the side the app's look is on. The look is chosen when the app opens, so a sun
 * that has crossed the horizon since holds there, at sunset or at first light, until the look follows it.
 */
export function hues(height: number, rising: boolean, night: boolean): Hues {
  const keys = night ? (rising ? DAWN : DUSK) : rising ? SUNRISE : SUNSET;
  const at = night ? Math.min(height, HORIZON) : Math.max(height, HORIZON);
  if (at <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [low, from] = keys[i - 1];
    const [high, to] = keys[i];
    if (at <= high) {
      const t = (at - low) / (high - low);
      return [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t), mix(from[3], to[3], t)];
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * The inks for the greeting on a sky: white at night, ink by day. Its first line is a little softer than the name
 * under it, as long as it still reads on every colour that is behind it.
 */
export function inks(behind: readonly string[], night: boolean) {
  const title = night ? WHITE : INK;
  const soft = [0.3, 0.16, 0].map((t) => mix(title, behind[0], t)).find((ink) => behind.every((sky) => contrast(ink, sky) >= 4.5)) ?? title;
  return { title, soft };
}

/**
 * The colour of a gradient at a fraction of the way along it, with no corners in it. A gradient drawn straight from
 * one stop to the next shows a line wherever its slope changes. This is the average of the gradient a little either
 * side of the place asked for, and the last stretch eases into its final colour, so the glow at the horizon is broad
 * and level.
 */
export function shade(colors: readonly string[], places: readonly number[], p: number, reach = 0.05) {
  const last = places.length - 1;
  const at = (q: number) => {
    const c = Math.max(0, Math.min(1, q));
    for (let i = 1; i <= last; i++) {
      if (c > places[i]) continue;
      const t = places[i] === places[i - 1] ? 1 : (c - places[i - 1]) / (places[i] - places[i - 1]);
      return mix(colors[i - 1], colors[i], i === last ? 1 - (1 - t) * (1 - t) : t);
    }
    return colors[last];
  };
  const here = Math.max(0, Math.min(1, p));
  // Nothing is averaged in from beyond either end, so the first and the last colours are exactly the ones given.
  const r = Math.min(reach, here, 1 - here);
  const near = [-1, -0.5, 0, 0.5, 1].map((d) => at(here + d * r));
  const part = (k: number) => Math.round(near.reduce((sum, hex) => sum + channel(hex, k), 0) / near.length).toString(16).padStart(2, '0');
  return `#${part(1)}${part(3)}${part(5)}`.toUpperCase();
}

/** Colours and places that draw that gradient: enough samples of it that the lines between them do not show. */
export function ramp(colors: readonly string[], places: readonly number[], steps = 24, reach = 0.05) {
  const where = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return { colors: where.map((p) => shade(colors, places, p, reach)), locations: where };
}

/** Whether it is night at a moment and a place: the sun is under the horizon. */
export const isNight = (at: Date, where: readonly [number, number]) => sun(at, where).height < HORIZON;

export type Met = 'first' | 'back' | 'again';

/**
 * How Home greets someone, as two lines: the greeting, and who it is to. The first time it is Hello. Coming back to
 * the app after being away it is Welcome back. Otherwise it goes by the hour, and at the two ends of the night it
 * has a name of its own for whoever is up.
 */
export function greeting(at: Date, first: string, met: Met): readonly [string, string] {
  if (met === 'first') return ['Hello,', first];
  if (met === 'back') return ['Welcome back,', first];
  const hour = at.getHours() + at.getMinutes() / 60;
  if (hour < 4.5) return ['Hello,', 'night owl'];
  if (hour < 6.5) return ['Good morning,', 'early bird'];
  if (hour < 12) return ['Good morning,', first];
  if (hour < 17) return ['Good afternoon,', first];
  if (hour < 21) return ['Good evening,', first];
  return ['Good night,', first];
}

/**
 * How wide the longest greeting, "Good afternoon,", sets: points of width for each point of the size. The greeting
 * is the serif, set at 1.09 of the size (`greetingType` in `look.ts`), where it measures 7.2 points wide for each
 * point of type. That is a little over 7.8 for each point of the size, and 8 leaves room for the rounding.
 */
const WIDEST = 8;

/**
 * Where Home's greeting starts: its left edge, and how far under the top of the screen's safe area its first line
 * begins. Its second line is one line under that. The opening's words travel there (`splash.tsx`), so the screen
 * and the opening both ask here.
 */
export const GREETING = { left: 20, top: 32 } as const;

/**
 * The opening's flag tile, in the middle of the screen, and how far over it the opening's one line of words stands.
 * The welcome's headline stands in that same place (`america/components/welcome.tsx`), so when the opening clears
 * from over the welcome its words do not move.
 */
export const HELLO = { tile: 84, over: 18 } as const;

/** Where the top of the opening's line of words is, on a screen this tall, in type with this line height. */
export const helloTop = (height: number, line: number) => height / 2 - HELLO.tile / 2 - HELLO.over - line;

/**
 * The size of the greeting's type on a screen this wide. Its first line shares a row with the round button at the
 * top right, so the longest greeting has to end well short of that button, not just fit beside it: `clear` points
 * of open sky between the comma and the button. A shorter greeting leaves more. A short screen caps the size
 * lower, and a narrow one brings it down so that no greeting is ever cut off.
 */
export function greetingSize(width: number, short: boolean, clear = 28) {
  // The page's margins, 20 a side, and the 44 point button.
  const row = width - 40 - 44;
  return Math.max(24, Math.min(short ? 34 : 39, Math.floor((row - clear) / WIDEST)));
}

/**
 * The hour this evening when the setting sun is `height` degrees up, at a place: by default five under the
 * horizon, when the sky is dark and the horizon still glows. Nothing where the sun does not get that low by midnight.
 */
export function evening(now: Date, where: readonly [number, number], height = -5) {
  for (let minutes = 12 * 60; minutes < 24 * 60; minutes++) {
    const at = sun(moment(now, minutes / 60), where);
    if (!at.rising && at.height <= height) return minutes / 60;
  }
  return null;
}

/**
 * Browser harness: `?hour=18.5` shows the app at that hour of today, so each sky and greeting can be looked at
 * without waiting for it. `?hour=dusk` is this evening's dusk, whatever the season and the time zone. Anything that
 * is not an hour is ignored.
 */
export function harnessHour(search: string | undefined, now?: Date, where?: readonly [number, number]) {
  const asked = search ? new URLSearchParams(search).get('hour') : null;
  if (asked === 'dusk') return evening(now ?? new Date(), where ?? place());
  const hour = asked === null || asked.trim() === '' ? NaN : Number(asked);
  return Number.isFinite(hour) && hour >= 0 && hour < 24 ? hour : null;
}

/** The moment to draw: now, or the harness's hour of today. */
export function moment(now: Date, hour: number | null) {
  if (hour === null) return now;
  const at = new Date(now);
  at.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
  return at;
}
