// A card you can show a little of or all of. Its screen lets you choose how much, and says what a checker
// would then see and what stays in the wallet.
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { cardholder, type Ask, type Copyable, type Persona } from '../data';
import { useShort } from '../frame';
import { show, useAnswer, useCard, usePersona } from '../store';
import { C } from '../theme';
import { FullCard } from './cards';
import { Segmented } from './controls';
import { Button } from './glass';
import { ToPhone } from './phone';
import { Rise } from './motion';
import { Screen } from './screen';
import { chevron, Heading, IconTile, Row, Sheet, Status } from './ui';

export type Mode = {
  /** The name on the switch. */
  label: string;
  /** The claim, as it reads before "confirmed", and a short list of what goes with it. */
  what: string;
  shown: string;
  /** The whole card is shown, so the code does not say "only". */
  all?: boolean;
  lead: string;
  rows: { title: string; sub: string; says: 'Yes' | 'Valid' | 'Shown' | 'Hidden' }[];
  /** Each line the checker reads, worked out for the person holding the card. */
  facts: (person: Persona) => [string, string][];
  /** What stays in the wallet. */
  kept?: string;
};

type Props = {
  id: Exclude<Copyable, 'person'>;
  title: string;
  /** Who stands behind the answer, as it reads after "Verified by". */
  by: string;
  modes: Mode[];
  /** A request that this card answers. It is listed on the card while this person has it. */
  ask?: Ask['id'];
  /** More about the card, under the list. */
  children?: ReactNode;
};

export function DiscloseScreen({ id, title, by, modes, ask, children }: Props) {
  const short = useShort();
  const person = usePersona();
  const card = useCard(id);
  // Carried here out of the pocket, the card is set down from the hand. Tapped, it rises out of the pocket.
  // A card that has just been added is set down too, and the seal is stamped on it.
  const { carried, added } = useLocalSearchParams<{ carried?: string; added?: string }>();
  const [at, setAt] = useState(0);
  const mode = modes[at];
  const request = person.asks.find((a) => a.id === ask);
  const answer = useAnswer(ask);
  const code = () => {
    show({ what: mode.what, shown: mode.shown, all: mode.all, by, photo: true, facts: mode.facts(person), kept: mode.kept });
    router.push('/present');
  };
  return (
    <Screen
      title={title}
      nav="back"
      backSound="cardIn"
      right={<ToPhone card={id} />}
      lead={mode.lead}
      card={<FullCard height={short ? 112 : 176} compact={short} arrive={carried || added ? 'drop' : 'rise'} stamp={!!added} delay={added ? 120 : 0} bg={card.bg} ink={card.face.ink} title={card.title} label={card.face.label} value={cardholder(id, person)} labelColor={card.face.labelColor} fields={card.face.fields} />}
      actions={<Button primary label="Show a code" onPress={code} />}>
      <View style={{ marginTop: short ? 10 : 12 }}>
        <Segmented label="How much to show" options={modes.map((m) => m.label)} index={at} onChange={setAt} />
      </View>
      <Heading mt={12}>They will see</Heading>
      <Rise key={mode.label} from={6}>
        <Sheet>
          {mode.rows.map((r, i) => (
            <Row key={r.title} first={i === 0} minHeight={58} title={r.title} sub={r.sub} right={<Status color={r.says === 'Hidden' ? C.ink2 : C.green}>{r.says}</Status>} />
          ))}
        </Sheet>
      </Rise>
      {request ? (
        <Sheet mt={10}>
          {!answer ? (
            <Row first minHeight={62} left={<IconTile name={request.icon} />} title={request.title} sub={request.sub} right={chevron} onPress={() => router.push(`/${request.id}`)} />
          ) : (
            <Row first minHeight={62} left={<IconTile name={request.icon} />} title={request.title} sub={answer === 'Declined' ? 'Nothing shared.' : 'You answered today.'} right={<Status color={answer === 'Declined' ? C.ink2 : C.green}>{answer}</Status>} />
          )}
        </Sheet>
      ) : null}
      {children}
    </Screen>
  );
}
