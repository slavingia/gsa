import { View } from 'react-native';

import type { Message } from '../notify/inbox';
import { when } from '../notify/model';
import { C, type } from '../theme';
import { Mark } from './marks';
import { chevron, Row, Sheet, Txt } from './ui';

/** Messages as rows. Each shows who sent it and the line that was safe to show on a lock screen. */
export function Messages({ items, now }: { items: Message[]; now: number }) {
  return (
    <Sheet>
      {items.map((m, i) => {
        const time = when(m.at, now);
        return (
          <Row
            key={m.id}
            first={i === 0}
            minHeight={66}
            label={`${m.from}. ${m.title}. ${m.about}. ${time}.${m.read ? '' : ' New.'}`}
            left={<Mark name={m.mark} size={40} />}
            title={m.from}
            sub={m.title}
            right={
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Txt style={type(12.5, 16, m.read ? 400 : 600, m.read ? C.ink2 : C.blue)}>{time}</Txt>
                {chevron}
              </View>
            }
            onPress={m.open}
          />
        );
      })}
    </Sheet>
  );
}
