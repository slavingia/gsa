import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Action, Body, gray, green, ink, Link, Page, Title } from '../../src/components/portal/daylight';
import { Icon, Txt } from '../../src/components/ui';
import { arrivedProof } from '../../src/store';
import { type } from '../../src/theme';
import { checkProof, deskBytes, deskCode, shown, type Checked, type Desk } from '../../src/verifier/bundle';
import { needUrl, openLink } from '../../src/verifier/channel';
import { agencyApp } from '../../src/verifier/apps';
import { needFor, needText, opens } from '../../src/verifier/need';
import { Scanner, type Capture } from '../../src/verifier/code';
import { AGENCIES } from '../../src/verifier/facts';
import { Display } from '../../src/verifier/optics';
import { OFFICES, PROGRAMS, type Program } from '../../src/verifier/programs';
import { linkModules, modules } from '../../src/verifier/qr';
import { agencyOf, topic } from '../../src/verifier/questions';
import { AgencyMark } from '../../src/verifier/receipt';

const OFFICE = 1;
const KEY = 'login-sample-desk-seen';

function remembered() {
  try {
    return new Set<string>(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]'));
  } catch {
    return new Set<string>();
  }
}

const seen = remembered();

function remember() {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify([...seen].slice(-200)));
  } catch {}
}

const WHY = {
  expired: ['This code has expired', 'Ask them to show a new one. A code lasts five minutes and a link lasts a day.'],
  replayed: ['Already checked here', 'This page has seen this exact code before. Ask them to make a new one.'],
  'other-desk': ['Made for a different desk', 'Their code names another office, or another desk’s code. Ask them to make one for this desk.'],
  invalid: ['Not a proof this page can check', 'The code is damaged or changed. Nothing was accepted.'],
};

function Header() {
  return (
    <View style={{ minHeight: 60, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#D6D7D9' }}>
      <Txt style={type(16, 21, 700, ink)}>{OFFICES[OFFICE]}</Txt>
      <Txt style={type(12.5, 17, 500, gray)}>Checker page · Concept, sample data</Txt>
    </View>
  );
}

function ago(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const [count, unit] = seconds < 60 ? [seconds, 'second'] : seconds < 3600 ? [Math.round(seconds / 60), 'minute'] : [Math.round(seconds / 3600), 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

type Seen = { result: Checked; at: number };

function run(bytes: Uint8Array, desk: Desk | null): Seen {
  const result = checkProof(bytes, { desk, seen, office: OFFICE });
  remember();
  return { result, at: Date.now() };
}

function Result({ result, at, again }: Seen & { again: () => void }) {
  if (!result.ok) {
    const [title, body] = WHY[result.why];
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <Title>{title}</Title>
        <Body>{body}</Body>
        <Action label="Check another" onPress={again} />
      </View>
    );
  }
  const { program, answers, fresh, link, minted, expires } = result;
  const route = program.routes[result.route].label;
  const when = link ? `Sent as a link, made ${ago(at - minted)}. Good until ${new Date(expires).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
    : fresh ? `Made for this desk ${ago(at - minted)}.`
    : `Made ${ago(at - minted)}, not for this desk alone. Check a photo ID.`;
  return (
    <View style={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: green, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={20} color="#FFFFFF" sw={2.6} />
        </View>
        <Txt style={type(14, 19, 700, green)}>{fresh ? 'Checked · fresh' : 'Checked'}</Txt>
      </View>
      <Title>{program.name}</Title>
      <Body>{`Meets the checked requirement: ${route.charAt(0).toLowerCase()}${route.slice(1)}.`}</Body>
      <View accessibilityRole="list" accessibilityLabel="Answers" style={{ borderWidth: 1, borderColor: '#D6D7D9', borderRadius: 6 }}>
        {answers.map(({ question, value }, i) => (
          <View key={question.fact} accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderColor: '#D6D7D9' }}>
            <AgencyMark agency={agencyOf(question)} size={32} />
            <View style={{ flex: 1 }}>
              <Txt style={type(16, 21, 600, ink)}>{topic(question)}</Txt>
              <Txt style={type(13.5, 18, 500, gray)}>{`Signed by ${AGENCIES[agencyOf(question)].name} · Valid now`}</Txt>
            </View>
            <Txt style={type(16, 21, 700, green)}>{value === undefined ? 'Yes' : String(value)}</Txt>
          </View>
        ))}
      </View>
      <Body small>{when}</Body>
      <Body small>Nothing else was shared: no name, no amount, no record. Your office decides.</Body>
      <Action label="Check another" onPress={again} />
    </View>
  );
}

const POSTERS = ['energy', 'lifeline', 'snap', 'property-tax'].map((id) => PROGRAMS.find((p) => p.id === id)!);

function Poster({ close }: { close: () => void }) {
  const focused = useIsFocused();
  const [program, setProgram] = useState<Program>(POSTERS[0]);
  const need = needFor(program, OFFICE, 'd');
  const to = opens(need.routes);
  const app = to.app === 'agency' ? agencyApp(to.agency) : null;
  const link = app ? `${app}?need=${needText(need)}` : needUrl(needText(need));
  const matrix = useMemo(() => linkModules(link), [link]);
  return (
    <View style={{ padding: 20, gap: 14 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Program" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {POSTERS.map((p) => <Link key={p.id} label={p === program ? `${p.name} ✓` : p.name} onPress={() => setProgram(p)} />)}
      </View>
      <View style={{ borderWidth: 2, borderColor: ink, padding: 18, gap: 10, alignItems: 'center' }}>
        <Txt style={type(13, 18, 700, gray)}>{OFFICES[OFFICE]}</Txt>
        <Txt accessibilityRole="header" style={[type(24, 29, 700, ink), { textAlign: 'center' }]}>{`Applying for ${program.name}?`}</Txt>
        <Txt style={[type(15, 21, 500, ink), { textAlign: 'center' }]}>Point your phone’s camera here to see what to bring. You can prove it from your phone.</Txt>
        <View accessible accessibilityRole="image" accessibilityLabel={`What you need for ${program.name}`} style={{ width: 196, height: 196, backgroundColor: '#FFFFFF' }}>
          {focused ? <Display matrix={matrix} size={196} /> : null}
        </View>
        <Txt style={[type(12, 17, 500, gray), { textAlign: 'center' }]}>{`${link.length} characters. It says what is asked and holds nothing about you. Paper records are welcome too.`}</Txt>
      </View>
      <Link center label="Browser harness: open it as a phone’s camera would" onPress={() => openLink(link)} />
      <Action outline label="Back to checking" onPress={close} />
    </View>
  );
}

export default function DeskPage() {
  const focused = useIsFocused();
  const [desk, setDesk] = useState<Desk | null>(null);
  const [scanning, setScanning] = useState(false);
  const [poster, setPoster] = useState(false);
  const [found, setFound] = useState<Seen | null>(() => arrivedProof ? run(arrivedProof, null) : null);
  const check = useCallback((bytes: Uint8Array, current: Desk | null) => {
    setFound(run(bytes, current));
    setScanning(false);
    setDesk(null);
  }, []);
  useEffect(() => {
    if (!desk) return;
    const timer = setTimeout(() => setDesk(null), Math.max(0, desk.issued + shown - Date.now()));
    return () => clearTimeout(timer);
  }, [desk]);
  const read = useCallback((bytes: Uint8Array): Capture => ({ label: 'Code read. Checking here.', finish: () => { check(bytes, desk); return true; } }), [check, desk]);
  const matrix = useMemo(() => desk && modules('desk', deskBytes(desk)), [desk]);
  return (
    <Page title="Check a proof" header={<Header />} enter={false}>
      {scanning ? <Scanner side="proof" title="Scan their code" failure="That isn’t a proof code. Nothing was accepted." read={read} cancel={() => setScanning(false)} /> : null}
      {poster ? <Poster close={() => setPoster(false)} /> : found ? <Result {...found} again={() => setFound(null)} /> : (
        <View style={{ padding: 20, gap: 14 }}>
          <Title>Check a proof</Title>
          <Body>{matrix ? 'Have them scan this first. Their code is then made for this desk, right now.' : 'Ask the person to show the code from their America app. This page checks it here and sends nothing anywhere.'}</Body>
          {matrix ? (
            <View accessible accessibilityRole="image" accessibilityLabel="This desk’s code" style={{ alignSelf: 'center', width: 232, height: 232, backgroundColor: '#FFFFFF' }}>
              {focused && !scanning ? <Display matrix={matrix} size={232} /> : null}
            </View>
          ) : null}
          <Action label="Scan their code" onPress={() => setScanning(true)} />
          {matrix ? null : <Action outline label="Show this desk’s code first" onPress={() => setDesk(deskCode(OFFICE))} />}
          {matrix ? null : <Action outline label="Show what you need" onPress={() => setPoster(true)} />}
          <Body small>You will see yes-or-no answers and the agency behind each. You won’t see a name, an amount or a record.</Body>
        </View>
      )}
    </Page>
  );
}
