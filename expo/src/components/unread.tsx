// How anything unread is marked, the way a phone does it: a count on the tab and on the row that leads there, and a
// dot beside each message. No line says how many are new.
import { View } from 'react-native';

import { C, look, type } from '../theme';
import { Txt } from './ui';

/** How many are unread. The control it sits on says so in words, so it is hidden from a screen reader. */
export function Count({ n }: { n: number }) {
  return (
    <View aria-hidden testID="unread" style={{ minWidth: 19, height: 19, borderRadius: 9.5, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: look().night ? '#D7373F' : C.red }}>
      <Txt style={type(12, 15, 700, '#FFFFFF')}>{n > 99 ? '99+' : n}</Txt>
    </View>
  );
}

/** The dot beside a message nobody has opened, in the margin where Mail keeps it. */
export function Dot() {
  return <View aria-hidden style={{ position: 'absolute', left: 4, top: '50%', width: 7.5, height: 7.5, marginTop: -3.75, borderRadius: 3.75, backgroundColor: C.blue }} />;
}
