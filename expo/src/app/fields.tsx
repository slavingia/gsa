import { View } from 'react-native';

import { Mark } from '../components/marks';
import { Body, Close, Link, Page, Title } from '../components/portal/page';
import { Txt } from '../components/ui';
import { closeFlow } from '../navigation';
import { dcql, docType, requested, withheld } from '../proof/mdl';
import { C, type } from '../theme';

function List({ items }: { items: [string, string][] }) {
  return (
    <View style={{ borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 15, paddingVertical: 4 }}>
      {items.map(([key, label], i) => (
        <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 35, gap: 6, borderTopWidth: i ? 1 : 0, borderColor: C.hair }}>
          <Txt style={type(13.5, 19, 500)}>{label}</Txt>
          <Txt style={type(13.5, 19, 600, C.blue)}>{key}</Txt>
        </View>
      ))}
    </View>
  );
}

function Section({ children }: { children: string }) {
  return <Txt accessibilityRole="header" aria-level={2} style={type(16, 22, 700)}>{children}</Txt>;
}

export default function Fields() {
  const query = dcql.credentials[0];
  return (
    <Page title="Data fields" scrollLabel="Mobile license field list" enter={false} background="#E7F0F6" header={
      <View style={{ paddingHorizontal: 18, height: 58, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#D9E9F0' }}>
        <Mark name="get" size={33} />
        <Txt style={[type(17, 23, 600), { flex: 1 }]}>GET Mobile ID</Txt>
        <Close onPress={closeFlow} />
      </View>
    }>
      <View style={{ padding: 18, gap: 12 }}>
        <Title>Data fields</Title>
        <Body small>Login.gov uses OpenID4VP 1.0 to request six fields on this device. GET Mobile ID shares only those fields in a signed mobile document.</Body>
        <Section>Requested by Login.gov</Section>
        <List items={query.claims.map(({ path }) => [path[1], requested[path[1] as keyof typeof requested]])} />
        <Body small>The number identifies the record. Expiration checks that it’s current. The photo is for the match. Only your name and birth date stay on your account.</Body>
        <Section>Left out of this request</Section>
        <List items={Object.entries(withheld)} />
        <Section>Online presentation</Section>
        <View style={{ borderRadius: 12, backgroundColor: '#FFFFFF', padding: 16, gap: 5 }}>
          <Txt style={type(15, 20, 700)}>ISO/IEC TS 18013-7:2025</Txt>
          <Txt style={type(14, 20, 500)}>{`ISO/IEC 18013-5 · ${query.format}`}</Txt>
          <Txt style={type(14, 20, 500)}>{`Document · ${docType}`}</Txt>
          <Txt style={type(14, 20, 500)}>{`Namespace · ${query.claims[0].path[0]}`}</Txt>
        </View>
        <Body small>Login.gov checks the issuer’s ES256 signature and the digest of each field to make sure nothing changed.</Body>
        <Link label="Done" onPress={closeFlow} center />
      </View>
    </Page>
  );
}
