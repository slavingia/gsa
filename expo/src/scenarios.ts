import type { Href } from 'expo-router';

import { type App } from './apps/which';
import type { PersonaId } from './data';
import type { Feature } from './features';
import type { AgencyId } from './verifier/facts';

export type ScenarioId =
  | 'california' | 'california-verified' | 'medicaid' | 'claim' | 'claim-first' | 'types' | 'types-long' | 'types-irs' | 'types-plan' | 'types-utah' | 'types-ein' | 'types-83b' | 'types-snap' | 'types-caregiver' | 'america' | 'home' | 'serif' | 'sky' | 'forms' | 'casey-home' | 'first' | 'return' | 'return-stolen' | 'verified' | 'renewal' | 'mismatch' | 'tow' | 'income' | 'records' | 'notices' | 'benefits' | 'casey' | 'casey-verified' | 'rosa' | 'ana' | 'ana-verified' | 'api' | 'computer' | 'trump' | 'piv' | 'piv-reader' | 'piv-revoked' | 'cac' | 'ask' | 'answer' | 'answer-no' | 'ready' | 'desk' | 'need' | 'need-jordan' | 'need-casey' | 'rosa-verified' | 'ask-senior' | 'ask-property' | 'ask-phone' | 'sealed-over' | 'sealed-va' | 'sealed-medicare' | 'sealed-utah' | 'sealed-ssa' | 'sealed' | 'checker';

export type Scenario = {
  id: ScenarioId;
  app: App;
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
  /** What this start turns on. Without it, a feature stays out of the wallet. */
  features?: Feature[];
  /** The app this start opens in, when it is not the IRS site. */
  opens?: 'accounts';
  /** A computer on the desk beside the phone, at this site’s sign-in page. The phone starts on its home screen. */
  computer?: 'irs';
};

export const SCENARIOS: Scenario[] = [
  { id: 'claim', app: 'utah', person: 'jordan', title: 'Unemployment claim, already verified', about: 'Utah asks who you are. You answer with Face ID.', verified: true, without: 'employee', facts: ['login', 'utah'], features: ['yourProofs', 'betweenJobs'] },
  { id: 'claim-first', app: 'utah', person: 'jordan', title: 'Unemployment claim, new to America', about: 'Not verified yet. Uses a Utah digital identity.', verified: false, without: 'employee', facts: ['login', 'utah'], features: ['yourProofs', 'betweenJobs'] },
  { id: 'types', app: 'va', person: 'jordan', title: 'A VA form from its types', about: 'VA gives a type. America makes the form and fills it in.', verified: true, features: ['typedForms'] },
  { id: 'types-long', app: 'va', person: 'jordan', title: 'A long VA form from its types', about: 'The health care application: family, work, money and papers.', verified: true, features: ['typedForms'] },
  { id: 'types-irs', app: 'irs', person: 'jordan', title: 'An IRS form from its types', about: 'The identity theft affidavit, written as one type.', verified: true, features: ['typedForms'] },
  { id: 'types-plan', app: 'irs', person: 'jordan', title: 'An IRS form with math and two signers', about: 'The payment plan request: sums, rules and a spouse who signs.', verified: true, features: ['typedForms'] },
  { id: 'types-utah', app: 'utah', person: 'jordan', title: 'A Utah form from its types', about: 'The weekly claim, written as one type.', verified: true, features: ['typedForms'] },
  { id: 'types-ein', app: 'irs', person: 'jordan', title: 'Apply for an EIN', about: 'Form SS-4, for a new business. America fills in who owns it.', verified: true, features: ['typedForms'] },
  { id: 'types-83b', app: 'irs', person: 'jordan', title: 'Make an 83(b) election', about: 'Form 15620, with the math and the 30-day deadline worked out.', verified: true, features: ['typedForms'] },
  { id: 'types-snap', app: 'utah', person: 'jordan', title: 'Apply for SNAP, in Spanish or English', about: 'Utah’s application, with everyone in the home.', verified: true, features: ['typedForms'] },
  { id: 'types-caregiver', app: 'va', person: 'jordan', title: 'A VA form two people fill in', about: 'The caregiver fills in and signs their own part.', verified: true, features: ['typedForms'] },
  { id: 'first', app: 'irs', person: 'jordan', title: 'First IRS sign-in', about: 'Not verified yet. Uses a Utah digital identity.', verified: false },
  { id: 'trump', app: 'america', person: 'jordan', title: 'Trump Account claimed', about: 'Not verified yet. Treasury has checked an ID.', verified: false, opens: 'accounts' },
  { id: 'verified', app: 'america', person: 'jordan', title: 'Already verified', about: 'A passport, a license and other IDs, ready to use.', verified: true },
  { id: 'america', app: 'america', person: 'jordan', title: 'First time in America', about: 'Not verified yet. A passport or a wallet ID gets you in.', verified: false },
  { id: 'home', app: 'america', person: 'jordan', title: 'Already signed in', about: 'Messages, benefits, forms and family.', verified: true },
  { id: 'serif', app: 'america', person: 'jordan', title: 'America in a serif', about: 'The same home, with titles set like America.gov’s.', verified: true, features: ['americaFont'] },
  { id: 'sky', app: 'america', person: 'jordan', title: 'The sky over Home', about: 'A far launch at dusk. After dark, satellites and a shooting star.', verified: true, features: ['satellites', 'launch', 'shootingStars'] },
  { id: 'forms', app: 'america', person: 'jordan', title: 'Forms, already filled in', about: 'Agencies’ records fill the form. You sign with Face ID.', verified: true, lands: '/forms' },
  { id: 'answer', app: 'america', person: 'jordan', title: 'Answer a county office', about: 'Scan Casey’s code and choose what to answer.', verified: true, features: ['verifySomeone'] },
  { id: 'answer-no', app: 'america', person: 'jordan', title: 'One answer is No', about: 'The same county office, with income right at the limit.', verified: true, features: ['verifySomeone'] },
  { id: 'renewal', app: 'america', person: 'jordan', title: 'Medicaid review due', about: 'Utah asks the family to review its coverage.', verified: true, alert: true },
  { id: 'mismatch', app: 'america', person: 'jordan', title: 'Review where records disagree', about: 'A wage report doesn’t match the review.', verified: true, alert: true, records: 'differ' },
  { id: 'tow', app: 'america', person: 'jordan', title: 'At the tow yard', about: 'Proves a marriage to collect a spouse’s car.', verified: true, lands: '/tow' },
  { id: 'income', app: 'america', person: 'jordan', title: 'Income proof for a scholarship', about: 'A city rec center asks one question about 2025 income.', verified: true, lands: '/income-request' },
  { id: 'return', app: 'america', person: 'jordan', title: 'A tax return to confirm', about: 'Your preparer filed. Your phone asks if it was you.', verified: true, filed: 'mine', features: ['returnAlert'] },
  { id: 'return-stolen', app: 'america', person: 'jordan', title: 'A tax return you didn’t file', about: 'Someone used your number. You stop it from your phone.', verified: true, filed: 'stolen', features: ['returnAlert'] },
  { id: 'records', app: 'america', person: 'jordan', title: 'Records to see and share', about: 'What each agency has on file.', verified: true, lands: '/records' },
  { id: 'notices', app: 'america', person: 'jordan', title: 'Messages from three agencies', about: 'One inbox. Each one opens with Face ID.', verified: true, lands: '/inbox' },
  { id: 'benefits', app: 'america', person: 'jordan', title: 'Benefits after a life event', about: 'One set of questions, every agency.', verified: true, lands: '/benefits' },
  { id: 'sealed-over', app: 'america', person: 'jordan', title: 'Sealed income over the limit', about: 'The same proof, answering no.', verified: true, lands: '/seal', features: ['sealedFacts'] },
  { id: 'sealed-va', app: 'america', person: 'jordan', title: 'A VA rating, sealed', about: 'Proves 10% or more. The rating stays on the phone.', verified: true, lands: '/seal?fact=va_rating', features: ['sealedFacts'] },
  { id: 'sealed-medicare', app: 'america', person: 'jordan', title: 'Medicare Part B, sealed', about: 'Proves enrollment without the Medicare number.', verified: true, lands: '/seal?fact=medicare_b', features: ['sealedFacts'] },
  { id: 'sealed-utah', app: 'america', person: 'jordan', title: 'Utah Medicaid, sealed', about: 'Proves coverage without the case.', verified: true, lands: '/seal?fact=medicaid_ut', features: ['sealedFacts'] },
  { id: 'api', app: 'america', person: 'jordan', title: 'Sign in against the API', about: 'Typed sign-in, driven by an API.', verified: true, lands: '/idp' },
  { id: 'computer', app: 'america', person: 'jordan', title: 'Sign in on a computer', about: 'Your phone asks. Use Face ID, then point it at a code.', verified: true, features: ['computerSignIn'], computer: 'irs' },
  { id: 'piv', app: 'america', person: 'jordan', title: 'Add a PIV card', about: 'Reads the card, then puts it in the wallet.', verified: true, without: 'employee', lands: '/federal-read', features: ['federalCards'] },
  { id: 'piv-reader', app: 'america', person: 'jordan', title: 'A PIV card that needs a reader', about: 'An older card takes no PIN over the air.', verified: true, without: 'employee', card: 'reader', lands: '/federal-read', features: ['federalCards'] },
  { id: 'piv-revoked', app: 'america', person: 'jordan', title: 'A PIV card the agency revoked', about: 'The card in the wallet is withdrawn.', verified: true, card: 'revoked', lands: '/employee', features: ['federalCards'] },
  { id: 'casey', app: 'irs', person: 'casey', title: 'Passport first', about: 'Not verified yet. The state has no mobile ID.', verified: false },
  { id: 'casey-verified', app: 'america', person: 'casey', title: 'Name change and a military ID', about: 'A new name on the passport, an old one elsewhere.', verified: true },
  { id: 'casey-home', app: 'america', person: 'casey', title: 'Signed in, on active duty', about: 'Two requests and a name that changed.', verified: true },
  { id: 'cac', app: 'america', person: 'casey', title: 'Add a Common Access Card', about: 'Reads the CAC, then puts it in the wallet.', verified: true, without: 'cac', lands: '/federal-read', features: ['federalCards'] },
  { id: 'ask', app: 'america', person: 'casey', title: 'Verify someone', about: 'A county office checks for property tax relief.', verified: true, features: ['verifySomeone'] },
  { id: 'ask-senior', app: 'america', person: 'casey', title: 'Check a senior discount', about: 'One question, answered from your verified ID alone.', verified: true, lands: '/verify-someone', preset: 'senior', features: ['verifySomeone'] },
  { id: 'ask-property', app: 'america', person: 'casey', title: 'Check a veteran’s rating', about: 'Two questions for a property tax exemption.', verified: true, lands: '/verify-someone', preset: 'property', features: ['verifySomeone'] },
  { id: 'ask-phone', app: 'america', person: 'casey', title: 'Check for the Lifeline discount', about: 'One question about SSI, answered from Social Security.', verified: true, lands: '/verify-someone', preset: 'phone', features: ['verifySomeone'] },
  { id: 'rosa', app: 'america', person: 'rosa', title: 'A passport ID in the wallet', about: 'Not verified yet. The phone’s wallet holds an ID made from a passport.', verified: false },
  { id: 'california', app: 'america', person: 'maya', title: 'A California license in the wallet', about: 'Not verified yet. The DMV signed the license on this phone.', verified: false },
  { id: 'california-verified', app: 'america', person: 'maya', title: 'Verified with a California license', about: 'The license is in America, ready to show.', verified: true },
  { id: 'ready', app: 'america', person: 'rosa', title: 'Getting ready for a benefits appointment', about: 'Collects proofs from three agencies and shows one code.', verified: true, lands: '/proofs', facts: ['login'], features: ['yourProofs'] },
  { id: 'need', app: 'america', person: 'rosa', title: 'Scanned an office’s poster', about: 'A code says what a program needs. Two agency apps answer.', verified: true, lands: '/need', facts: ['login'], features: ['yourProofs'] },
  { id: 'need-jordan', app: 'america', person: 'jordan', title: 'Scanned a poster, and the answer is no', about: 'The checked facts don’t meet it. The office still decides.', verified: true, lands: '/need', facts: ['login'], features: ['yourProofs'] },
  { id: 'need-casey', app: 'america', person: 'casey', title: 'Scanned a poster, and an agency has no record', about: 'The agency’s app says so. Paper still works.', verified: true, lands: '/need', facts: ['login'], features: ['yourProofs'] },
  { id: 'rosa-verified', app: 'america', person: 'rosa', title: 'Proofs already collected', about: 'Answers a question, or shows a code for a program.', verified: true, features: ['verifySomeone', 'yourProofs'] },
  { id: 'desk', app: 'america', person: 'casey', title: 'A caseworker’s web page', about: 'Checks a prepared proof. No app and no sign-in.', verified: true, lands: '/desk', features: ['yourProofs'] },
  { id: 'sealed', app: 'america', person: 'jordan', title: 'Sealed income for a scholarship', about: 'Proves a limit. The amount never leaves the phone.', verified: true, lands: '/seal', features: ['sealedFacts'] },
  { id: 'sealed-ssa', app: 'america', person: 'casey', title: 'Social Security earnings, sealed', about: 'Proves a limit from the earnings record.', verified: true, lands: '/seal?fact=ssa_earnings', features: ['sealedFacts'] },
  { id: 'checker', app: 'america', person: 'casey', title: 'At the front desk', about: 'The checker’s side: ask, scan, see yes or no.', verified: true, lands: '/verifier', features: ['sealedFacts'] },
  { id: 'medicaid', app: 'utah', person: 'ana', title: 'Medicaid with a foreign passport', about: 'Not verified yet. On your phone, or with an employee at an office.', verified: false, features: ['medicaidPassport'] },
  { id: 'ana', app: 'irs', person: 'ana', title: 'No Social Security number', about: 'Not verified yet. Has a taxpayer ID.', verified: false },
  { id: 'ana-verified', app: 'america', person: 'ana', title: 'Verified with a taxpayer ID', about: 'A wallet with one card from the IRS.', verified: true },
];

/** Older names for a start. `approve` was a sign-in answered by tapping one of three numbers, which the sign-in on a computer replaced. */
export const ALIASES: Record<string, ScenarioId> = { utah: 'first', irs: 'first', jordan: 'first', login: 'first', messages: 'notices', approve: 'computer', 'need-clip': 'need' };

export function scenario(id: ScenarioId) {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export function scenarioFor(start: string | null): Scenario {
  const id = start ? ALIASES[start] ?? start : 'first';
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
