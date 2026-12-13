import { useLocalSearchParams } from 'expo-router';

import { cardholder, type CardId } from '../data';
import { useCard, usePersona } from '../store';
import { FullCard } from './cards';

type Props = {
  id: Exclude<CardId, 'refund'>;
  compact?: boolean;
  height?: number;
  stamp?: boolean;
};

export function CredentialCard({ id, compact, height, stamp }: Props) {
  const { added, carried } = useLocalSearchParams<{ added?: string; carried?: string }>();
  const card = useCard(id);
  const person = usePersona();
  const stamped = stamp || !!added;
  return (
    <FullCard
      height={height}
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
