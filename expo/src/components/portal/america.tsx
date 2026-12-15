// America.gov as a concept: one federal site that signs in with Login.gov and, with the person's say-so, asks agencies
// for them. Its look is invented here. It is not the real America.gov.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { feel } from '../../feel';
import { useShort } from '../../frame';
import { askAmerica, goToWallet, useAmerica, usePersona, useWallet, type AmericaAgency, type AmericaTask } from '../../store';
import { type } from '../../theme';
import { Mark } from '../marks';
import { Tap } from '../motion';
import { Txt, type IconName } from '../ui';
import { Close, linkTarget, Page } from './page';

export const navy = '#0B2545';
export const blue = '#1A4480';
export const ink = '#1B1B1B';
export const gray = '#4A4F57';
export const line = '#DCDEE0';
export const paper = '#F5F6F7';

export function AmericaHeader({ right }: { right?: ReactNode }) {
  const short = useShort();
  return (
    <View>
      <View style={{ minHeight: short ? 56 : 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: navy }}>
        <View accessible accessibilityRole="image" accessibilityLabel="America.gov" style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Txt style={type(22, 28, 700, '#FFFFFF')}>America</Txt>
          <Txt style={type(22, 28, 400, '#C9D3E3')}>.gov</Txt>
        </View>
        <View style={{ flex: 1 }} />
        {right ?? <Close onPress={() => router.back()} light />}
      </View>
    </View>
  );
}

export function Button({ label, onPress, outline, children }: { label: string; onPress: () => void; outline?: boolean; children?: ReactNode }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99} highlight="#00000025"
      style={{ minHeight: 52, borderRadius: 6, borderWidth: 2, borderColor: blue, backgroundColor: outline ? '#FFFFFF' : blue, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, overflow: 'hidden' }}>
      {children ?? <Txt style={[type(17, 22, 700, outline ? blue : '#FFFFFF'), { textAlign: 'center' }]}>{label}</Txt>}
    </Tap>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.99}
      style={{ ...linkTarget, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Txt style={[type(16, 22, 600, blue), { textDecorationLine: 'underline' }]}>{label}</Txt>
    </Tap>
  );
}

export const AGENCIES: Record<AmericaAgency, { name: string; long: string; icon: IconName; asks: string }> = {
  irs: { name: 'IRS', long: 'Internal Revenue Service', icon: 'calc', asks: 'Refunds, balances and tax records' },
  ssa: { name: 'Social Security', long: 'Social Security Administration', icon: 'person', asks: 'Earnings, benefits and your address' },
  va: { name: 'VA', long: 'Department of Veterans Affairs', icon: 'heart', asks: 'Veteran status, benefits and your address' },
  state: { name: 'State Department', long: 'U.S. Department of State', icon: 'plane', asks: 'Your passport' },
};

/** The agencies that hold something for this person, in the order America.gov lists them. */
export function useAgencies(): AmericaAgency[] {
  const person = usePersona();
  return (['irs', 'ssa', 'va', 'state'] as const).filter((a) => a !== 'va' || person.cards.includes('veteran'));
}

/** The address each agency has on file. The IRS has the one from the last return; the others still have the one on the ID. */
export function useAddresses() {
  const person = usePersona();
  const { address } = useWallet();
  const america = useAmerica();
  const old = person.identity.idAddress;
  const current = address.current;
  const holds = (a: AmericaAgency) => a === 'irs' || america?.updated.includes(a) || old === current ? current : old;
  const stale = useAgencies().filter((a) => a !== 'state' && holds(a) !== current);
  return { current, holds, stale };
}

type Message =
  | { kind: 'agent'; text: string }
  | { kind: 'you'; text: string }
  | { kind: 'tool'; agency: AmericaAgency; asked: string; answer: string }
  | { kind: 'approval'; task: AmericaTask }
  | { kind: 'done'; agencies: AmericaAgency[] };

const ASK: Record<AmericaTask, string> = { refund: 'Where’s my refund?', address: 'I moved. Can you tell everyone?', passport: 'When does my passport expire?' };

function Bubble({ message }: { message: Extract<Message, { kind: 'agent' | 'you' }> }) {
  const you = message.kind === 'you';
  return (
    <View style={{ alignSelf: you ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: you ? blue : '#FFFFFF', borderWidth: you ? 0 : 1, borderColor: line, borderRadius: 18, borderBottomRightRadius: you ? 4 : 18, borderBottomLeftRadius: you ? 18 : 4, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Txt style={type(16, 22, 400, you ? '#FFFFFF' : ink)}>{message.text}</Txt>
    </View>
  );
}

/** A plain box in the conversation for anything that isn't the assistant talking. */
function Note({ label, children, top }: { label: string; children: ReactNode; top?: string }) {
  return (
    <View accessible accessibilityLabel={label} style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: line, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
      {top ? <Txt style={type(13.5, 18, 400, gray)}>{top}</Txt> : null}
      {children}
    </View>
  );
}

/** What an agency answered the assistant. It names the agency, what was asked and what came back: never the record. */
function ToolCard({ message }: { message: Extract<Message, { kind: 'tool' }> }) {
  const agency = AGENCIES[message.agency];
  return (
    <Note label={`${agency.long}. ${message.asked}: ${message.answer}`} top={`${agency.name} · ${message.asked}`}>
      <Txt style={type(15.5, 21, 600, ink)}>{message.answer}</Txt>
    </Note>
  );
}

const REQUEST: Record<AmericaTask, { title: string; sub: string }> = {
  refund: { title: 'Ask the IRS about your refund', sub: 'I’d get whether it’s approved and the amount.' },
  passport: { title: 'Ask the State Department about your passport', sub: 'I’d get whether it’s valid and when it expires.' },
  address: { title: 'Check and update your address', sub: 'Your phone sends any change, so I never see your records.' },
};

/** The one thing that waits for the person. It always opens Login.gov, so a change is never approved in the chat. */
function ApprovalCard({ task }: { task: AmericaTask }) {
  const { title, sub } = REQUEST[task];
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: line, borderRadius: 10, padding: 14, gap: 6 }}>
      <Txt style={type(13.5, 18, 400, gray)}>Waiting for you in Login.gov</Txt>
      <Txt style={type(16.5, 22, 700, ink)}>{title}</Txt>
      <Txt style={[type(15, 21, 400, gray), { marginBottom: 6 }]}>{sub}</Txt>
      <Button label="Review in Login.gov" onPress={() => router.push(task === 'address' ? '/america-move' : '/america-allow')} />
    </View>
  );
}

function DoneCard({ agencies }: { agencies: AmericaAgency[] }) {
  const text = agencies.length ? `Address changed at ${agencies.map((a) => AGENCIES[a].name).join(' and ')}` : 'Every agency already had your address';
  return (
    <Note label={`Confirmed in Login.gov. ${text}`} top="Confirmed in Login.gov">
      <Txt style={type(15.5, 21, 600, ink)}>{text}</Txt>
    </Note>
  );
}

function Chips({ topics, onPick }: { topics: AmericaTask[]; onPick: (t: AmericaTask) => void }) {
  if (!topics.length) return null;
  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Suggested messages" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
      {topics.map((t) => (
        <Tap key={t} accessibilityRole="button" accessibilityLabel={ASK[t]} onPress={() => onPick(t)} scale={0.97} sound="tap"
          style={{ minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: blue, backgroundColor: '#FFFFFF', paddingHorizontal: 14, justifyContent: 'center' }}>
          <Txt style={type(15, 20, 600, blue)}>{ASK[t]}</Txt>
        </Tap>
      ))}
    </View>
  );
}

function Chat({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24, gap: 12 }}>{children}</View>;
}

function SignedOut() {
  const { america, log } = useWallet();
  const ended = america && log.some((e) => e.id === america.entry && e.status === 'Ended');
  return (
    <Page title="America.gov assistant" header={<AmericaHeader />} background={paper}>
      <Chat>
        {ended ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: line, borderRadius: 10, padding: 14, gap: 2 }}>
            <Txt style={type(17, 22, 700, ink)}>You ended America.gov’s access</Txt>
            <Txt style={type(15, 21, 400, gray)}>I can’t ask any agency for you until you connect again.</Txt>
          </View>
        ) : null}
        <Txt accessibilityRole="header" aria-level={1} style={type(26, 32, 700, ink)}>Get help with federal services</Txt>
        <Bubble message={{ kind: 'agent', text: 'Hi. I can check on refunds, benefits and passports, and pass changes to the agencies that need them.' }} />
        <Bubble message={{ kind: 'agent', text: 'First, connect your Login.gov account so I know who you are. I’ll ask before I go to any agency, and you answer in Login.gov.' }} />
        <View style={{ marginTop: 6 }}>
          <Button label="Connect with Login.gov" onPress={() => router.push('/america-connect')}>
            <Txt style={type(17, 22, 700, '#FFFFFF')}>Connect with</Txt>
            <Mark name="login" size={22} />
            <Txt style={type(17, 22, 700, '#FFFFFF')}>Login.gov</Txt>
          </Button>
        </View>
        <Txt style={type(14, 20, 400, gray)}>I never see your Social Security number, your password or your face check. Login.gov keeps those.</Txt>
      </Chat>
    </Page>
  );
}

const street = (address: string) => address.split(',').slice(0, 2).join(',');

/** What the chat says once a request is answered, from the answers the agencies gave. */
function useOutcome() {
  const person = usePersona();
  const { current } = useAddresses();
  const america = useAmerica()!;
  return (task: AmericaTask): Message[] => {
    if (america.answered[task] === 'declined') return [{ kind: 'agent', text: task === 'address' ? 'OK. I didn’t check or change anything.' : `OK. I didn’t ask the ${AGENCIES[task === 'refund' ? 'irs' : 'state'].name}.` }];
    if (task === 'refund') return [
      { kind: 'tool', agency: 'irs', asked: 'Refund status for 2025', answer: `Approved · ${person.refund.amount}` },
      { kind: 'agent', text: `The IRS approved your 2025 refund of ${person.refund.amount}. It goes to the account on your return, and you can claim it in the Login.gov app.` },
    ];
    if (task === 'passport') return [
      { kind: 'tool', agency: 'state', asked: 'Passport book status', answer: `Valid until ${person.passport.expires}` },
      { kind: 'agent', text: `Your passport is valid until ${person.passport.expires}. Nothing to do for years.` },
    ];
    const changed = america.updated;
    return [
      ...agenciesFor(person.cards.includes('veteran')).filter((a) => a !== 'state').map((a): Message => ({
        kind: 'tool', agency: a, asked: 'Mailing address', answer: changed.includes(a) ? `Changed to ${street(current)}` : `Already had ${street(current)}`,
      })),
      { kind: 'done', agencies: changed },
      { kind: 'agent', text: changed.length ? `Done. ${changed.map((a) => AGENCIES[a].name).join(' and ')} ${changed.length === 1 ? 'has' : 'have'} ${street(current)} now. Your phone sent each change.` : 'Every agency already had your current address.' },
    ];
  };
}

function SignedIn() {
  const person = usePersona();
  const america = useAmerica()!;
  const outcome = useOutcome();
  const [messages, setMessages] = useState<Message[]>([{ kind: 'agent', text: `Hi ${person.name.split(' ')[0]}. You’re connected through Login.gov. What can I help with?` }]);
  const [asked, setAsked] = useState<AmericaTask[]>([]);

  const pick = (t: AmericaTask) => {
    setAsked((a) => [...a, t]);
    const read = t !== 'address' && america.always.includes(t === 'refund' ? 'irs' : 'state');
    if (!read) askAmerica(t);
    setMessages((m) => [...m, { kind: 'you', text: ASK[t] }, ...(read ? outcome(t) : [{ kind: 'approval', task: t } as const])]);
    feel('tick', 'light');
  };

  // A request waits in Login.gov. Once it is answered, its card turns into what the agencies said.
  const shown = messages.flatMap((m) => m.kind === 'approval' && america.answered[m.task] ? outcome(m.task) : [m]);
  const waiting = america.pending !== null;
  const left = (['refund', 'address', 'passport'] as const).filter((t) => !asked.includes(t));
  return (
    <Page title="America.gov assistant" header={<AmericaHeader />} background={paper}>
      <Chat>
        {shown.map((m, i) =>
          m.kind === 'tool' ? <ToolCard key={i} message={m} />
          : m.kind === 'approval' ? <ApprovalCard key={i} task={m.task} />
          : m.kind === 'done' ? <DoneCard key={i} agencies={m.agencies} />
          : <Bubble key={i} message={m} />)}
        {waiting ? null : <Chips topics={left} onPick={pick} />}
        <TextLink label="See what America.gov can do in Login.gov" onPress={() => { goToWallet(); router.dismissAll(); router.navigate('/activity'); }} />
      </Chat>
    </Page>
  );
}

function agenciesFor(veteran: boolean): AmericaAgency[] {
  return (['irs', 'ssa', 'va', 'state'] as const).filter((a) => a !== 'va' || veteran);
}

export function America() {
  return useAmerica() ? <SignedIn /> : <SignedOut />;
}
