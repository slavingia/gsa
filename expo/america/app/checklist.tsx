import { router } from 'expo-router';
import { View } from 'react-native';

import { inPhone, openApp } from '../../src/apps/phone';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { askAgency, leaveForAgency, useWallet } from '../../src/store';
import { b64u } from '../../src/online/b64';
import { agencyApp, ownAddress } from '../../src/verifier/apps';
import { C, type } from '../../src/theme';
import { sampleMark } from '../../src/verifier/channel';
import { clipLabel } from '../../src/verifier/clip';
import { AGENCIES, attributeKey, type AgencyId } from '../../src/verifier/facts';
import { askBytes, newAsk } from '../../src/verifier/handoff';
import { useRecords } from '../../src/verifier/mine';
import { agenciesOf, appName, itemFact, itemLabel, needFor, readNeed } from '../../src/verifier/need';
import { OFFICES, standing as stand } from '../../src/verifier/programs';
import { AgencyMark } from '../../src/verifier/receipt';

export default function Checklist() {
  const { errand, facts, apps } = useWallet();
  const records = useRecords();
  const short = useShort();
  const read = readNeed(errand?.need);
  if (!read.ok || !read.program) {
    const newer = !read.ok && read.why === 'newer';
    return (
      <Screen title={newer ? 'Update to read this' : 'Can’t read this code'} nav="close" mark={sampleMark} lead="Nothing was opened or sent."
        actions={<Button primary label="Open Your proofs" onPress={() => router.replace('/proofs')} />}>
        <Sheet mt={16} style={{ padding: 18 }}>
          <Txt style={type(16, 22, 500)}>{newer ? 'This code uses a newer format than this app knows. Your proofs still work as they are.'
            : read.ok ? 'This code names a program this app doesn’t know. Ask the office what it needs.' : 'The code is damaged or was changed.'}</Txt>
        </Sheet>
      </Screen>
    );
  }
  const { program, need, listed } = read;
  const routes = needFor(program, need.office, need.source).routes;
  const agencies = agenciesOf(routes);
  const standing = stand(program, records, facts);
  const todo = standing.state === 'missing' ? agencies.filter((a) => standing.agencies.includes(a)) : [];
  const asked = agencies.filter((a) => a !== 'login');
  const done = asked.filter((a) => facts.includes(a)).length;
  const next = todo[0];
  const empty = asked.find((a) => facts.includes(a) && !routes.flat().some((item) => itemFact(item).agency === a && records?.attributes[attributeKey(itemFact(item))]));
  const open = (agency: AgencyId) => {
    if (!records) return;
    const wanted = routes.flat().map(itemFact);
    if (agencyApp(agency) && leaveForAgency(newAsk(agency, records.subject, wanted, ownAddress()))) return;
    const ask = newAsk(agency, records.subject, wanted);
    askAgency(ask);
    // The IRS has an app on this phone. It opens with the request, and its signed answer comes back the same way.
    if (agency === 'irs' && inPhone && apps.includes('irs')) return openApp('irs', 'share', { ask: b64u(askBytes(ask)) });
    router.push('/agency');
  };
  const ready = standing.state === 'met';
  const login = apps.includes('login');
  const lead = errand?.refused ?? (ready ? 'Ready. You meet what can be checked here.'
    : next ? `Step ${done + 1} of ${asked.length}. You approve in each agency’s app.`
    : empty ? 'This can’t be checked here. The office decides.' : 'Not met by the checked facts. The office decides.');
  const action = ready
    ? <Button primary icon="qr" label="Get your code" onPress={() => router.replace({ pathname: '/program', params: need.source === 'w' ? { id: program.id, at: String(need.office), site: '1' } : { id: program.id, at: String(need.office) } })} />
    : next ? <Button primary label={apps.includes(next) ? `Open the ${appName(next)}` : clipLabel(next)} onPress={() => open(next)} sound="send" />
    : <Button primary label="Done" onPress={() => closeFlow('/proofs')} sound="back" />;
  return (
    <Screen title={program.name} nav="close" mark={login ? sampleMark : 'App Clip · ' + sampleMark} lead={lead} actions={action}>
      <Sheet mt={short ? 8 : 16} style={{ padding: 16, gap: 2 }}>
        <Txt style={type(16, 22, 600)}>{`${OFFICES[need.office]} asks for this`}</Txt>
        <Txt style={type(13.5, 19, 500, C.ink2)}>{need.source === 'w' ? 'From a website link · Not signed' : 'From a printed code · Not signed'}</Txt>
      </Sheet>
      <Heading>{asked.length ? `${done} of ${asked.length} agencies answered` : 'Nothing to collect'}</Heading>
      <Sheet>
        {agencies.map((agency, i) => {
          const a = AGENCIES[agency];
          const items = routes.flat().filter((item, at, all) => itemFact(item).agency === agency && all.findIndex((other) => other.code === item.code) === at);
          const held = facts.includes(agency);
          const found = held && records && items.some((item) => records.attributes[attributeKey(itemFact(item))]);
          const here = apps.includes(agency);
          const state = held ? (found ? 'Have it' : 'No record') : agency === next ? (here ? 'Open app' : 'App Clip') : 'Not needed yet';
          const sub = items.map(itemLabel).join(' · ');
          return (
            <Row key={agency} first={i === 0} minHeight={64} left={<AgencyMark agency={agency} size={36} />} title={a.full} sub={sub}
              label={`${a.full}. ${sub}. ${state}`}
              right={held ? <Status color={found ? undefined : C.ink2}>{state}</Status> : agency === next ? <Status color={C.blue}>{state}</Status> : <Status color={C.ink2}>{ready ? 'Not needed' : 'Later'}</Status>}
              onPress={!held && agency === next ? () => open(agency) : undefined} />
          );
        })}
      </Sheet>
      {next ? (
        <Sheet mt={10}>
          <Row first minHeight={56} title={apps.includes(next) ? `Don’t have the ${appName(next)}?` : 'App Clip won’t open?'} sub="Ask through your Login.gov sign-in instead." right={chevron}
            onPress={() => router.push({ pathname: '/proof-source', params: { agency: next } })} />
        </Sheet>
      ) : null}
      {next && !apps.includes(next) ? <Note>{`The ${appName(next)} isn’t on this phone, so a small part of it opens. Nothing to install.`}</Note> : null}
      {!ready && !next ? (
        <Sheet mt={10} style={{ padding: 16 }}>
          <Txt style={type(15.5, 22, 500)}>{!empty ? 'The facts on file don’t meet this requirement. The office may count things an agency record doesn’t show, so you can still apply with paper.' : `${AGENCIES[empty].name} has no record for you, so this can’t be checked here. You can still apply with paper.`}</Txt>
        </Sheet>
      ) : null}
      {!listed ? <Note>{`This code lists something different from the usual ${program.name} requirements. The app uses the usual list.`}</Note> : null}
      <Note>{login ? `${program.caveat} You can stop and come back from Your proofs.` : `${program.caveat} This is a small part of the America app. Get the app to keep these proofs for next time.`}</Note>
      <View style={{ height: 8 }} />
    </Screen>
  );
}
