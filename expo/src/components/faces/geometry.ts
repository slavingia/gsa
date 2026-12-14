import type { CardId } from '../../data';

export type Design = CardId | 'person' | 'payee' | 'ssn' | 'account' | 'traveler' | 'delegate';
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

const ID = { width: 85.6, height: 53.98, radius: 3.18 };
const BADGE = { ...ID, width: ID.height, height: ID.width };
const BOOK = { width: 125, height: 88, radius: 3.18 };
const PAPER = { width: 3.5625, height: 2.1875, radius: 0 };
const WALLET = { width: 350, height: 148, radius: 21 };
const PASS = { width: 3.375, height: 2.125, radius: 0.125 };

const documents = {
  person: WALLET,
  payee: WALLET,
  family: WALLET,
  account: WALLET,
  traveler: WALLET,
  delegate: WALLET,
  refund: WALLET,
  medicaid: WALLET,
  passport: BOOK,
  license: ID,
  veteran: ID,
  cac: BADGE,
  employee: BADGE,
  parks: PASS,
  ssn: PAPER,
};

export function geometry(design: Design, available: number, maxHeight = Infinity, sideways = false) {
  const stock = documents[design];
  const shape = sideways && stock === BADGE ? ID : stock;
  const scale = Math.min(available / shape.width, maxHeight / shape.height);
  const radius = shape.radius * scale;
  const corners = {
    borderRadius: radius,
    borderTopLeftRadius: shape === BOOK ? 0 : radius,
    borderTopRightRadius: shape === BOOK ? 0 : radius,
  };
  return { width: shape.width * scale, height: shape.height * scale, corners, radius, wallet: shape === WALLET };
}

export function heightLimit(design: Design, short: boolean, compact?: boolean) {
  const stock = documents[design];
  if (stock === BADGE) return short ? 188 : compact ? 264 : 248;
  if (stock === BOOK && compact) return short ? 174 : 212;
  if (stock === PAPER) return short ? 190 : undefined;
  if (design === 'traveler' && short) return 99;
  if (stock === WALLET) return compact ? (short ? 112 : 136) : undefined;
  if (compact) return short ? 148 : 204;
  return short ? 188 : undefined;
}
