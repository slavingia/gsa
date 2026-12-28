import { View } from 'react-native';

import { Body, Close, ink, Link, LoginHeader, Page, Title } from '../../src/components/portal/page';
import { Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { C, type } from '../../src/theme';

const states = [
  'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
  'Delaware', 'Georgia', 'Hawaii', 'Illinois', 'Iowa', 'Kentucky',
  'Louisiana', 'Maryland', 'Mississippi', 'Montana', 'New Mexico', 'New York',
  'North Dakota', 'Ohio', 'Oklahoma', 'Utah', 'Virginia', 'West Virginia',
];

export default function Coverage() {
  const short = useShort();
  return (
    <Page title="Mobile IDs by state" scrollLabel="State programs and population" header={<LoginHeader right={<Close onPress={closeFlow} />} />} enter={false}>
      <View style={{ padding: 20, gap: short ? 10 : 16 }}>
        <Title>Mobile IDs by state</Title>
        <Body>52.3% of people in the 50 states and DC live outside these 24 states. Support varies by phone, wallet and service.</Body>
        <Txt style={type(16, 21, 700, ink)}>State programs · December 13, 2026</Txt>
        <View style={{ flexDirection: 'row', gap: 15 }}>
          {[states.slice(0, 12), states.slice(12)].map((column) => (
            <View key={column[0]} style={{ flex: 1 }}>
              {column.map((state, i) => (
                <View key={state} style={{ paddingVertical: short ? 2 : 4, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
                  <Txt style={type(15, 20, 500)}>{state}</Txt>
                </View>
              ))}
            </View>
          ))}
        </View>
        <Body small>Utah’s mobile license program ends January 1, 2027. Its State-Endorsed Digital Identity is a separate program. Puerto Rico also offers mobile ID and is outside this population count.</Body>
        <Body small>Programs from AAMVA and state sites. July 2025 Census estimates count residents of all ages, regardless of enrollment.</Body>
        <Link label="Done" onPress={closeFlow} center />
      </View>
    </Page>
  );
}
