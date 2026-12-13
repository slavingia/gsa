import { View } from 'react-native';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Sheet, Txt } from '../components/ui';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { C, type } from '../theme';

const states = [
  'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
  'Delaware', 'Georgia', 'Hawaii', 'Illinois', 'Iowa', 'Kentucky',
  'Louisiana', 'Maryland', 'Mississippi', 'Montana', 'New Mexico', 'New York',
  'North Dakota', 'Ohio', 'Oklahoma', 'Utah', 'Virginia', 'West Virginia',
];

export default function Coverage() {
  const short = useShort();
  return (
    <Screen
      title="Mobile IDs by state"
      nav="back"
      scrollLabel="State programs and population"
      actions={<Button label="Done" onPress={closeFlow} />}>
      <Intro>52.3% of people in the 50 states and DC live outside these 24 states. Support varies by phone, wallet and service.</Intro>
      <Heading>State programs · December 13, 2026</Heading>
      <Sheet style={{ paddingHorizontal: 16, paddingVertical: 6, flexDirection: 'row' }}>
        {[states.slice(0, 12), states.slice(12)].map((column) => (
          <View key={column[0]} style={{ flex: 1 }}>
            {column.map((state, i) => (
              <View key={state} style={{ paddingVertical: short ? 3 : 4, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
                <Txt style={type(15, 20, 500)}>{state}</Txt>
              </View>
            ))}
          </View>
        ))}
      </Sheet>
      <Note>Utah’s program ends January 1, 2027. Puerto Rico also offers mobile ID and is outside this population count.</Note>
      <Note>Programs from AAMVA and state sites. July 2025 Census estimates count residents of all ages, regardless of enrollment.</Note>
    </Screen>
  );
}
