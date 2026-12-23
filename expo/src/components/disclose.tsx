// A card you can show a little of or all of. Its screen lets you choose how much, and says what a checker
// would then see and what stays in the wallet.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { Ask, Copyable, Persona } from '../data';
import { useShort } from '../frame';
import { show, useAnswer, usePersona, type Showing } from '../store';
import { C } from '../theme';
import { CredentialCard } from './credential';
import { Segmented } from './controls';
import { Button } from './glass';
import { ToPhone } from './phone';
import { Rise } from './motion';
import { Screen } from './screen';
import { chevron, Heading, IconTile, Row, Sheet, Status } from './ui';

type Detail = {
  title: string;
  sub: string | ((person: Persona) => string);
  says: 'Yes' | 'Valid' | 'Shown' | 'Hidden';
  onPress?: () => void;
};

function DisclosureRow({ detail, person, first }: { detail: Detail; person: Persona; first: boolean }) {
  const { title, sub, says, onPress } = detail;
  const text = typeof sub === 'string' ? sub : sub(person);
  const status = <Status color={says === 'Hidden' ? C.ink2 : C.green}>{says}</Status>;
  return (
    <Row
      first={first}
      minHeight={58}
      title={title}
      sub={text}
      label={`${title}. ${text}. ${says}`}
      onPress={onPress}
      right={onPress ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{status}{chevron}</View> : status}
    />
  );
}

export type Mode = {
  /** The name on the switch. */
  label: string;
  /** The claim, as it reads before "confirmed", and a short list of what goes with it. */
  what: string;
  shown: string;
  /** The whole card is shown, so the code does not say "only". */
  all?: boolean;
  lead: string;
  rows: Detail[];
  /** Each line the checker reads, worked out for the person holding the card. */
  facts: (person: Persona) => [string, string][];
  /** What stays in the wallet. */
  kept?: string;
};

type Props = {
  id: Exclude<Copyable, 'person'> | 'marriage';
  title: string;
  /** Who stands behind the answer, as it reads after "Verified by". */
  by: string;
  modes: Mode[];
  /** A request that this card answers. It is listed on the card while this person has it. */
  ask?: Ask['id'];
  /** More about the card, under the list. */
  children?: ReactNode;
  after?: ReactNode;
  signed?: Showing['signed'];
  /** For a signed federal ID, the details that go in the code, one list for each amount. */
  disclose?: string[][];
  photo?: boolean;
};

export function DiscloseScreen({ id, title, by, modes, ask, children, after, signed, disclose, photo = true }: Props) {
  const short = useShort();
  const person = usePersona();
  const [at, setAt] = useState(0);
  const mode = modes[at];
  const license = id === 'license';
  const book = id === 'passport';
  const details = mode.all ? 'full' : book ? (at === 0 ? 'citizenship' : 'identity') : license ? (at === 0 ? 'age' : 'driving') : 'valid';
  const height = book ? (short ? 166 : 187) : license ? (short ? 143 : 198) : short ? 145 : 205;
  const request = person.asks.find((a) => a.id === ask);
  const answer = useAnswer(ask);
  const code = () => {
    show({ source: id === 'marriage' ? undefined : id, signed, what: mode.what, shown: mode.shown, all: mode.all, by, photo, disclose: disclose?.[at], facts: mode.facts(person), kept: mode.kept });
    router.push('/present');
  };
  return (
    <Screen
      title={title}
      nav="back"
      backSound="cardIn"
      right={id === 'marriage' ? undefined : <ToPhone card={id} />}
      lead={mode.lead}
      after={after}
      card={<CredentialCard id={id} details={details} height={height} />}
      actions={<Button primary label="Show a code" onPress={code} />}>
      <View style={{ marginTop: short ? 8 : 12 }}>
        <Segmented label="How much to show" options={modes.map((m) => m.label)} index={at} onChange={setAt} />
      </View>
      {license || short ? <View style={{ height: short ? 5 : 10 }} /> : <Heading mt={12}>They will see</Heading>}
      <Rise key={mode.label} from={6}>
        <Sheet>
          {mode.rows.map((detail, i) => <DisclosureRow key={detail.title} first={i === 0} detail={detail} person={person} />)}
        </Sheet>
      </Rise>
      {request ? (
        <Sheet mt={license && short ? 5 : 10}>
          {!answer ? (
            <Row first minHeight={license && short ? 58 : 62} left={<IconTile name={request.icon} />} title={request.title} sub={request.sub} right={chevron} onPress={() => router.push(`/${request.id}`)} />
          ) : (
            <Row first minHeight={license && short ? 58 : 62} left={<IconTile name={request.icon} />} title={request.title} sub={answer === 'Declined' ? 'Nothing shared.' : 'You answered today.'} right={<Status color={answer === 'Declined' ? C.ink2 : C.green}>{answer}</Status>} />
          )}
        </Sheet>
      ) : null}
      {children}
    </Screen>
  );
}
