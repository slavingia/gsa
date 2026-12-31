import { router } from 'expo-router';
import { Fragment, useEffect } from 'react';
import { View } from 'react-native';

import { Tap } from '../../components/motion';
import { look as lookNow, type } from '../../theme';
import { clear, look, useFinder } from '../benefits/answers';
import { dayOf, eventIn, sorted, type Standing } from '../benefits/finder';
import { back, leave } from '../benefits/go';
import { Card, Frame, Go, Group, Note, Say } from '../benefits/parts';
import { B, FOUND_IN } from '../words';

const KINDS: Standing[] = ['likely', 'more', 'not'];
const UNDER: Record<Standing, string> = { likely: B.mayBe, more: B.answerMore, not: B.mayBecome };

export default function Results() {
  const { event, answers } = useFinder();
  useEffect(() => {
    if (!event) router.replace('/benefits');
  }, [event]);
  if (!event) return null;
  const lists = sorted(eventIn(FOUND_IN, event), answers, dayOf(new Date()));
  const restart = () => {
    clear();
    back();
  };
  return (
    <Frame title={B.potential} line={lists.likely.length ? B.decides : lists.more.length ? B.leadMore : B.leadNone} onBack={back} onDone={leave}>
      {KINDS.map((kind) =>
        lists[kind].length ? (
          <Fragment key={kind}>
            <View style={{ gap: 4 }}>
              <Group title={B[kind]} count={lists[kind].length} />
              <Note>{UNDER[kind]}</Note>
            </View>
            {
              <Card label={B[kind]}>
                {lists[kind].map((entry, index) => (
                  <Go
                    key={entry.benefit.id}
                    first={index === 0}
                    title={entry.benefit.title}
                    sub={entry.benefit.agency}
                    onPress={() => {
                      look(entry.benefit.id);
                      router.push('/benefit');
                    }}
                  />
                ))}
              </Card>
            }
          </Fragment>
        ) : null,
      )}
      <Note center>{B.notApplication}</Note>
      <Tap accessibilityRole="button" accessibilityLabel={B.clear} hitSlop={8} onPress={restart} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}>
        <Say style={[type(16, 22, 600, lookNow().title), { textDecorationLine: 'underline', textAlign: 'center' }]}>{B.clear}</Say>
      </Tap>
    </Frame>
  );
}
