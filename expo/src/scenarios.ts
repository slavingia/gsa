import type { Href } from 'expo-router';

import type { PersonaId } from './data';
import type { Feature } from './features';
import type { AgencyId } from './verifier/facts';

export type ScenarioId =
  | 'first' | 'return' | 'return-stolen' | 'verified' | 'renewal' | 'mismatch' | 'tow' | 'income' | 'refund' | 'records' | 'notices' | 'benefits' | 'casey' | 'casey-verified' | 'ana' | 'ana-verified' | 'api' | 'approve' | 'trump' | 'piv' | 'piv-reader' | 'piv-revoked' | 'cac' | 'ask' | 'answer' | 'answer-no' | 'ready' | 'desk' | 'need' | 'need-clip' | 'need-jordan' | 'need-casey' | 'rosa-verified' | 'ask-senior' | 'ask-property' | 'ask-phone' | 'sealed-over' | 'sealed-va' | 'sealed-medicare' | 'sealed-utah' | 'sealed-ssa' | 'sealed' | 'checker';

export type Scenario = {
  id: ScenarioId;
  person: PersonaId;
  title: string;
  about: string;
  verified: boolean;
  alert?: boolean;
  /** A tax return that has arrived in this person’s name: their own, or one somebody else sent. */
  filed?: 'mine' | 'stolen';
  records?: 'agree' | 'differ';
  lands?: Href;
  without?: 'employee' | 'cac';
  card?: 'reader' | 'revoked';
  facts?: AgencyId[];
  preset?: string;
  apps?: AgencyId[];
  /** What this start turns on. Without it, a feature stays out of the wallet. */
  features?: Feature[];
  /** The app this start opens in, when it is not the IRS site. */
  opens?: 'accounts';
};

export const SCENARIOS: Scenario[] = [
  { id: 'first', person: 'jordan', title: 'First IRS sign-in', about: 'Not verified yet. Uses a Utah digital identity.', verified: false },
  { id: 'trump', person: 'jordan', title: 'Trump Account claimed', about: 'Not verified yet. Treasury has checked an ID.', verified: false, opens: 'accounts' },
  { id: 'verified', person: 'jordan', title: 'Already verified', about: 'A wallet with cards, family and activity.', verified: true },
  { id: 'answer', person: 'jordan', title: 'Answer a volunteer', about: 'Scan Casey’s code and choose what to answer.', verified: true, features: ['verifySomeone'] },
  { id: 'answer-no', person: 'jordan', title: 'One answer is No', about: 'The same grant, with income right at the limit.', verified: true, features: ['verifySomeone'] },
  { id: 'renewal', person: 'jordan', title: 'Medicaid review due', about: 'Utah asks the family to review its coverage.', verified: true, alert: true },
  { id: 'mismatch', person: 'jordan', title: 'Review where records disagree', about: 'A wage report doesn’t match the review.', verified: true, alert: true, records: 'differ' },
  { id: 'tow', person: 'jordan', title: 'At the tow yard', about: 'Proves a marriage to collect a spouse’s car.', verified: true, lands: '/tow' },
  { id: 'income', person: 'jordan', title: 'Income proof for a fee waiver', about: 'A pool asks one question about 2025 income.', verified: true, lands: '/income-request' },
  { id: 'refund', person: 'jordan', title: 'Refund ready to claim', about: 'The IRS owes $1,284 and needs an account.', verified: true, lands: '/refund' },
  { id: 'return', person: 'jordan', title: 'A tax return to confirm', about: 'Your preparer filed. Your phone asks if it was you.', verified: true, filed: 'mine', features: ['returnAlert'] },
  { id: 'return-stolen', person: 'jordan', title: 'A tax return you didn’t file', about: 'Someone used your number. You stop it from your phone.', verified: true, filed: 'stolen', features: ['returnAlert'] },
  { id: 'records', person: 'jordan', title: 'Records to see and share', about: 'What each agency has on file.', verified: true, lands: '/records' },
  { id: 'notices', person: 'jordan', title: 'Notifications from three agencies', about: 'One inbox. Each one opens with Face ID.', verified: true, lands: '/notifications' },
  { id: 'benefits', person: 'jordan', title: 'Benefits after a life event', about: 'One set of questions, every agency.', verified: true, lands: '/benefits', features: ['lifeEvents'] },
  { id: 'sealed-over', person: 'jordan', title: 'Sealed income over the limit', about: 'The same proof, answering no.', verified: true, lands: '/seal', features: ['sealedFacts'] },
  { id: 'sealed-va', person: 'jordan', title: 'A VA rating, sealed', about: 'Proves 30% or more. The rating stays on the phone.', verified: true, lands: '/seal?fact=va_rating', features: ['sealedFacts'] },
  { id: 'sealed-medicare', person: 'jordan', title: 'Medicare Part B, sealed', about: 'Proves enrollment without the Medicare number.', verified: true, lands: '/seal?fact=medicare_b', features: ['sealedFacts'] },
  { id: 'sealed-utah', person: 'jordan', title: 'Utah Medicaid, sealed', about: 'Proves coverage without the case.', verified: true, lands: '/seal?fact=medicaid_ut', features: ['sealedFacts'] },
  { id: 'api', person: 'jordan', title: 'Sign in against the API', about: 'Typed sign-in, driven by an API.', verified: true, lands: '/idp' },
  { id: 'approve', person: 'jordan', title: 'Approve a sign-in on your phone', about: 'Tap a number. Nothing is texted.', verified: true, lands: '/idp', features: ['appApproval'] },
  { id: 'piv', person: 'jordan', title: 'Add a PIV card', about: 'Reads the card, then puts it in the wallet.', verified: true, without: 'employee', lands: '/federal-read', features: ['federalCards'] },
  { id: 'piv-reader', person: 'jordan', title: 'A PIV card that needs a reader', about: 'An older card takes no PIN over the air.', verified: true, without: 'employee', card: 'reader', lands: '/federal-read', features: ['federalCards'] },
  { id: 'piv-revoked', person: 'jordan', title: 'A PIV card the agency revoked', about: 'The card in the wallet is withdrawn.', verified: true, card: 'revoked', lands: '/employee', features: ['federalCards'] },
  { id: 'casey', person: 'casey', title: 'Passport first', about: 'Not verified yet. The state has no mobile ID.', verified: false },
  { id: 'casey-verified', person: 'casey', title: 'Name change and a military ID', about: 'A new name on the passport, an old one elsewhere.', verified: true },
  { id: 'cac', person: 'casey', title: 'Add a Common Access Card', about: 'Reads the CAC, then puts it in the wallet.', verified: true, without: 'cac', lands: '/federal-read', features: ['federalCards'] },
  { id: 'ask', person: 'casey', title: 'Verify someone', about: 'A volunteer at Cinder Mill checks a trades grant.', verified: true, features: ['verifySomeone'] },
  { id: 'ask-senior', person: 'casey', title: 'Check a senior discount', about: 'One question, answered from Login.gov alone.', verified: true, lands: '/verify-someone', preset: 'senior', features: ['verifySomeone'] },
  { id: 'ask-property', person: 'casey', title: 'Check a veteran’s rating', about: 'Two questions for a property tax exemption.', verified: true, lands: '/verify-someone', preset: 'property', features: ['verifySomeone'] },
  { id: 'ask-phone', person: 'casey', title: 'Check for a phone discount', about: 'One question about SSI, answered from Social Security.', verified: true, lands: '/verify-someone', preset: 'phone', features: ['verifySomeone'] },
  { id: 'ready', person: 'rosa', title: 'Getting ready for a benefits appointment', about: 'Collects proofs from three agencies and shows one code.', verified: true, lands: '/proofs', facts: ['login'], features: ['yourProofs'] },
  { id: 'need', person: 'rosa', title: 'Scanned an office’s poster', about: 'A code says what a program needs. Two agency apps answer.', verified: true, lands: '/need', facts: ['login'], apps: ['login', 'irs', 'ssa'], features: ['yourProofs'] },
  { id: 'need-clip', person: 'rosa', title: 'Scanned a poster with no apps installed', about: 'App Clips stand in for Login.gov and each agency’s app.', verified: true, lands: '/need', facts: ['login'], apps: [], features: ['yourProofs'] },
  { id: 'need-jordan', person: 'jordan', title: 'Scanned a poster, and the answer is no', about: 'The checked facts don’t meet it. The office still decides.', verified: true, lands: '/need', facts: ['login'], features: ['yourProofs'] },
  { id: 'need-casey', person: 'casey', title: 'Scanned a poster, and an agency has no record', about: 'The agency’s app says so. Paper still works.', verified: true, lands: '/need', facts: ['login'], features: ['yourProofs'] },
  { id: 'rosa-verified', person: 'rosa', title: 'Proofs already collected', about: 'Answers a question, or shows a code for a program.', verified: true, features: ['verifySomeone', 'yourProofs'] },
  { id: 'desk', person: 'casey', title: 'A caseworker’s web page', about: 'Checks a prepared proof. No app and no sign-in.', verified: true, lands: '/desk', features: ['yourProofs'] },
  { id: 'sealed', person: 'casey', title: 'Sealed income for a fee waiver', about: 'Proves a limit. The amount never leaves the phone.', verified: true, lands: '/seal', features: ['sealedFacts'] },
  { id: 'sealed-ssa', person: 'casey', title: 'Social Security earnings, sealed', about: 'Proves a limit from the earnings record.', verified: true, lands: '/seal?fact=ssa_earnings', features: ['sealedFacts'] },
  { id: 'checker', person: 'casey', title: 'At the pool’s desk', about: 'The checker’s side: ask, scan, see yes or no.', verified: true, lands: '/verifier', features: ['sealedFacts'] },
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
