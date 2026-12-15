import { Redirect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useAnswers, type Source } from '../components/checks';
import { StepMark } from '../components/controls';
import { Mark, Portrait } from '../components/marks';
import { Action, Body, Close, gray, ink, LoginHeader, Page, Title } from '../components/portal/page';
import { IconTile, Row, Status, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow, returnToIRS } from '../navigation';
import { methods, options, type Method } from '../proof/options';
import { usePersona } from '../store';
import { type } from '../theme';

export default function Alternative() {
  const { method } = useLocalSearchParams<{ method: Method }>();
  if (!methods.includes(method)) return <Redirect href="/" />;
  return <Check key={method} method={method} />;
}

function Check({ method }: { method: Method }) {
  const [started, setStarted] = useState(false);
  const short = useShort();
  const person = usePersona();
  const focused = useIsFocused();
  const option = options[method];
  const sources: Source[] = [
    ...option.checks,
    { title: 'Login.gov', sub: 'Identity verification', left: <Mark name="login" />, result: 'Verified' },
  ];
  const step = useAnswers(started ? sources.length : 0, { onLast: () => feel('success', 'success') });
  const done = started && step === sources.length;
  useEffect(() => {
    if (!done || !focused) return;
    const timer = setTimeout(() => returnToIRS(method), 1250);
    return () => clearTimeout(timer);
  }, [done, focused, method]);
  return (
    <Page title={option.title} header={<LoginHeader right={<Close onPress={closeFlow} />} />} enter={false}>
      <View style={{ padding: 20, gap: short ? 13 : 20 }}>
        <View accessibilityLiveRegion="polite"><Title>{done ? 'Identity verified' : option.title}</Title></View>
        <Body>{done ? 'Returning you to the IRS…' : option.intro}</Body>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Portrait size={short ? 46 : 56} />
          <View style={{ flex: 1 }}>
            <Txt style={type(17, 23, 700, ink)}>{person.name}</Txt>
            <Txt style={type(15, 20, 400, gray)}>{option.title}</Txt>
          </View>
        </View>
        <View style={{ borderColor: '#C6CBD2', borderWidth: 1, borderRadius: 10 }}>
          <View accessibilityLiveRegion="polite">
            {sources.slice(0, started ? sources.length : option.checks.length).map((check, i) => (
              <Row
                first={i === 0}
                key={check.title}
                left={check.left ?? <IconTile name={check.icon ?? 'id'} />}
                title={check.title}
                sub={check.sub}
                right={!started ? null : step > i ? <Status>{check.result}</Status> : <StepMark state={step === i ? 'busy' : 'idle'} />}
              />
            ))}
          </View>
        </View>
        {!started ? <>
          <Body small>{option.note}</Body>
          <Action label={option.tryIt} onPress={() => setStarted(true)} />
          <Body small>Once verified, you’ll share your name and account identifier to sign in to the IRS.</Body>
        </> : null}
      </View>
    </Page>
  );
}
