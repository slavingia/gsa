// Ideas merged into the wallet that stay out of its way until someone turns them on. Each has a flag in flags.ts that
// is off in both apps. In the wallet a start that shows the idea turns its flag on, and so does a link:
// ?flags=yourProofs,sealedFacts or ?flags=all. EXPO_PUBLIC_FLAGS does the same for a build on a phone.
import { type Flag } from './flags';

export const FEATURES = ['federalCards', 'verifySomeone', 'yourProofs', 'sealedFacts', 'returnAlert', 'americaFont', 'computerSignIn', 'satellites', 'launch', 'shootingStars', 'betweenJobs', 'medicaidPassport'] as const satisfies readonly Flag[];

export type Feature = (typeof FEATURES)[number];

/** The features a link names. A name that is not a feature is ignored, so an old link still opens the wallet. */
export function featuresIn(text: string | null | undefined): Feature[] {
  const names = (text ?? '').split(',').map((name) => name.trim());
  return names.includes('all') ? [...FEATURES] : FEATURES.filter((feature) => names.includes(feature));
}
