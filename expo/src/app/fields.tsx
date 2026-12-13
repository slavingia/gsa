import { View } from 'react-native';

import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, Intro, Note, Sheet, Txt } from '../components/ui';
import { closeFlow } from '../navigation';
import { dcql, docType, requested, withheld } from '../proof/mdl';
import { C, type } from '../theme';

function List({ items }: { items: [string, string][] }) {
  return (
    <Sheet style={{ paddingHorizontal: 15, paddingVertical: 4 }}>
      {items.map(([key, label], i) => (
        <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 35, gap: 6, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
          <Txt style={type(13.5, 19, 500)}>{label}</Txt>
          <Txt style={type(13.5, 19, 600, C.blue)}>{key}</Txt>
        </View>
      ))}
    </Sheet>
  );
}

export default function Fields() {
  const query = dcql.credentials[0];
  return (
    <Screen title="Data fields" scrollLabel="Mobile license field list" nav="back" actions={<Button label="Done" onPress={closeFlow} />}>
      <Intro>In this proposal Login.gov sends an OpenID4VP 1.0 request on the same phone. GET Mobile ID would return only the approved fields in a signed mobile document.</Intro>
      <Heading>Requested by Login.gov</Heading>
      <List items={query.claims.map(({ path }) => [path[1], requested[path[1] as keyof typeof requested]])} />
      <Note>The number identifies the record. Expiration checks that it’s current. The photo is for the match. Only name and birth date would stay on the account.</Note>
      <Heading>Left out of this request</Heading>
      <List items={Object.entries(withheld)} />
      <Heading>Online presentation</Heading>
      <Sheet style={{ padding: 16, gap: 5 }}>
        <Txt style={type(15, 20, 700)}>ISO/IEC TS 18013-7:2025</Txt>
        <Txt style={type(14, 20, 500)}>{`ISO/IEC 18013-5 · ${query.format}`}</Txt>
        <Txt style={type(14, 20, 500)}>{`Document · ${docType}`}</Txt>
        <Txt style={type(14, 20, 500)}>{`Namespace · ${query.claims[0].path[0]}`}</Txt>
      </Sheet>
      <Note>The app handoff is simulated. On supported browsers, Web Crypto checks six field digests and an ES256 signature on a sample mobile security object. No state keys are used.</Note>
    </Screen>
  );
}
