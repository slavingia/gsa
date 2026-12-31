import { router } from 'expo-router';

import { choose, useFinder } from '../benefits/answers';
import { EVENT_IDS, eventIn, SOURCE } from '../benefits/finder';
import { leave } from '../benefits/go';
import { Card, Frame, Go, Note } from '../benefits/parts';
import { B, dated, fills, FOUND_IN } from '../words';

export default function Benefits() {
  useFinder();
  return (
    <Frame title={B.title} line={B.private} back={B.close} onBack={leave}>
      <Card label={B.events}>
        {EVENT_IDS.map((id, index) => {
          const event = eventIn(FOUND_IN, id);
          return (
            <Go
              key={id}
              first={index === 0}
              title={event.name}
              sub={event.about}
              onPress={() => {
                choose(id);
                router.push('/benefit-questions');
              }}
            />
          );
        })}
      </Card>
      <Note center>{`${B.notApplication}\n${fills(B.copied, dated(SOURCE.retrieved))}`}</Note>
    </Frame>
  );
}
