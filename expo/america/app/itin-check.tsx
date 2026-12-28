import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Stamp } from '../../src/components/cards';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Rise } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { Intro, Sheet, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { finishVerification, usePersona } from '../../src/store';
import { C, type } from '../../src/theme';

/**
 * The IRS is the agency that holds the record, so the IRS is the one asked. It answers yes or no to what the
 * chip says. The passport it saw when it issued the number may have been renewed since, so the passport number
 * is allowed to differ: the name, the birth date and the country still have to match.
 */
export default function ItinCheck() {
  const person = usePersona();
  const since = person.itin?.since ?? '';
  const sources: Source[] = [
    { title: 'Your ITIN', sub: 'On file with the IRS in your name', icon: 'calc', result: 'Match' },
    { title: 'Name, birth date, country', sub: 'Chip against your ITIN application', icon: 'person', result: 'Match' },
    { title: 'Passport number', sub: `On your ${since} application`, icon: 'doc', result: 'Renewed', tone: 'plain' },
  ];
  const [done, setDone] = useState(false);
  const step = useAnswers(sources.length, {
    onDone() {
      setDone(true);
      feel('success', 'success');
    },
  });
  const finish = () => {
    finishVerification('itin');
    router.replace('/itin-done');
  };
  return (
    <Screen
      title="IRS record check"
      nav="close"
      lead={done ? 'A renewed passport does not hold you up.' : 'The IRS answers yes or no. It sends no records.'}
      actions={<Button primary label={done ? 'Finish verifying' : 'Asking the IRS'} busy={!done} onPress={finish} sound="send" />}>
      <Intro>Asking the IRS whether the person on the chip is the person it gave this ITIN to.</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={sources} step={step} />
      </View>
      {done ? (
        <Rise from={10}>
          <Sheet mt={14}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              <Stamp size={44} fill={C.blue} check="#FFFFFF" quiet />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={type(17, 22, 700)}>It is you, and the ITIN is yours</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>The chip proves the passport. The IRS ties it to your ITIN.</Txt>
              </View>
            </View>
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
