import type { CardId } from '../../data';

export type Design = CardId | 'marriage' | 'person' | 'payee' | 'ssn' | 'account' | 'traveler' | 'delegate';
export type Details = 'age' | 'driving' | 'full' | 'citizenship' | 'identity' | 'valid';
export type Frame = ReturnType<typeof geometry>;
export type Face = {
  design: Design;
  details?: Details;
  child?: string;
  delegate?: { holder: string; ends: string };
};
export type Print = Face & {
  frame: Frame;
  pocket?: number;
  stamp?: boolean;
  quiet?: boolean;
  delay?: number;
};

export const TUCK = 22;
/** The faces whose head is a band of colour, which runs on under the card in front. */
const BANDED: readonly Design[] = ['passport', 'veteran', 'employee', 'cac', 'parks'];
/** How far down a tucked card's own head goes. Below it, it can be printed as the whole card is. */
export const headOf = (design: Design, pocket: number) => pocket + (BANDED.includes(design) ? TUCK : 0);
const RADIUS = 16 / 350;
const ID = 53.98 / 85.6;
const BOOK = 88 / 125;
const PAPER = 2.1875 / 3.5625;
const PASS = 2.125 / 3.375;
const WALLET = 148 / 350;

const ratios = {
  person: WALLET,
  payee: WALLET,
  family: WALLET,
  account: WALLET,
  traveler: WALLET,
  delegate: WALLET,
  refund: WALLET,
  medicaid: WALLET,
  marriage: WALLET,
  itin: WALLET,
  income: WALLET,
  passport: BOOK,
  license: ID,
  veteran: ID,
  cac: ID,
  employee: ID,
  parks: PASS,
  ssn: PAPER,
};

export function geometry(design: Design, width: number, maxHeight = Infinity) {
  const ratio = ratios[design];
  const height = Math.min(width * ratio, maxHeight);
  const radius = Math.min(width, height / WALLET) * RADIUS;
  return { width, height, unit: height / ratio, radius, corners: { borderRadius: radius }, wallet: ratio === WALLET };
}

/** The space between the top bar and a card at the top of a screen, its own or the wallet's. */
export const SEAT = (short: boolean) => (short ? 8 : 14);

/**
 * How tall a card stands in the wallet, and on its own screen. It glides from one to the other, so both ask here.
 * On a tall phone every card is its real shape. On a short one the big ones give up some height.
 */
export function standing(design: Design, short: boolean) {
  if (!short) return undefined;
  return ratios[design] === WALLET ? 128 : 170;
}

export function heightLimit(design: Design, short: boolean, compact?: boolean) {
  const ratio = ratios[design];
  if (ratio === WALLET) return design === 'traveler' && short ? 99 : compact ? (short ? 112 : 136) : undefined;
  if (ratio === BOOK && compact) return short ? 174 : 212;
  if (compact) return short ? 148 : 204;
  return short ? 188 : undefined;
}
