import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Action, Body, gray, ink, Page, Title } from '../../src/components/portal/daylight';
import { Txt } from '../../src/components/ui';
import { useWallet } from '../../src/store';
import { type } from '../../src/theme';
import { agencyApp } from '../../src/verifier/apps';
import { ClipCard, clipLabel } from '../../src/verifier/clip';
import { AGENCIES } from '../../src/verifier/facts';
import { agenciesOf, appName, itemFact, itemLabel, needFor, opens, readNeed } from '../../src/verifier/need';
import { OFFICES } from '../../src/verifier/programs';
import { AgencyMark } from '../../src/verifier/receipt';

function Header({ office }: { office: string }) {
  return (
    <View style={{ minHeight: 60, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#D6D7D9' }}>
      <Txt style={type(16, 21, 700, ink)}>{office}</Txt>
      <Txt style={type(12.5, 17, 500, gray)}>What to bring · Concept, sample data</Txt>
    </View>
  );
}

export default function NeedPage() {
  const { errand, apps } = useWallet();
  const read = readNeed(errand?.need);
  const [card, setCard] = useState(false);
  const proofs = () => router.replace('/proofs');
  if (!read.ok) {
    return (
      <Page title="What to bring" header={<Header office="A code you scanned" />} enter={false}>
        <View style={{ padding: 20, gap: 14 }}>
          <Title>{read.why === 'newer' ? 'This code is newer than this page' : 'Not a code this page can read'}</Title>
          <Body>{read.why === 'newer' ? 'Update the America app to read it. Your proofs still work as they are.' : 'The code is damaged or was changed. Nothing was opened or sent.'}</Body>
          <Action label="Open Your proofs" onPress={proofs} />
        </View>
      </Page>
    );
  }
  const { need, program, listed } = read;
  const routes = program ? needFor(program, need.office, need.source).routes : need.routes;
  const to = opens(routes);
  const direct = to.app === 'agency' && program ? to.agency : null;
  const installed = direct && apps.includes(direct);
  const own = installed ? agencyApp(direct) : null;
  const several = agenciesOf(routes).length > 1;
  const login = apps.includes('login');
  if (card) {
    return (
      <Page title="America App Clip" background="#5B6472" enter={false}>
        <ClipCard agency="america" does={`Collect proof for ${program ? program.name : 'this office'}`} open={() => router.replace('/checklist')} cancel={() => setCard(false)} />
      </Page>
    );
  }
  return (
    <Page title="What to bring" header={<Header office={OFFICES[need.office]} />} enter={false}>
      <View style={{ padding: 20, gap: 14 }}>
        <Title>{program ? program.name : 'A program this page doesn’t know'}</Title>
        <Body>{program ? `${program.what}. This is what the office checks. Your phone can prove it without handing over a record.` : 'The code lists these facts. Check with the office before you share anything.'}</Body>
        {routes.map((route, r) => (
          <View key={r} style={{ gap: 6 }}>
            {routes.length > 1 ? <Txt style={type(13, 18, 700, gray)}>{r ? 'Or' : 'Either'}</Txt> : null}
            <View accessibilityRole="list" style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6 }}>
              {route.map((item, i) => (
                <View key={item.code} accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderColor: '#D6D7D9' }}>
                  <AgencyMark agency={itemFact(item).agency} size={32} />
                  <View style={{ flex: 1 }}>
                    <Txt style={type(16, 21, 600, ink)}>{itemLabel(item)}</Txt>
                    <Txt style={type(13.5, 18, 500, gray)}>{`From ${AGENCIES[itemFact(item).agency].name}`}</Txt>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}
        {program && !listed ? <Body small>{`This code lists something different from the usual ${program.name} requirements. The usual list is shown.`}</Body> : null}
        {direct ? <Action label={installed ? `Open the ${appName(direct)}` : clipLabel(direct)} onPress={() => (own ? location.assign(`${own}?need=${errand!.need}`) : router.replace({ pathname: '/agency', params: { agency: direct, direct: '1' } }))} /> : null}
        {direct ? <Body small>{installed ? `Everything here comes from ${AGENCIES[direct].name}, so its own app can make the proof.${own ? '' : ` In this concept the ${appName(direct)} is a stand-in.`}`
          : `Everything here comes from ${AGENCIES[direct].name}. Its app isn’t on this phone, so a small part of it opens instead. Nothing to install.`}</Body> : null}
        {program ? <Action outline={!!direct} label={direct ? 'Use America instead' : login ? 'Open the America app' : 'Open America'} onPress={() => (login ? router.replace('/checklist') : setCard(true))} /> : <Action label="Open Your proofs" onPress={proofs} />}
        {program && !login ? <Body small>The America app isn’t on this phone, so a small part of it opens instead. Nothing to install.</Body> : null}
        {several ? <Body small>These facts come from more than one agency. The America app walks you through each one.</Body> : null}
        <Body small>Anyone can print a code like this, and it isn’t signed. It only says what is asked. Nothing leaves your phone until you show a code. Paper records work too.</Body>
      </View>
    </Page>
  );
}
