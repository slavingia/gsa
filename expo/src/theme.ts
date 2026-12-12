// Colours and type for the wallet concept. Everything shown in the app is sample data.
export const C = {
  ink: '#14213D',
  ink2: '#5B6472',
  hair: 'rgba(20,33,61,0.10)',
  soft: '#C9D6EE',
  blue: '#0B63A8',
  green: '#1A7F47',
  red: '#B3261E',
  navy: '#1B2A4E',
  silver: '#DCE1E8',
  cardRed: '#A52A35',
  cardWhite: '#FDFDFB',
  cardGreen: '#3B5A45',
  cardPlum: '#4B3A6B',
  cardTeal: '#1F5560',
  cardKhaki: '#6A5B3C',
  cardRust: '#9C4F1C',
  cardSlate: '#35506E',
  cardForest: '#1F5A4A',
  ssa: '#DDE7F3',
  gold: '#8C6A22',
  denim: '#283D6C',
  pocket: '#2C4274',
  stage: '#060B1A',
};

const FAMILY = {
  400: 'PublicSans_400Regular',
  500: 'PublicSans_500Medium',
  600: 'PublicSans_600SemiBold',
  700: 'PublicSans_700Bold',
  800: 'PublicSans_800ExtraBold',
} as const;

export type Weight = keyof typeof FAMILY;

/** Text style for a size, line height and weight in Public Sans. */
export function type(size: number, line: number, weight: Weight = 400, color: string = C.ink) {
  return { fontFamily: FAMILY[weight], fontSize: size, lineHeight: line, color } as const;
}

/** Soft shadow under white text that sits on denim. */
export const onDenim = {
  textShadowColor: 'rgba(3,10,30,0.6)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 1,
} as const;
