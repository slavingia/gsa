import type { Emblem } from '../marks';
import type { Design } from './geometry';

// `ink` and `deep` are how America prints the same card: an engraved frame in one ink on ivory, and words in the deep of it.
export const statements = {
  person: { title: 'Verified person', mark: 'america', base: '#FFFFFF', depth: '#EBF1FA', accent: '#204678', ink: '#204678', deep: '#14213D' },
  family: { title: 'Family', mark: 'ssa', base: '#A42438', depth: '#721F39', accent: '#FFD8DF', ink: '#5A6A88', deep: '#34415B' },
  payee: { title: 'Verified payee', mark: 'irs', base: '#43315F', depth: '#2A2246', accent: '#F4E6FF', ink: '#3E7B51', deep: '#23563A' },
  refund: { title: 'Tax refund', mark: 'irs', base: '#513669', depth: '#2E234C', accent: '#F4E6FF', ink: '#3E7B51', deep: '#23563A' },
  account: { title: 'Trump Account', mark: 'accounts', base: '#705011', depth: '#3B2A0D', accent: '#FFEAB7', ink: '#A58747', deep: '#6B5320' },
  traveler: { title: 'Known Traveler Number', mark: 'tsa', base: '#074375', depth: '#032848', accent: '#C4EDFF', ink: '#3F6D93', deep: '#274B6B' },
  income: { title: 'Income proof', mark: 'irs', base: '#155678', depth: '#143057', accent: '#CAECFF', ink: '#3F6D93', deep: '#274B6B' },
  medicaid: { title: 'Utah Medicaid', mark: 'medicaid', base: '#17605E', depth: '#0D3D45', accent: '#D5F3EE', ink: '#3B7A78', deep: '#1F5354' },
  itin: { title: 'Taxpayer ID', mark: 'irs', base: '#35506E', depth: '#22364E', accent: '#CFDAE8', ink: '#3F6D93', deep: '#274B6B' },
  marriage: { title: 'Marriage', mark: 'flag', base: '#2C4B63', depth: '#1A3147', accent: '#DCEBF7', ink: '#5A6A88', deep: '#34415B' },
  delegate: { title: 'Delegate', mark: 'america', base: '#483763', depth: '#342344', accent: '#F4E6FF', ink: '#675C86', deep: '#40385A' },
} satisfies Partial<Record<Design, { title: string; mark: Emblem; base: string; depth: string; accent: string; ink: string; deep: string }>>;

export const stock = {
  passport: { mark: 'state', base: '#132F56', depth: '#10204C' },
  ssn: { mark: 'ssa', base: '#E9EEE5', depth: '#C5DADA' },
  veteran: { mark: 'va', base: '#092D58', depth: '#031D43' },
  employee: { mark: 'treasury', base: '#044773', depth: '#053257' },
  cac: { mark: 'army', base: '#574D37', depth: '#352D17' },
  parks: { mark: 'parks', base: '#3A2147', depth: '#27233E' },
  license: { mark: 'utah', base: '#DFF2FD', depth: '#AFCEDF' },
  ...statements,
} satisfies Record<Design, { mark: Emblem; base: string; depth: string }>;
