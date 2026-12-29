import { router } from 'expo-router';
import { View } from 'react-native';

import { Tap } from '../../src/components/motion';
import { blue, Body, box, Close, edge, gray, ink, Link, Masthead, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { methods, options } from '../../src/proof/options';
import { usePersona } from '../../src/store';
import { look, type } from '../../src/theme';

export default function Ways() {
  const short = useShort();
  const { itin } = usePersona();
  return (
    <Page title="Other ways to verify" header={<Masthead right={<Close onPress={closeFlow} />} />} enter={false}>
      <View style={{ padding: 20, gap: short ? 10 : 18 }}>
        <Title>Other ways to verify</Title>
        <Body>Choose another way to verify your identity.</Body>
        <View style={[box, { overflow: 'hidden' }]}>
          {methods.map((method, i) => {
            const { title, sub, icon } = options[method];
            return (
              <Tap key={method} accessibilityRole="button" accessibilityLabel={`${title} ${sub}`} onPress={() => (itin && method === 'agency' ? router.push('/itin') : router.push({ pathname: '/alternative', params: { method } }))}
                highlight={look().night ? '#FFFFFF14' : '#E6F3FF'} scale={0.99} style={{ flexDirection: 'row', gap: 13, alignItems: 'center', minHeight: short ? 66 : 78, borderTopWidth: i ? 1 : 0, borderColor: edge, paddingVertical: 9, paddingHorizontal: 16 }}>
                <Icon name={icon} size={25} color={blue} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt style={type(17, 22, 700, ink)}>{title}{' '}</Txt>
                  <Txt style={type(14, 19, 400, gray)}>{sub}</Txt>
                </View>
                <Icon name="next" color={blue} size={20} />
              </Tap>
            );
          })}
        </View>
        <Link label="Where mobile IDs are available" onPress={() => router.push('/coverage')} />
        <Body small>Missing documents? Contact the agency you’re trying to reach to ask about other options.</Body>
      </View>
    </Page>
  );
}
