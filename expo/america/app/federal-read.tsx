import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Intro, Note } from '../../src/components/ui';
import { addCredential, readCard, type CardRead } from '../../src/federal/session';
import { feel } from '../../src/feel';
import { closeFlow } from '../../src/navigation';
import { addFederal, logCardRead, useFederal, usePersona } from '../../src/store';

const passed = (read: CardRead, ...titles: string[]) => titles.every((t) => read.result.checks.find((c) => c.title === t)?.ok === true);

export function namesOf(name: string) {
  const parts = name.split(' ');
  return { given: parts[0], family: parts[parts.length - 1] };
}

export default function FederalRead() {
  const person = usePersona();
  const { kind, card, federal } = useFederal();
  const cac = kind === 'cac';
  const [read, setRead] = useState<CardRead | 'failed' | null>(null);
  const [done, setDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let here = true;
    readCard(kind, { reader: card === 'reader' }).then(
      (r) => here && setRead(r),
      () => here && setRead('failed'),
    );
    return () => {
      here = false;
    };
  }, [kind, card]);
  const opened = read !== null && read !== 'failed';
  const genuine = opened && passed(read, 'Answered a fresh challenge', 'Certificate belongs to this card');
  const trusted = opened && passed(read, 'Issuer chains to a trusted root', 'Certificate is for card authentication', 'Certificate in date');
  const signed = opened && passed(read, 'Card identifier signed by its issuer', 'Card in date');
  const current = opened && read.result.revocation === 'good';
  const verified = opened && read.result.verified;
  const agency = opened ? read.result.agency ?? read.result.organization : cac ? 'Department of Defense' : 'Your agency';
  const sources: Source[] = [
    { title: cac ? 'Your CAC' : 'Your PIV card', sub: 'Signed a fresh challenge', icon: 'id', result: genuine ? 'Genuine' : 'Not read', tone: genuine ? 'good' : 'plain' },
    { title: agency, sub: 'Chains to the federal root', icon: 'building', result: trusted ? 'Trusted' : 'Not trusted', tone: trusted ? 'good' : 'plain' },
    { title: 'Card details', sub: 'Signed by the card’s issuer', icon: 'doc', result: signed ? 'In date' : 'Not valid', tone: signed ? 'good' : 'plain' },
    { title: 'Revocation', sub: 'The issuer was asked now', icon: 'calc', result: current ? 'Not revoked' : opened && read.result.revocation === 'revoked' ? 'Revoked' : 'No answer', tone: current ? 'good' : 'plain' },
  ];
  const step = useAnswers(read === null ? 0 : sources.length, {
    onLast() {
      if (opened) logCardRead(kind, verified ? 'Verified' : 'Refused', verified ? 'Checked with its issuer · no PIN' : 'Nothing was added');
    },
    onDone() {
      setDone(true);
      feel(verified ? 'success' : 'end', verified ? 'success' : 'warning');
    },
  });
  const add = async () => {
    setAdding(true);
    const added = await addCredential(namesOf(person.name), false).catch(() => null);
    if (added?.ok) {
      addFederal(kind, 1);
      closeFlow();
    } else {
      setAdding(false);
      setRefused(true);
    }
  };
  const held = !!federal;
  const ready = done && verified && !refused && !held;
  return (
    <Screen
      title={cac ? 'Add your CAC' : 'Add your PIV card'}
      nav="close"
      lead={!done ? 'Hold the card to the back of the phone.' : ready ? 'The PIN shows the card is yours.' : 'Nothing was added to your wallet.'}
      actions={
        ready ? (
          <>
            <Button primary label="Enter the card’s PIN" onPress={() => router.replace('/federal-pin')} />
            <Button label="Add without the PIN" busy={adding} onPress={add} sound="send" />
          </>
        ) : done ? (
          <Button primary label="Close" onPress={closeFlow} sound="back" />
        ) : (
          <Button primary label="Reading the card" busy />
        )
      }>
      <Intro>{cac ? 'The card proves itself. No one at the Defense Department is asked about you.' : 'The card proves itself. No one at your agency is asked about you.'}</Intro>
      <View style={{ marginTop: 14 }}>
        <Answers sources={sources} step={read === null ? 0 : step} />
      </View>
      {done && held ? <Note>This card is already in your wallet.</Note> : null}
      {done && !held && opened && read.result.revocation === 'revoked' ? <Note>The agency that issued this card has revoked it. Only that agency can issue a new one.</Note> : null}
      {done && !held && (read === 'failed' || refused || (opened && !verified && read.result.revocation !== 'revoked')) ? <Note>The card could not be checked all the way, so it was not added. Try again in a moment.</Note> : null}
      {ready ? <Note>Without the PIN, the wallet card says only that this phone read a valid card.</Note> : null}
    </Screen>
  );
}
