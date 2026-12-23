// The agencies whose apps could seal a fact, and what each would seal for a sample person. Only the wallet is in
// this repository, so `seal.tsx` draws each agency's side from this. None of these agencies has been asked.
import type { Emblem } from './components/marks';
import type { Persona } from './data';
import type { Files } from './records/files';
import type { Fact, Status } from './zk/sealed';

export type Source = {
  agency: string; short: string; footer: string; mark?: Emblem; bar: string;
  /** What the card is called in the wallet, and the heading over its details. */
  title: string; heading: (year: number) => string;
  /** One line under the pocket: what stays on the phone. */
  stays: string;
  /** What a checker is told it will never see, and what an answer leaves out. */
  never: string; withheld: string; notSent: string;
};

export const SOURCES: Record<Fact, Source> = {
  agi: {
    agency: 'Internal Revenue Service', short: 'the IRS', footer: 'Internal Revenue Service', mark: 'irs', bar: '#00599C',
    title: 'Income proof', heading: (year) => `${year} adjusted gross income`, stays: 'The amount never leaves this device.',
    never: ' You never see the amount.', withheld: 'No income amount, transcript or pay stubs.', notSent: 'the amount, your name and your tax records',
  },
  ssa_earnings: {
    agency: 'Social Security', short: 'Social Security', footer: 'Social Security Administration', mark: 'ssa', bar: '#0B4778',
    title: 'Earnings proof', heading: (year) => `${year} earnings at Social Security`, stays: 'The amount never leaves this device.',
    never: ' You never see the amount.', withheld: 'No earnings amount, employer or statement.', notSent: 'the amount, your name and your earnings record',
  },
  va_rating: {
    agency: 'Veterans Affairs', short: 'the VA', footer: 'U.S. Department of Veterans Affairs', mark: 'va', bar: '#112E51',
    title: 'Rating proof', heading: () => 'VA disability rating', stays: 'The rating never leaves this device.',
    never: ' You never see the rating.', withheld: 'No rating, diagnosis or benefit letter.', notSent: 'the rating, your name and your VA records',
  },
  medicare_b: {
    agency: 'Medicare', short: 'Medicare', footer: 'Centers for Medicare & Medicaid Services', bar: '#0071BC',
    title: 'Medicare Part B proof', heading: () => 'Medicare Part B', stays: 'Only a yes or no leaves this device.',
    never: '', withheld: 'No Medicare number, dates or claims.', notSent: 'your Medicare number, your name and your claims',
  },
  medicaid_ut: {
    agency: 'Utah Workforce Services', short: 'Utah', footer: 'Utah Department of Workforce Services', mark: 'dws', bar: '#1B3A5C',
    title: 'Utah Medicaid proof', heading: () => 'Utah Medicaid', stays: 'Only a yes or no leaves this device.',
    never: '', withheld: 'No case number, income or household.', notSent: 'your case, your name and your income',
  },
};

/** What an agency's app shows before it seals: the figure it already holds for this person, in its own words. */
export type Offer = {
  fact: Fact; amount: number; year: number; status: Status;
  page: string; heading: string; intro: string; line: string; label: string; value: string; first: string;
};

const whole = (text: string | undefined) => Number((text ?? '').replace(/[^0-9-]/g, '') || NaN);

export function offer(fact: Fact, person: Persona, files: Files): Offer | null {
  const amount = 'The amount is sealed on this phone and stays here.';
  if (fact === 'agi') {
    const record = files.irs?.fields;
    const status = person.delegation.people.some((p) => p.sub.includes('on your tax return')) ? 'joint' : 'single';
    const year = Number(record?.['Tax year']);
    return !record ? null : {
      fact, amount: whole(record['Adjusted gross income']), year, status, page: 'Add income to Login.gov',
      heading: 'Add your income to Login.gov, sealed', intro: 'Prove your income is under a limit without showing anyone the amount.',
      line: `${year} tax return · ${status === 'joint' ? 'Joint' : 'Single'}`, label: 'Adjusted gross income', value: record['Adjusted gross income'], first: amount,
    };
  }
  if (fact === 'ssa_earnings') {
    const record = files.ssa?.fields;
    return !record ? null : {
      fact, amount: whole(record['2025 earnings']), year: 2025, status: 'current', page: 'Add earnings to Login.gov',
      heading: 'Add your earnings to Login.gov, sealed', intro: 'Prove your earnings are under a limit without showing anyone the amount.',
      line: '2025 earnings record', label: 'Earnings', value: record['2025 earnings'], first: amount,
    };
  }
  if (fact === 'va_rating') {
    const record = files.va?.fields;
    return !record ? null : {
      fact, amount: whole(record['Combined rating']), year: 2026, status: 'current', page: 'Add your rating to Login.gov',
      heading: 'Add your rating to Login.gov, sealed', intro: 'Prove your rating is at or over a level without showing anyone the rating.',
      line: `${record['Benefit type']} · since ${record['Effective date']}`, label: 'Combined rating', value: record['Combined rating'],
      first: 'The rating is sealed on this phone and stays here.',
    };
  }
  if (fact === 'medicare_b') {
    const record = files.medicare?.fields;
    return !record || record.Coverage !== 'Active' || !record['Part B · medical'] ? null : {
      fact, amount: 1, year: 2026, status: 'current', page: 'Add Part B to Login.gov',
      heading: 'Add Part B to Login.gov, sealed', intro: 'Prove you’re enrolled in Part B without showing your Medicare number or your claims.',
      line: 'Medicare · since ' + record['Part B · medical'], label: 'Part B', value: 'Enrolled',
      first: 'Your enrollment is sealed on this phone and stays here.',
    };
  }
  const review = person.review;
  return review ? {
    fact, amount: 1, year: 2026, status: 'current', page: 'Add Medicaid to Login.gov',
    heading: 'Add your coverage to Login.gov, sealed', intro: 'Prove you’re covered by Utah Medicaid without showing your case.',
    line: 'Case ' + review.caseNumber, label: 'Medicaid', value: 'Covered',
    first: 'Your coverage is sealed on this phone and stays here.',
  } : null;
}
