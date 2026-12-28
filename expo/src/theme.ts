// Colours and type for the wallet concept. Everything shown in the app is sample data.
export const C = {
  ink: '#14213D',
  ink2: '#5B6472',
  // A paragraph on a sheet: between the two above.
  body: '#3A4354',
  hair: 'rgba(20,33,61,0.10)',
  soft: '#C9D6EE',
  blue: '#0B63A8',
  green: '#126D3E',
  red: '#B3261E',
  // The same blue and green where they are a fill with a white mark on it: a seal, a switch that is on, a step
  // that is done. They part from the inks above only where the page is dark and the inks have to be light.
  seal: '#0B63A8',
  pass: '#126D3E',
  navy: '#1B2A4E',
  denim: '#283D6C',
  pocket: '#2C4274',
  stage: '#060B1A',
  cardGreen: '#3B5A45',
  cardPlum: '#4B3A6B',
  cardTeal: '#1F5560',
  cardKhaki: '#6A5B3C',
  cardRust: '#9C4F1C',
};

const FAMILY = {
  400: 'PublicSans_400Regular',
  500: 'PublicSans_500Medium',
  600: 'PublicSans_600SemiBold',
  700: 'PublicSans_700Bold',
  800: 'PublicSans_800ExtraBold',
} as const;

export type Weight = keyof typeof FAMILY;

type Face = (weight: Weight) => { fontFamily?: string; fontWeight?: `${Weight}` };

// How a weight is set. Public Sans has a file for each. An app that prints in the phone's own font swaps this, once,
// before any of its screens load (see look.ts).
let face: Face = (weight) => ({ fontFamily: FAMILY[weight] });

export function setFace(next: Face) {
  face = next;
}

/** A soft shadow under something white that lies on paper. */
export const LIFT = '0px 1px 2px rgba(13,20,36,0.05), 0px 5px 16px rgba(13,20,36,0.06)';

// How an app looks: what is behind everything, and the colours of words set straight on the page. Every app starts
// in denim, the look the wallet had before America was drawn on paper. An app with another look swaps this once,
// before its screens load (see look.ts), the same way it swaps the type face. It lives here so a shared component never has to know which app it is in.
const DENIM = {
  paper: false,
  /** It is night where the person is, and the app is dark to match. Only America has a night. */
  night: false,
  /** Behind everything. */
  page: C.denim,
  /** Around the phone in a wide browser window. */
  stage: C.stage,
  /** Words set straight on the page: a title, an intro, a small label, a link. */
  title: '#FFFFFF',
  text: '#E4EBF8',
  quiet: C.soft,
  link: '#FFFFFF',
  /** A hairline on the page. */
  line: 'rgba(190,212,255,0.26)',
  /** A pale fill on the page, for a chip or a track. */
  wash: 'rgba(188,208,250,0.22)',
  /** What is drawn on a plain round button. */
  control: '#FFFFFF',
  /** What a sheet is made of, the hairline round it and the shadow under it. */
  sheet: '#FFFFFF',
  rim: 'rgba(13,20,36,0.06)',
  lift: LIFT,
  /** A sheet that lies on a sky, which shows through it. */
  frost: 'rgba(255,255,255,0.72)',
  /** The square behind an icon on a sheet, and a choice that is not the chosen one. */
  tile: '#E8EDF5',
  /** What a row or a button shows under a finger. */
  down: 'rgba(20,33,61,0.07)',
  /** The one thing to press: what fills it, and the colour of the words on it. */
  fill: C.blue,
  onFill: '#FFFFFF',
  /** The small arrow at the end of a row. */
  faint: '#718096',
};

export type Look = typeof DENIM;
export type Tone = 'title' | 'text' | 'quiet' | 'link';

let current: Look = DENIM;

export const look = (): Look => current;

export function setLook(next: Look) {
  current = next;
}

/** Text style for a size, line height and weight: in Public Sans, unless the app has set another face. */
export function type(size: number, line: number, weight: Weight = 400, color: string = C.ink) {
  return { ...face(weight), fontSize: size, lineHeight: line, color } as const;
}

/** Soft shadow under white text that sits on denim. */
export const onDenim = {
  textShadowColor: 'rgba(3,10,30,0.6)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 1,
} as const;

/** Type for words set straight on the page, not on a sheet. On denim they are light and carry a soft shadow. */
export function onPage(size: number, line: number, weight: Weight = 400, tone: Tone = 'title') {
  const l = look();
  return l.paper ? type(size, line, weight, l[tone]) : { ...type(size, line, weight, l[tone]), ...onDenim };
}

