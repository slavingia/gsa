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
import { addPass, usePersona, useWallet } from '../store';

/** The agency that answers for each card. */
const HOLDER: Record<CardId, string> = {
  passport: 'Department of State',
  license: 'State DMV',
  family: 'Social Security',
  veteran: 'Veterans Affairs',
  employee: 'Treasury',
  cac: 'Department of Defense',
  parks: 'National Park Service',
  itin: 'Internal Revenue Service',
};

/**
 * The wallet asks each agency what it holds in this person's name. Most answers are cards already here. One is
 * new: the Park Service gives veterans and service members a free pass, and another agency can confirm who they are.
 */
export default function Sweep() {
  const person = usePersona();
  const { order, passAdded } = useWallet();
  // What was true when the screen opened, so the list does not change under the reader once the pass is added.
  const [start] = useState({ held: ALL_CARDS.filter((c) => c !== 'parks' && order.includes(c)), had: passAdded });
  const sources: Source[] = [
    ...start.held.map((c): Source => ({ title: HOLDER[c], sub: CARDS[c].title, result: 'In your wallet', tone: 'plain' })),
    ...(person.pass ? [{ title: HOLDER.parks, sub: CARDS.parks.title, icon: 'doc', result: start.had ? 'In your wallet' : 'New', tone: start.had ? 'plain' : 'new' } satisfies Source] : []),
  ];
  const [done, setDone] = useState(false);
  const step = useAnswers(sources.length, () => {
    setDone(true);
    feel(nothing ? 'tick' : 'success', nothing ? 'light' : 'success');
  });
  const pass = person.pass;
  const nothing = start.had || !pass;
  const found = done && !nothing;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const add = () => {
    addPass();
    router.replace({ pathname: '/parks', params: { added: '1' } });
  };
  return (
    <Screen
      title="Check for cards"
      nav="close"
      lead={!done ? 'Each agency answers for its own records.' : found && pass ? `The Park Service learns one thing: ${pass.proof.toLowerCase()}.` : 'Nothing new today. The wallet asks again each time you sign in.'}
      actions={!done ? <Button primary label="Asking the agencies" busy /> : found ? <Button primary label="Add the pass" onPress={add} sound="send" /> : <Button primary label="Done" onPress={close} sound="back" />}>
      <Intro>Asking what each agency holds in your name.</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={sources} step={step} />
      </View>
      {found && pass ? (
        <Rise from={10}>
          <Heading>New for you</Heading>
          <Sheet>
            <Row first minHeight={68} left={<MiniCard icon="doc" bg={CARDS.parks.bg} />} title={pass.kind} sub={`${pass.why} · ${pass.from} confirms it`} right={<Status>Free</Status>} />
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
