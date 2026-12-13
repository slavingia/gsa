import { useLocalSearchParams } from 'expo-router';

import { cardholder, type CardId } from '../data';
import { useShort } from '../frame';
import { useCard, usePersona } from '../store';
import { FullCard } from './cards';
import type { Details } from './document';

type Props = {
  id: Exclude<CardId, 'refund'>;
  details?: Details;
  compact?: boolean;
  height?: number;
  stamp?: boolean;
};

export function CredentialCard({ id, details, compact, height, stamp }: Props) {
  const { added, carried } = useLocalSearchParams<{ added?: string; carried?: string }>();
  const card = useCard(id);
  const short = useShort();
  const person = usePersona();
  const stamped = stamp || !!added;
  return (
    <FullCard
      design={id === 'license' && person.id === 'jordan' ? 'utah' : undefined}
      details={details}
      height={height ?? (compact && id === 'license' && person.id === 'jordan' ? (short ? 148 : 205) : undefined)}
      compact={compact}
      arrive={carried || added ? 'drop' : 'rise'}
      stamp={stamped}
      delay={stamped ? 120 : 0}
      bg={card.bg}
      ink={card.face.ink}
      title={card.title}
      label={card.face.label}
      value={cardholder(id, person)}
      labelColor={card.face.labelColor}
      fields={card.face.fields}
    />
  );
}
