import { View } from 'react-native';

import { Action, gray, ink } from '../components/portal/page';
import { Txt } from '../components/ui';
import { type } from '../theme';
import { AGENCIES, type AgencyId } from './facts';
import { AgencyMark } from './receipt';

export const clipLabel = (agency: AgencyId) => `Open ${AGENCIES[agency].name}`;

export function ClipCard({ agency, does, open, cancel }: { agency: AgencyId; does: string; open: () => void; cancel: () => void }) {
  const name = agency === 'login' ? 'Login.gov' : AGENCIES[agency].name;
  return (
    <View style={{ flex: 1, minHeight: 440, justifyContent: 'flex-end', padding: 10, backgroundColor: '#5B6472' }}>
      <View accessibilityRole="summary" style={{ backgroundColor: '#FFFFFF', borderRadius: 28, padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <AgencyMark agency={agency} size={48} />
          <View style={{ flex: 1 }}>
            <Txt accessibilityRole="header" style={type(20, 25, 700, ink)}>{name}</Txt>
            <Txt style={type(14, 19, 500, gray)}>{does}</Txt>
          </View>
        </View>
        <Action label="Open" onPress={open} />
        <Action outline label="Not now" onPress={cancel} />
        <Txt style={[type(12.5, 17, 500, gray), { textAlign: 'center' }]}>{`App Clip · A small part of the ${agency === 'login' ? 'Login' : name} app. Nothing to install. Stand-in, concept, sample data.`}</Txt>
      </View>
    </View>
  );
}
