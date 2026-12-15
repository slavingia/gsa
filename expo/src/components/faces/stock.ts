import type { Emblem } from '../marks';
import type { Design } from './geometry';

export const statements = {
  person: { title: 'Verified person', mark: 'login', base: '#FFFFFF', depth: '#EBF1FA', accent: '#204678' },
  family: { title: 'Family', mark: 'ssa', base: '#A42438', depth: '#721F39', accent: '#FFD8DF' },
  payee: { title: 'Verified payee', mark: 'irs', base: '#43315F', depth: '#2A2246', accent: '#F4E6FF' },
  refund: { title: 'Tax refund', mark: 'irs', base: '#513669', depth: '#2E234C', accent: '#F4E6FF' },
  account: { title: 'Trump Account', mark: 'accounts', base: '#705011', depth: '#3B2A0D', accent: '#FFEAB7' },
  traveler: { title: 'Known Traveler Number', mark: 'tsa', base: '#074375', depth: '#032848', accent: '#C4EDFF' },
  income: { title: 'Income proof', mark: 'irs', base: '#155678', depth: '#143057', accent: '#CAECFF' },
  medicaid: { title: 'Utah Medicaid', mark: 'medicaid', base: '#17605E', depth: '#0D3D45', accent: '#D5F3EE' },
  itin: { title: 'Taxpayer ID', mark: 'irs', base: '#35506E', depth: '#22364E', accent: '#CFDAE8' },
  marriage: { title: 'Marriage', mark: 'flag', base: '#2C4B63', depth: '#1A3147', accent: '#DCEBF7' },
  delegate: { title: 'Delegate', mark: 'login', base: '#483763', depth: '#342344', accent: '#F4E6FF' },
} satisfies Partial<Record<Design, { title: string; mark: Emblem; base: string; depth: string; accent: string }>>;

export const stock = {
  passport: { mark: 'state', base: '#132F56', depth: '#10204C' },
  ssn: { mark: 'ssa', base: '#E9EEE5', depth: '#C5DADA' },
  veteran: { mark: 'va', base: '#092D58', depth: '#031D43' },
  employee: { mark: 'irs', base: '#044773', depth: '#053257' },
  cac: { mark: 'army', base: '#574D37', depth: '#352D17' },
  parks: { mark: 'parks', base: '#3A2147', depth: '#27233E' },
  license: { mark: 'utah', base: '#DFF2FD', depth: '#AFCEDF' },
  calid: { mark: 'flag', base: '#F4E7C6', depth: '#D9C28A' },
  sedi: { mark: 'utah', base: '#1C2F5E', depth: '#12204A' },
  ...statements,
} satisfies Record<Design, { mark: Emblem; base: string; depth: string }>;
