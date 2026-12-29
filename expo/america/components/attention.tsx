// The one thing on Home that needs the person: records that disagree, a question someone is waiting on, a tax return
// to confirm. It is an alert with something to do, at the top of the screen (Sahil, 2026-12-28: a chip beside the
// greeting was too easy to miss). On a short screen it keeps its title and its button and leaves the detail to the
// screen it opens.
import { View } from 'react-native';

import { Tap } from '../../src/components/motion';
import { chevron, Icon, Txt, useSurface } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { ALERT, look } from '../../src/look';
import { C, type } from '../../src/theme';

type Props = {
  title: string;
  /** What is the matter, in a line. */
  about: string;
  /** The word on the button. Without one the alert is only a status, such as a correction an agency is checking. */
  action?: string;
  onPress: () => void;
};

export function Attention({ title, about, action, onPress }: Props) {
  const short = useShort();
  const l = look();
  // Something to do is a warm slip, solid so it reads on any sky. A status is a sheet like the others.
  const surface = useSurface();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`${title}. ${about}${action ? ` ${action}` : ''}`} onPress={onPress} scale={0.985} style={{ marginHorizontal: 20, marginTop: short ? 2 : 14 }}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: action ? 12 : 14, paddingVertical: short ? 8 : 13, borderRadius: 18 }, action ? { backgroundColor: ALERT.slip, borderWidth: 1, borderColor: ALERT.edge } : surface]}>
        <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: action ? ALERT.mark : l.tile }}>
          <Icon name={action ? 'alert' : 'clock'} size={action ? 22 : 19} sw={action ? 2.6 : 2} color={action ? ALERT.onMark : C.blue} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Txt style={type(16, 21, 600)}>{title}</Txt>
          {short ? null : <Txt style={type(13.5, 18, 400, action ? ALERT.words : C.ink2)}>{about}</Txt>}
        </View>
        {action ? (
          <View style={{ height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: 'center', backgroundColor: l.fill }}>
            <Txt style={type(14.5, 18, 600, l.onFill)}>{action}</Txt>
          </View>
        ) : chevron}
      </View>
    </Tap>
  );
}
