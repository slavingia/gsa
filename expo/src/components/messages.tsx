import { View } from 'react-native';

import type { Message } from '../notify/inbox';
import { when } from '../notify/model';
import { C, type } from '../theme';
import { Mark } from './marks';
import { chevron, Row, Sheet, Txt } from './ui';
import { Dot } from './unread';

/** Messages as rows. Each shows who sent it and the line that was safe to show on a lock screen. One nobody has opened has a dot. */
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
            label={`${m.read ? '' : 'Unread. '}${m.from}. ${m.title}. ${m.about}. ${time}.`}
            left={<>{m.read ? null : <Dot />}<Mark name={m.mark} size={40} /></>}
            title={m.from}
            sub={m.title}
            right={
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Txt style={type(12.5, 16, 400, C.ink2)}>{time}</Txt>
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
