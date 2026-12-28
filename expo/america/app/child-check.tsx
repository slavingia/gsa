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
import { addChild, usePersona } from '../../src/store';
import { C, type } from '../../src/theme';

const SOURCES: Source[] = [
  { title: 'Social Security', sub: 'A parent on the birth record', icon: 'doc', result: 'Match' },
  { title: 'Internal Revenue Service', sub: 'A dependent on your tax return', icon: 'calc', result: 'Match' },
  { title: 'Department of State', sub: 'A parent on the passport', icon: 'building', result: 'No record', tone: 'plain' },
];

/**
 * The records check. Each agency answers whether its records show this parent and this child together. It takes
 * two that agree, so a child with no passport is not held up by the agency that has never heard of them.
 */
export default function ChildCheck() {
  const child = usePersona().nextChild;
  const [done, setDone] = useState(false);
  const step = useAnswers(SOURCES.length, {
    onDone() {
      setDone(true);
      feel('success', 'success');
    },
  });
  const add = () => {
    addChild();
    router.replace('/child-done');
  };
  return (
    <Screen
      title="Records check"
      nav="close"
      lead={done ? `${child.first} has no passport, so State has no record.` : 'Agencies send answers and keep the records.'}
      actions={<Button primary label={done ? `Add ${child.first} to Family` : 'Checking records'} busy={!done} onPress={add} sound="send" />}>
      <Intro>{`Asking who has you on record as ${child.first}’s parent.`}</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={SOURCES} step={step} />
      </View>
      {done ? (
        <Rise from={10}>
          <Sheet mt={14}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              <Stamp size={44} fill={C.blue} check="#FFFFFF" quiet />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={type(17, 22, 700)}>2 of 3 sources agree</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>{`That is enough to add ${child.first} to your Family card.`}</Txt>
              </View>
            </View>
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
