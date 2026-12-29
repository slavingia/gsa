import { useLocalSearchParams } from 'expo-router';

import { CARDS } from '../data';
import { useShort } from '../frame';
import { FullCard } from './cards';
import { standing, type Design, type Details } from './faces/geometry';

type Props = {
  id: Design;
  details?: Details;
  /** Smaller than it stands in the wallet, on a screen that shows a copy of it among other things. */
  compact?: boolean;
  stamp?: boolean;
  child?: string;
};

/**
 * A credential at the top of its own screen, as tall as it stands in the wallet. Opened from the wallet, `from` names
 * the card that glided here, so it is in place already and only what this screen prints differently changes.
 */
export function CredentialCard({ id, details, compact, stamp, child }: Props) {
  const { added, from } = useLocalSearchParams<{ added?: string; from?: string }>();
  const short = useShort();
  const stamped = stamp || !!added;
  const glided = !added && !!from && (Object.hasOwn(CARDS, from) || from === 'account');
  return (
    <FullCard
      design={id}
      details={details}
      child={child}
      height={compact ? undefined : standing(id, short) ?? Infinity}
      compact={compact}
      arrive={glided ? 'here' : added ? 'drop' : 'rise'}
      was={glided ? (from as Design) : undefined}
      stamp={stamped}
      delay={stamped ? 120 : 0}
    />
  );
}
