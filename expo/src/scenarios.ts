import type { Href } from 'expo-router';

import type { PersonaId } from './data';

export type ScenarioId =
  | 'first' | 'verified' | 'renewal' | 'mismatch' | 'tow' | 'income' | 'refund' | 'records' | 'notices'
  | 'sealed-over' | 'sealed-va' | 'sealed-medicare' | 'sealed-utah' | 'sealed-ssa' | 'casey' | 'casey-verified' | 'sealed' | 'checker' | 'ana' | 'ana-verified' | 'api' | 'trump';

export type Scenario = {
  id: ScenarioId;
  person: PersonaId;
  title: string;
  about: string;
  verified: boolean;
  alert?: boolean;
  records?: 'agree' | 'differ';
  lands?: Href;
  /** The app this start opens in, when it is not the IRS site. */
  opens?: 'accounts';
};

export const SCENARIOS: Scenario[] = [
  { id: 'first', person: 'jordan', title: 'First IRS sign-in', about: 'Not verified yet. Uses a Utah digital identity.', verified: false },
  { id: 'trump', person: 'jordan', title: 'Trump Account claimed', about: 'Not verified yet. Treasury has checked an ID.', verified: false, opens: 'accounts' },
  { id: 'verified', person: 'jordan', title: 'Already verified', about: 'A wallet with cards, family and activity.', verified: true },
  { id: 'renewal', person: 'jordan', title: 'Medicaid review due', about: 'Utah asks the family to review its coverage.', verified: true, alert: true },
  { id: 'mismatch', person: 'jordan', title: 'Review where records disagree', about: 'A wage report doesn’t match the review.', verified: true, alert: true, records: 'differ' },
  { id: 'tow', person: 'jordan', title: 'At the tow yard', about: 'Proves a marriage to collect a spouse’s car.', verified: true, lands: '/tow' },
  { id: 'income', person: 'jordan', title: 'Income proof for a fee waiver', about: 'A pool asks one question about 2025 income.', verified: true, lands: '/income-request' },
  { id: 'refund', person: 'jordan', title: 'Refund ready to claim', about: 'The IRS owes $1,284 and needs an account.', verified: true, lands: '/refund' },
  { id: 'records', person: 'jordan', title: 'Records to see and share', about: 'What each agency has on file.', verified: true, lands: '/records' },
  { id: 'notices', person: 'jordan', title: 'Notifications from three agencies', about: 'One inbox. Each one opens with Face ID.', verified: true, lands: '/notifications' },
  { id: 'sealed-over', person: 'jordan', title: 'Sealed income over the limit', about: 'The same proof, answering no.', verified: true, lands: '/seal' },
  { id: 'sealed-va', person: 'jordan', title: 'A VA rating, sealed', about: 'Proves 30% or more. The rating stays on the phone.', verified: true, lands: '/seal?fact=va_rating' },
  { id: 'sealed-medicare', person: 'jordan', title: 'Medicare Part B, sealed', about: 'Proves enrollment without the Medicare number.', verified: true, lands: '/seal?fact=medicare_b' },
  { id: 'sealed-utah', person: 'jordan', title: 'Utah Medicaid, sealed', about: 'Proves coverage without the case.', verified: true, lands: '/seal?fact=medicaid_ut' },
  { id: 'api', person: 'jordan', title: 'Sign in against the API', about: 'Typed sign-in, driven by an API.', verified: true, lands: '/idp' },
  { id: 'casey', person: 'casey', title: 'Passport first', about: 'Not verified yet. The state has no mobile ID.', verified: false },
  { id: 'casey-verified', person: 'casey', title: 'Name change and a military ID', about: 'A new name on the passport, an old one elsewhere.', verified: true },
  { id: 'sealed', person: 'casey', title: 'Sealed income for a fee waiver', about: 'Proves a limit. The amount never leaves the phone.', verified: true, lands: '/seal' },
  { id: 'sealed-ssa', person: 'casey', title: 'Social Security earnings, sealed', about: 'Proves a limit from the earnings record.', verified: true, lands: '/seal?fact=ssa_earnings' },
  { id: 'checker', person: 'casey', title: 'At the pool’s desk', about: 'The checker’s side: ask, scan, see yes or no.', verified: true, lands: '/verifier' },
  { id: 'ana', person: 'ana', title: 'No Social Security number', about: 'Not verified yet. Has a taxpayer ID.', verified: false },
  { id: 'ana-verified', person: 'ana', title: 'Verified with a taxpayer ID', about: 'A wallet with one card from the IRS.', verified: true },
];

const ALIASES: Record<string, ScenarioId> = { utah: 'first', irs: 'first', jordan: 'first' };

export function scenario(id: ScenarioId) {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export function scenarioFor(start: string | null): Scenario {
  const id = start ? ALIASES[start] ?? start : 'first';
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
