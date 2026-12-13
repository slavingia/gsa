import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Rise } from '../components/motion';
import { Screen } from '../components/screen';
import { Heading, Intro, MiniCard, Row, Sheet, Status } from '../components/ui';
import { ALL_CARDS, CARDS, type CardId } from '../data';
import { feel } from '../feel';
import { useShort } from '../frame';
import { addPass, usePersona, useWallet } from '../store';

/** The agency that answers for each card. */
const HOLDER: Record<Exclude<CardId, 'refund'>, string> = {
  passport: 'State Department',
  license: 'State DMV',
  family: 'Social Security',
  veteran: 'Veterans Affairs',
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
  const { order, passAdded } = useWallet();
  // What was true when the screen opened, so the list does not change under the reader once the pass is added.
  const [start] = useState(() => ({ held: ALL_CARDS.filter((c): c is keyof typeof HOLDER => c !== 'refund' && c !== 'parks' && order.includes(c)), had: passAdded }));
  const sources: Source[] = [
    ...start.held.map((c): Source => ({ title: HOLDER[c], sub: CARDS[c].title, result: 'In wallet', tone: 'plain' })),
    { title: HOLDER.parks, sub: CARDS.parks.title, icon: 'doc', result: start.had ? 'In wallet' : 'New', tone: start.had ? 'plain' : 'new' },
  ];
  const [done, setDone] = useState(false);
  const step = useAnswers(sources.length, () => {
    setDone(true);
    feel(start.had ? 'tick' : 'success', start.had ? 'light' : 'success');
  });
  const found = done && !start.had;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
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
      actions={!done ? <Button primary label="Asking the agencies" busy /> : found ? <Button primary label="Add the pass" onPress={add} sound="send" /> : <Button primary label="Done" onPress={close} sound="back" />}>
      {short ? null : <Intro>Looking for cards in your name.</Intro>}
      <View style={{ marginTop: short ? 8 : 16 }}>
        <Answers sources={sources} step={step} />
      </View>
      {found ? (
        <Rise from={10}>
          <Heading>New for you</Heading>
          <Sheet>
            <Row first minHeight={68} left={<MiniCard icon="doc" bg={CARDS.parks.bg} />} title={person.pass.kind} sub={short ? person.pass.why : `${person.pass.why} · ${person.pass.from} confirms it`} right={<Status>Free</Status>} />
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
