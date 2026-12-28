import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CardTile } from '../../src/components/cards';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Rise } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Row, Sheet, Status } from '../../src/components/ui';
import { ALL_CARDS, CARDS, type CardId } from '../../src/data';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { addPass, usePersona, useWallet } from '../../src/store';

/** The agency that answers for each card. */
const HOLDER: Record<Exclude<CardId, 'refund' | 'medicaid' | 'income'>, string> = {
  passport: 'State Department',
  license: 'State DMV',
  family: 'Social Security',
  veteran: 'Veterans Affairs',
  itin: 'Internal Revenue Service',
  employee: 'Treasury',
  cac: 'Defense Department',
  parks: 'National Park Service',
};

/**
 * The wallet asks each agency what it holds in this person's name. Most answers are cards already here. One is
 * new: the Park Service gives veterans and service members a free pass, and another agency can confirm who they are.
 */
export default function Sweep() {
  const short = useShort();
  const person = usePersona();
  const { order } = useWallet();
  // What was true when the screen opened, so the list does not change under the reader once the pass is added.
  const [cards] = useState(order);
  const pass = person.pass;
  const hasPass = cards.includes('parks') || !pass;
  const held = ALL_CARDS.filter((c): c is keyof typeof HOLDER => Object.hasOwn(HOLDER, c) && c !== 'parks' && c !== 'family' && cards.includes(c));
  const sources: Source[] = [
    ...held.map((c): Source => ({ left: <CardTile id={c} />, title: c === 'license' ? person.license.issuer : HOLDER[c], sub: CARDS[c].title, result: 'In wallet', tone: 'plain' })),
    ...(pass ? [{ title: HOLDER.parks, sub: CARDS.parks.title, left: <CardTile id="parks" />, result: hasPass ? 'In wallet' : 'New', tone: hasPass ? 'plain' : 'new' } satisfies Source] : []),
  ];
  const [done, setDone] = useState(false);
  const step = useAnswers(sources.length, {
    onDone() {
      setDone(true);
      feel(hasPass ? 'tick' : 'success', hasPass ? 'light' : 'success');
    },
  });
  const found = done && !hasPass;
  const add = () => {
    addPass();
    router.replace({ pathname: '/parks', params: { added: '1' } });
  };
  return (
    <Screen
      reveal={found ? 1 : 0}
      title="Check for cards"
      nav="close"
      lead={!done ? 'Each agency answers for its own records.' : found ? `Only your ${person.id === 'jordan' ? 'veteran' : 'active duty'} status goes to Parks.` : 'Nothing new today. Check again any time.'}
      actions={!done ? <Button primary label="Asking the agencies" busy /> : found ? <Button primary label="Add the pass" onPress={add} sound="send" /> : <Button primary label="Done" onPress={closeFlow} sound="back" />}>
      {short ? null : <Intro>Looking for cards in your name.</Intro>}
      <View style={{ marginTop: short ? 8 : 16 }}>
        <Answers sources={sources} step={step} />
      </View>
      {found && pass ? (
        <Rise from={10}>
          <Heading>New for you</Heading>
          <Sheet>
            <Row first minHeight={68} left={<CardTile id="parks" />} title={pass.kind} sub={short ? pass.why : `${pass.why} · ${pass.from} confirms it`} right={<Status>Free</Status>} />
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
