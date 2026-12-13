import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Answers, useAnswers, type Source } from '../components/checks';
import { Button } from '../components/glass';
import { Mark, Portrait } from '../components/marks';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { methods, options, type Method } from '../proof/options';
import { finishVerification, usePersona, useWallet } from '../store';

export default function Alternative() {
  const { method } = useLocalSearchParams<{ method: Method }>();
  if (!methods.includes(method)) return <Redirect href="/" />;
  return <Example key={method} method={method} />;
}

function Example({ method }: { method: Method }) {
  const [started, setStarted] = useState(false);
  const { proof } = useWallet();
  const short = useShort();
  const person = usePersona();
  const focused = useIsFocused();
  const option = options[method];
  const sources: Source[] = [
    ...option.checks,
    { title: 'Login.gov', sub: 'Sample identity check', left: <Mark name="login" />, result: 'IAL2' },
  ];
  const step = useAnswers(started ? sources.length : 0, {
    onLast() {
      if (!focused) return;
      finishVerification(method);
      feel('success', 'success');
    },
  });
  const done = started && step === sources.length;
  if (proof && !done) return <Redirect href="/" />;
  return (
    <Screen
      title={done ? 'Identity verified' : option.title}
      nav={started ? 'close' : 'back'}
      lead="Only sample data. Every step is simulated."
      actions={<Button
        primary
        label={done ? 'Open my wallet' : started ? 'Verifying identity' : option.tryIt}
        busy={started && !done}
        onPress={done ? () => router.dismissTo('/') : () => setStarted(true)}
      />}>
      <Intro>{done ? `${person.first} can now answer the IRS sign-in request with one approval.` : option.intro}</Intro>
      <Sheet mt={short ? 12 : 20}>
        <Row first left={<Portrait size={short ? 44 : 56} />} title={person.name} sub={done ? option.title : 'Illustrated sample identity'} minHeight={short ? 70 : 84} />
      </Sheet>
      <Heading>{started ? 'Sample result' : 'What would happen'}</Heading>
      {started ? (
        <View><Answers sources={sources} step={step} /></View>
      ) : (
        <Sheet>
          {option.checks.map((check, i) => (
            <Row first={i === 0} key={check.title} left={<IconTile name={check.icon} />} title={check.title} sub={check.sub} />
          ))}
        </Sheet>
      )}
      <Note>{started ? 'The demo assumes the remaining identity and contact checks passed. It opens the same sample wallet for every method.' : option.note}</Note>
    </Screen>
  );
}
