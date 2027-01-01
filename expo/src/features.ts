// Ideas merged into the wallet that stay out of its way until someone turns them on. Each has a flag in flags.ts that
// is off in both apps. In the wallet a start that shows the idea turns its flag on, and so does a link:
// ?flags=yourProofs,sealedFacts or ?flags=all. EXPO_PUBLIC_FLAGS does the same for a build on a phone.
import { type Flag } from './flags';

export const FEATURES = ['federalCards', 'verifySomeone', 'yourProofs', 'sealedFacts', 'returnAlert', 'americaFont', 'computerSignIn', 'satellites', 'launch', 'shootingStars', 'betweenJobs', 'medicaidPassport', 'typedForms', 'accountClaim', 'askUsai', 'taxReturns'] as const satisfies readonly Flag[];

export type Feature = (typeof FEATURES)[number];

/**
 * Features that are off on purpose and that no start turns on. Only a link that names one shows it:
 * ?flags=accountClaim. “all” leaves them out. Claiming a child's account from the wallet is here because America
 * claims nothing by default (Sahil, 2026-12-29: “Remove all those Pays and Claims too. Simplifies MVP. can flag off”).
 * `askUsai` is here because it is the one flag that sends what a person types off the phone, so “all” never turns it on.
 * `taxReturns` is here because Sahil wants tax returns “off as a form completely under a flag” (2027-01-01), and the
 * IRS's Fact Graph with them. On, it fetches about a megabyte of the IRS's rules.
 */
export const SHELVED: readonly Feature[] = ['accountClaim', 'askUsai', 'taxReturns'];

/**
 * The features a link names. “all” is every idea that has a start: a shelved one has to be named itself. A name that
 * is not a feature is ignored, so an old link still opens the wallet.
 */
export function featuresIn(text: string | null | undefined): Feature[] {
  const names = (text ?? '').split(',').map((name) => name.trim());
  const all = names.includes('all');
  return FEATURES.filter((feature) => names.includes(feature) || (all && !SHELVED.includes(feature)));
}
