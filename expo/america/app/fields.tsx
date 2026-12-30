import { View } from 'react-native';

import { StateTile } from '../../src/components/marks';
import { blue, Body, Close, ink, Link, Page, Title } from '../../src/components/portal/daylight';
import { Txt } from '../../src/components/ui';
import { closeFlow } from '../../src/navigation';
import { dcql, docType, requested, withheld } from '../../src/proof/mdl';
import { type } from '../../src/theme';
import { useWalletId } from '../components/wallet-id';

// This page is the phone’s wallet’s, not America’s, so it keeps its daylight at night.
const hair = 'rgba(13,20,36,0.09)';

function List({ items }: { items: [string, string][] }) {
  return (
    <View style={{ borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 15, paddingVertical: 4 }}>
      {items.map(([key, label], i) => (
        <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 35, gap: 6, borderTopWidth: i ? 1 : 0, borderColor: hair }}>
          <Txt style={type(13.5, 19, 500, ink)}>{label}</Txt>
          <Txt style={type(13.5, 19, 600, blue)}>{key}</Txt>
        </View>
      ))}
    </View>
  );
}

function Section({ children }: { children: string }) {
  return <Txt accessibilityRole="header" aria-level={2} style={type(16, 22, 700, ink)}>{children}</Txt>;
}

export default function Fields() {
  const query = dcql.credentials[0];
  const { kind, code, from, signer } = useWalletId();
  return (
    <Page title="Data fields" scrollLabel="Credential field list" enter={false} background="#E7F0F6" header={
      <View style={{ paddingHorizontal: 18, height: 58, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#D9E9F0' }}>
        <StateTile size={33} code={code} />
        <Txt style={[type(17, 23, 600, ink), { flex: 1 }]}>Your phone’s wallet</Txt>
        <Close onPress={closeFlow} />
      </View>
    }>
      <View style={{ padding: 18, gap: 12 }}>
        <Title>Data fields</Title>
        <Body small>{`America asks for five fields on this device. Your phone’s wallet shares only those from ${kind === 'license' ? 'the license the DMV signed. The names are the mobile license standard’s.' : 'the credential Utah signed. Utah hasn’t chosen a final format, so these names follow the mobile license standard.'}`}</Body>
        <Section>Requested by America</Section>
        <List items={query.claims.map(({ path }) => [path[1], requested[path[1] as keyof typeof requested]])} />
        <Body small>The number identifies the record. Expiration checks that it’s current. Only your name and birth date stay on your account.</Body>
        <Section>Left out of this request</Section>
        <List items={Object.entries(withheld)} />
        <Section>Online presentation</Section>
        <View style={{ borderRadius: 12, backgroundColor: '#FFFFFF', padding: 16, gap: 5 }}>
          <Txt style={type(15, 20, 700, ink)}>ISO/IEC TS 18013-7:2025</Txt>
          <Txt style={type(14, 20, 500, ink)}>{`ISO/IEC 18013-5 · ${query.format}`}</Txt>
          <Txt style={type(14, 20, 500, ink)}>{`Document · ${docType}`}</Txt>
          <Txt style={type(14, 20, 500, ink)}>{`Namespace · ${query.claims[0].path[0]}`}</Txt>
        </View>
        <Body small>{`America checks ${signer} ES256 signature and the digest of each field to make sure nothing changed. It doesn’t contact ${from} to do it.`}</Body>
        <Link label="Done" onPress={closeFlow} center />
      </View>
    </Page>
  );
}
