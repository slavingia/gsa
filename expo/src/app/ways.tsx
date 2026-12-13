import { router } from 'expo-router';

import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { methods, options } from '../proof/options';

export default function Ways() {
  return (
    <Screen title="Other ways to verify" nav="back" lead="These are sample checks. Nothing is sent.">
      <Intro>Choose an example. Each one shows how you could prove your identity without a mobile license.</Intro>
      <Heading>Use what you have</Heading>
      <Sheet>
        {methods.map((method, i) => (
          <Row
            key={method}
            first={i === 0}
            left={<IconTile name={options[method].icon} />}
            title={options[method].title}
            sub={options[method].sub}
            right={chevron}
            onPress={() => router.push({ pathname: '/alternative', params: { method } })}
          />
        ))}
      </Sheet>
      <Heading>Mobile driver licenses</Heading>
      <Sheet>
        <Row first title="Where mobile IDs are available" sub="24 states in December 2026" right={chevron} onPress={() => router.push('/coverage')} />
      </Sheet>
      <Note>Missing documents? Contact the agency you’re trying to reach to ask about other options.</Note>
    </Screen>
  );
}
