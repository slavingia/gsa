import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Icon, Txt } from '../components/ui';
import { C, type } from '../theme';
import { Door, Hall } from './door';
import { Wordmark } from './marks';
import { Denim } from './ui';

const WAIT = 700;
const MARK = 240;

const TURNS: [heard: boolean, text: string][] = [
  [true, 'Good morning. What would you like to do today?'],
  [false, 'Show me what is new.'],
  [true, 'Nothing needs your attention right now. I will tell you here when something does.'],
  [false, 'Thanks. Remind me on Friday.'],
  [true, 'Done. I will bring it up on Friday morning.'],
];

function Face() {
  return (
    <Denim>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Wordmark width={MARK} />
      </View>
    </Denim>
  );
}

function Placeholder({ onReplay }: { onReplay: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Hall>
      <View style={{ paddingTop: Math.max(insets.top, 10) + 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Tap accessibilityRole="button" accessibilityLabel="Browser harness: play the door again" sound={null} hap={null} onPress={onReplay} style={{ height: 40, borderRadius: 20, paddingLeft: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,0.1)' }}>
          <Icon name="replay" size={16} sw={2.2} color="rgba(255,255,255,0.8)" />
          <Txt style={type(12, 16, 700, 'rgba(255,255,255,0.8)')}>Browser harness</Txt>
        </Tap>
        <View aria-hidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="person" size={20} color="#FFFFFF" />
        </View>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel="Browser harness: a placeholder conversation, a composer and a profile button" style={{ flex: 1 }}>
        <View aria-hidden style={{ flex: 1, paddingTop: 8 }}>
          {TURNS.map(([heard, text]) => (
            <View
              key={text}
              style={
                heard
                  ? { alignSelf: 'flex-start', marginLeft: 16, marginRight: 40, marginTop: 10, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 14 }
                  : { alignSelf: 'flex-end', maxWidth: '84%', marginRight: 16, marginTop: 10, borderRadius: 20, borderBottomRightRadius: 6, backgroundColor: C.blue, paddingHorizontal: 16, paddingVertical: 12 }
              }>
              <Txt style={type(16, 22, heard ? 400 : 500, heard ? C.ink : '#FFFFFF')}>{text}</Txt>
            </View>
          ))}
        </View>
        <View aria-hidden style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 14) + 8 }}>
          <View style={{ minHeight: 54, borderRadius: 27, backgroundColor: '#FFFFFF', paddingLeft: 20, paddingRight: 6, flexDirection: 'row', alignItems: 'center' }}>
            <Txt style={[type(16, 22, 400, '#6B7385'), { flex: 1 }]}>Ask anything</Txt>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#9AA5B8', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="up" size={20} sw={2.4} color="#FFFFFF" />
            </View>
          </View>
        </View>
      </View>
    </Hall>
  );
}

function Take({ onReplay }: { onReplay: () => void }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const wait = setTimeout(() => setOpen(true), WAIT);
    return () => clearTimeout(wait);
  }, []);
  return (
    <View testID={opened ? 'door-opened' : 'door'} style={{ flex: 1 }}>
      <Door open={open} onOpened={() => setOpened(true)} front={<Face />}>
        <Placeholder onReplay={onReplay} />
      </Door>
    </View>
  );
}

export function Doorway() {
  const [take, setTake] = useState(0);
  return <Take key={take} onReplay={() => setTake(take + 1)} />;
}
