import type { ReactNode } from 'react';
import { View } from 'react-native';

import { type } from '../theme';
import { Action, gray, ink } from './portal/daylight';
import { Txt } from './ui';

type ClipSheetProps = { mark: ReactNode; name: string; does: string; note: string; open: () => void; cancel: () => void };

/** The card a phone shows before it opens an App Clip. The phone draws the real one; this is a stand-in for it. */
export function ClipSheet({ mark, name, does, note, open, cancel }: ClipSheetProps) {
  return (
    <View accessibilityRole="summary" style={{ backgroundColor: '#FFFFFF', borderRadius: 28, padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {mark}
        <View style={{ flex: 1 }}>
          <Txt accessibilityRole="header" style={type(20, 25, 700, ink)}>{name}</Txt>
          <Txt style={type(14, 19, 500, gray)}>{does}</Txt>
        </View>
      </View>
      <Action label="Open" onPress={open} />
      <Action outline label="Not now" onPress={cancel} />
      <Txt style={[type(12.5, 17, 500, gray), { textAlign: 'center' }]}>{note}</Txt>
    </View>
  );
}
