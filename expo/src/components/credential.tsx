import { useLocalSearchParams } from 'expo-router';

import { FullCard } from './cards';
import type { Design, Details } from './faces/geometry';

type Props = {
  id: Design;
  details?: Details;
  compact?: boolean;
  height?: number;
  stamp?: boolean;
  child?: string;
};

export function CredentialCard({ id, details, compact, height, stamp, child }: Props) {
  const { added, carried } = useLocalSearchParams<{ added?: string; carried?: string }>();
  const stamped = stamp || !!added;
  return (
    <FullCard
      design={id}
      details={details}
      child={child}
      height={height}
      compact={compact}
      arrive={carried || added ? 'drop' : 'rise'}
      stamp={stamped}
      delay={stamped ? 120 : 0}
    />
  );
}
