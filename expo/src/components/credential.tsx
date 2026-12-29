import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { useShort } from '../frame';
import { FullCard } from './cards';
import { standing, type Design, type Details } from './faces/geometry';
import { handedOver, printed, same, useGlided } from './handover';

type Props = {
  id: Design;
  details?: Details;
  /** Smaller than it stands in the wallet, on a screen that shows a copy of it among other things. */
  compact?: boolean;
  stamp?: boolean;
  child?: string;
};

/**
 * A credential at the top of its own screen, as tall as it stands in the wallet. Opened from the wallet, the card
 * glided here: it is in place already, printed as the wallet handed it over, and only what this screen prints
 * differently changes. This screen says how it prints the card, so the wallet takes the same print back.
 */
export function CredentialCard({ id, details, compact, stamp, child }: Props) {
  const { added } = useLocalSearchParams<{ added?: string }>();
  const short = useShort();
  const stamped = stamp || !!added;
  const glided = useGlided();
  const [was] = useState(() => {
    const handed = glided ? handedOver() : null;
    return handed && !same(handed, { design: id, details }) ? handed : undefined;
  });
  useFocusEffect(
    useCallback(() => {
      if (!compact) printed({ design: id, details });
    }, [compact, details, id]),
  );
  return (
    <FullCard
      design={id}
      details={details}
      child={child}
      height={compact ? undefined : standing(id, short) ?? Infinity}
      compact={compact}
      arrive={glided ? 'here' : added ? 'drop' : 'rise'}
      was={was}
      stamp={stamped}
      delay={stamped ? 120 : 0}
    />
  );
}
