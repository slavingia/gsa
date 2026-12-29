import { Redirect, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Share, View } from 'react-native';

import { Chip } from '../../src/components/controls';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Icon, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { useFrame, useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { recordPrepared, useWallet } from '../../src/store';
import { onPage } from '../../src/look';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { checkProof, deskBytes, linkFragment, prepare, readDesk, type Desk } from '../../src/verifier/bundle';
import { browser, openDesk, proofLink, sampleMark } from '../../src/verifier/channel';
import { codeSize, Expiry, Harness, Scanner, useExpiry, type Capture } from '../../src/verifier/code';
import { AGENCIES, fact, type AgencyId } from '../../src/verifier/facts';
import { useRecords } from '../../src/verifier/mine';
import { Approval, Display } from '../../src/verifier/optics';
import { COUNTERS, needText, OFFICES, program as find, resolve, standing as stand, type Program } from '../../src/verifier/programs';
import { modules } from '../../src/verifier/qr';
import { agencyOf, held, matches, source, topic, type Answer, type Question } from '../../src/verifier/questions';
import { AgencyMark } from '../../src/verifier/receipt';
import { Page } from '../../src/components/portal/daylight';
import { DESK, DeskHeader, Result, type Seen } from '../components/desk-result';

type Made = { bytes: Uint8Array; expires: number; answers: Answer[]; office: number; fresh: boolean; link?: string };

function proves(q: Question) {
  const f = fact(q.fact);
  if (f.shape === 'value') return `Household size, shown as a number`;
  return topic(q);
}

function ShowCode({ program, made, again }: { program: Program; made: Made; again: () => void }) {
  const frame = useFrame();
  const short = useShort();
  const focused = useIsFocused();
  const [over, setOver] = useState(false);
  const demo = program.id === 'between-jobs';
  useExpiry(made.expires, useCallback(() => setOver(true), []));
  const matrix = useMemo(() => modules('proof', made.bytes), [made.bytes]);
  const size = codeSize(frame, short, matrix.length, 388);
  const count = made.answers.length;
  // One phone is both sides here: the desk's page checks these same bytes, with nothing handed to it but the code.
  const [seen, setSeen] = useState<Seen | null>(null);
  if (seen) return (
    <Page title="What the county sees" header={<DeskHeader />} enter={false}>
      <Result {...seen} next="Back to America" again={() => { router.dismissAll(); router.navigate('/'); }} />
    </Page>
  );
  if (over) return (
    <Screen title="Code expired" followup nav="close" mark={sampleMark} lead="A code lasts five minutes." actions={<Button primary label={`Make a new code with ${UNLOCK}`} onPress={again} />}>
      <Sheet mt={16} style={{ padding: 18 }}>
        <Txt style={type(16, 22, 500)}>The old code can’t be checked any more. A new one takes a second.</Txt>
      </Sheet>
    </Screen>
  );
  return (
    <Screen title="Show this code" followup nav="close" mark={sampleMark} lead="Made just now. Nothing else is in this code."
      actions={demo ? <Button primary label="See what the county sees" onPress={() => setSeen({ result: checkProof(made.bytes, { office: DESK }), at: Date.now() })} />
        : <Button primary label="Done" onPress={() => closeFlow('/proofs')} sound="back" />}>
      <Sheet mt={short ? 6 : 16} style={{ paddingTop: short ? 12 : 18, paddingBottom: short ? 8 : 12, gap: short ? 6 : 12, alignItems: 'center' }}>
        <View style={{ alignSelf: 'stretch', paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt style={type(18, 23, 700)}>{program.name}</Txt>
            <Txt style={type(14, 19, 500, C.ink2)}>{`${count} ${count === 1 ? 'answer' : 'answers'} · ${made.fresh ? 'For this desk only' : OFFICES[made.office]}`}</Txt>
          </View>
          <Expiry expires={made.expires} />
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={`QR code for ${program.name}, ${count} answers`} style={{ width: size, height: size, backgroundColor: '#FFFFFF' }}>
          {focused ? <Display matrix={matrix} size={size} /> : null}
        </View>
      </Sheet>
      <Txt style={[onPage(15, 21, 500, 'text'), { textAlign: 'center', marginTop: short ? 8 : 16 }]}>
        {made.fresh ? 'Only the desk you scanned can accept it.' : 'Anyone who copies it has five minutes. Show ID if asked.'}
      </Txt>
      {demo ? null : <Harness label="Open the desk’s page" onPress={openDesk} />}
    </Screen>
  );
}

function ShowLink({ program, made }: { program: Program; made: Made & { link: string } }) {
  const [state, setState] = useState<'ready' | 'shared' | 'copied' | 'failed'>('ready');
  const send = async () => {
    try {
      await Share.share({ message: made.link });
      setState('shared');
    } catch {
      try {
        await navigator.clipboard.writeText(made.link);
        setState('copied');
      } catch {
        setState('failed');
      }
    }
  };
  const until = new Date(made.expires).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const label = { ready: 'Share the link', shared: 'Shared', copied: 'Link copied', failed: 'Couldn’t share. Try again' }[state];
  return (
    <Screen title="Link ready" followup nav="close" mark={sampleMark} lead="Send it only to the office you mean."
      actions={<Button primary icon="export" label={label} onPress={send} sound="send" />}>
      <Sheet mt={16}>
        <Row first minHeight={58} title={program.name} sub={`${made.answers.length} answers · ${OFFICES[made.office]}`} right={<Status>Ready</Status>} />
        <Row minHeight={58} title="Works until" sub="Then it can’t be checked" right={<Status color={C.ink2}>{until}</Status>} />
        <Row minHeight={58} title="Where the proof sits" sub="In the link itself, after the #. No server holds it." right={<Status color={C.ink2}>{`${made.link.length.toLocaleString('en-US')} characters`}</Status>} />
      </Sheet>
      <Note>Anyone who gets the link can check it until then. It names no one.</Note>
      <Harness label="Open the link" onPress={() => window.open(made.link, '_blank', 'noopener')} />
    </Screen>
  );
}

export default function ProgramScreen() {
  const { id, at, site } = useLocalSearchParams<{ id: string; at?: string; site?: string }>();
  const { facts } = useWallet();
  const records = useRecords();
  const short = useShort();
  const program = find(id);
  const [office, setOffice] = useState(() => (OFFICES[Number(at)] ? Number(at) : 0));
  const [desk, setDesk] = useState<Desk | null>(null);
  const [face, setFace] = useState<'code' | 'link' | null>(null);
  const [scanning, setScanning] = useState(false);
  const [made, setMade] = useState<Made>();
  const [failed, setFailed] = useState(false);
  const read = (bytes: Uint8Array): Capture | null => {
    const found = readDesk(bytes);
    return found ? { label: OFFICES[found.office], finish: () => { setDesk(found); setScanning(false); return true; } } : null;
  };
  if (!program) return <Redirect href="/proofs" />;
  const standing = stand(program, records, facts);
  const people = facts.includes('irs') ? records?.attributes['irs.household']?.value : undefined;

  const make = (link: boolean) => {
    setFace(null);
    if (!records || standing.state !== 'met') return;
    try {
      const bound = !link && desk && readDesk(deskBytes(desk)) ? desk : null;
      const bytes = prepare(records, { program, route: standing.route, office, link, desk: bound });
      const result = checkProof(bytes, { desk: bound });
      if (!result.ok) return setFailed(true);
      setFailed(false);
      recordPrepared(program.name, OFFICES[result.office], result.answers, link);
      setMade({ bytes, expires: result.expires, answers: result.answers, office: result.office, fresh: result.fresh, link: link ? proofLink(linkFragment(bytes)) : undefined });
    } catch {
      setFailed(true);
    }
  };

  if (made?.link) return <ShowLink program={program} made={{ ...made, link: made.link }} />;
  if (made) return <ShowCode program={program} made={made} again={() => { setMade(undefined); setFace('code'); }} />;

  const head = (
    <Sheet mt={short ? 8 : 16} style={{ padding: 16, gap: 2 }}>
      <Txt style={type(16, 22, 600)}>{program.what}</Txt>
      <Txt style={type(13.5, 19, 500, C.ink2)}>{`Decided by: ${program.decides.charAt(0).toLowerCase()}${program.decides.slice(1)}`}</Txt>
    </Sheet>
  );

  if (standing.state !== 'met') {
    return (
      <Screen title={program.name} nav="back" mark={sampleMark} lead={standing.state === 'missing' ? 'Add one more proof to check this.' : 'Not met from what’s here. The office decides.'}>
        {head}
        {program.routes.map((route, r) => {
          const questions = resolve(route, people);
          return (
            <View key={route.label}>
              <Heading>{program.routes.length > 1 ? `${r ? 'Or' : 'Either'}: ${route.label}` : route.label}</Heading>
              <Sheet>
                {route.needs.map((need, i) => {
                  const f = fact(need.fact);
                  const agency = f.agency;
                  const q = questions?.[i];
                  const attribute = q && records && facts.includes(agency) ? held(records, q) : undefined;
                  const state = !facts.includes(agency) ? 'add' : !attribute ? 'none' : q && matches(q, attribute.value) ? 'met' : 'unmet';
                  const title = f.shape === 'value' ? 'Household size' : need.percent !== undefined ? '2025 adjusted gross income' : topic(q ?? { fact: need.fact });
                  const sub = needText(need, people) ?? AGENCIES[agency].name;
                  return (
                    <Row key={need.fact} first={i === 0} minHeight={58} left={<AgencyMark agency={agency} size={32} />} title={title} sub={need.percent !== undefined ? `${AGENCIES[agency].name} · ${sub}` : sub}
                      label={`${title}. ${state === 'add' ? `Add ${AGENCIES[agency].name}` : state}`}
                      right={state === 'add' ? <Status color={C.blue}>{`Add ${AGENCIES[agency].name}`}</Status> : state === 'met' ? <Status>Met</Status> : <Status color={C.ink2}>{state === 'none' ? 'No record' : 'Not met'}</Status>}
                      onPress={state === 'add' ? () => router.push({ pathname: '/proof-source', params: { agency } }) : undefined} />
                  );
                })}
              </Sheet>
            </View>
          );
        })}
        <Note>{program.caveat}</Note>
      </Screen>
    );
  }

  const { questions } = standing;
  const agencies = [...new Set(questions.map(agencyOf))] as AgencyId[];
  return (
    <Screen title={program.name} nav="back" mark={sampleMark}
      lead={failed ? 'Couldn’t make the code. Try again.' : desk ? `Bound to ${OFFICES[desk.office]}.` : 'You meet what can be checked here.'}
      overlay={face ? <Approval onPassed={() => make(face === 'link')} onCancel={() => setFace(null)} />
        : scanning ? <Scanner side="desk" title="Scan the desk’s code" failure="Use the code on the desk’s own page." read={read} cancel={() => setScanning(false)} /> : null}
      actions={(
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Button primary icon="qr" label={`Show code with ${UNLOCK}`} busy={face === 'code'} onPress={() => setFace('code')} sound="send" />
          </View>
          {browser && !desk ? (
            <View style={{ width: site ? 112 : 96 }}>
              <Button label={site ? 'To site' : 'Link'} accessibilityLabel={site ? 'Send back to the site' : 'Send as a link'} disabled={!!face} onPress={() => setFace('link')} />
            </View>
          ) : null}
        </View>
      )}>
      {head}
      <Heading>{`The code proves · ${agencies.length} ${agencies.length === 1 ? 'agency' : 'agencies'}`}</Heading>
      <Sheet>
        {questions.map((q, i) => (
          <Row key={q.fact} first={i === 0} minHeight={58} left={<AgencyMark agency={agencyOf(q)} size={32} />} title={proves(q)}
            sub={fact(q.fact).shape === 'value' ? `${source(q)} · They see ${people}` : `${source(q)} · They see Yes`}
            right={<Icon name="check" size={20} color={C.green} sw={2.4} />} />
        ))}
      </Sheet>
      <Heading>Made for</Heading>
      {desk ? (
        <Sheet><Row first minHeight={56} title={OFFICES[desk.office]} sub="You scanned this desk’s code. Only it can accept yours." right={<Status>Bound</Status>} /></Sheet>
      ) : (
        <Sheet style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Made for" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
            {COUNTERS.map((name, i) => <Chip key={name} role="radio" label={name} selected={office === i} onPress={() => setOffice(i)} />)}
          </View>
          <Row first minHeight={50} title="Scan the desk’s code instead" sub="Ties your code to that desk, right now." right={<Icon name="qr" size={20} color={C.blue} />} onPress={() => setScanning(true)} />
        </Sheet>
      )}
      <Note>{`${program.caveat} The office decides.`}</Note>
    </Screen>
  );
}
