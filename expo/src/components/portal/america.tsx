// America.gov as a concept: one federal site that signs in with Login.gov and, with the person's say-so, asks agencies
// for them. Its look is invented here. It is not the real America.gov.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { feel } from '../../feel';
import { useShort } from '../../frame';
import { goToWallet, useAmerica, usePersona, useWallet, type AmericaAgency } from '../../store';
import { type } from '../../theme';
import { Mark } from '../marks';
import { Tap } from '../motion';
import { Icon, Txt, type IconName } from '../ui';
import { Close, linkTarget, Page } from './page';

export const navy = '#0B2545';
export const red = '#B22234';
export const blue = '#1A4480';
export const ink = '#1B1B1B';
export const gray = '#4A4F57';
export const line = '#DCDEE0';
export const paper = '#F5F6F7';

export function AmericaHeader({ right }: { right?: ReactNode }) {
  const short = useShort();
  return (
    <View>
      <View style={{ height: 4, backgroundColor: red }} />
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
  | { kind: 'tool'; agency: AmericaAgency; asked: string; answer: string; refused?: boolean }
  | { kind: 'approval' }
  | { kind: 'done'; agencies: AmericaAgency[] };

type Topic = 'refund' | 'moved' | 'passport';
const ASK: Record<Topic, string> = { refund: 'Where’s my refund?', moved: 'I moved. Can you tell everyone?', passport: 'When does my passport expire?' };

function Bubble({ message }: { message: Extract<Message, { kind: 'agent' | 'you' }> }) {
  const you = message.kind === 'you';
  return (
    <View style={{ alignSelf: you ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: you ? blue : '#FFFFFF', borderWidth: you ? 0 : 1, borderColor: line, borderRadius: 18, borderBottomRightRadius: you ? 4 : 18, borderBottomLeftRadius: you ? 18 : 4, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Txt style={type(16, 22, 400, you ? '#FFFFFF' : ink)}>{message.text}</Txt>
    </View>
  );
}

/** What an agency answered the assistant. It names the agency, what was asked and what came back: never the record. */
function ToolCard({ message }: { message: Extract<Message, { kind: 'tool' }> }) {
  const agency = AGENCIES[message.agency];
  return (
    <View accessible accessibilityLabel={`${agency.long}. Asked: ${message.asked}. ${message.answer}`}
      style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: message.refused ? '#F3F3F3' : '#EEF3F9', borderRadius: 8, borderLeftWidth: 4, borderLeftColor: message.refused ? '#8A8F96' : blue, paddingHorizontal: 12, paddingVertical: 9 }}>
      <Icon name={message.refused ? 'lock' : agency.icon} size={18} color={message.refused ? gray : blue} />
      <View style={{ flex: 1 }}>
        <Txt style={type(13, 17, 700, gray)}>{agency.name.toUpperCase()} · {message.asked}</Txt>
        <Txt style={type(15, 20, 600, ink)}>{message.answer}</Txt>
      </View>
    </View>
  );
}

function ApprovalCard({ agencies, address }: { agencies: AmericaAgency[]; address: string }) {
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: '#E5A000', borderRadius: 10, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="clock" size={18} color="#8A5A00" />
        <Txt style={type(13, 17, 700, '#8A5A00')}>WAITING FOR YOU IN LOGIN.GOV</Txt>
      </View>
      <Txt style={type(16, 22, 700, ink)}>Change your mailing address at {agencies.map((a) => AGENCIES[a].name).join(' and ')}</Txt>
      <Txt style={type(14.5, 20, 400, gray)}>To {address}. Your phone sends it, so I never see your records.</Txt>
      <Button label="Review in Login.gov" onPress={() => router.push('/america-move')}>
        <Mark name="login" size={20} />
        <Txt style={type(16, 21, 700, '#FFFFFF')}>Review in Login.gov</Txt>
      </Button>
    </View>
  );
}

function DoneCard({ agencies }: { agencies: AmericaAgency[] }) {
  return (
    <View style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#ECF3EC', borderRadius: 8, borderLeftWidth: 4, borderLeftColor: '#216E46', paddingHorizontal: 12, paddingVertical: 9 }}>
      <Icon name="check" size={18} sw={2.6} color="#216E46" />
      <View style={{ flex: 1 }}>
        <Txt style={type(13, 17, 700, '#216E46')}>CONFIRMED IN LOGIN.GOV</Txt>
        <Txt style={type(15, 20, 600, ink)}>Address changed at {agencies.map((a) => AGENCIES[a].name).join(' and ')}</Txt>
      </View>
    </View>
  );
}

function Chips({ topics, onPick }: { topics: Topic[]; onPick: (t: Topic) => void }) {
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
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FFFFFF', borderLeftWidth: 6, borderLeftColor: red, padding: 14, gap: 2 }}>
            <Txt style={type(17, 22, 700, ink)}>You ended America.gov’s access</Txt>
            <Txt style={type(15, 21, 400, gray)}>I can’t ask any agency for you until you connect again.</Txt>
          </View>
        ) : null}
        <Txt accessibilityRole="header" aria-level={1} style={type(26, 32, 700, ink)}>Ask the federal government anything</Txt>
        <Bubble message={{ kind: 'agent', text: 'Hi. I can check on refunds, benefits and passports, and pass changes to the agencies that need them.' }} />
        <Bubble message={{ kind: 'agent', text: 'First, connect your Login.gov account. You choose which agencies I can ask, and anything that changes a record waits for you to confirm on your phone.' }} />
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

function SignedIn() {
  const person = usePersona();
  const america = useAmerica()!;
  const { current, holds, stale } = useAddresses();
  const [messages, setMessages] = useState<Message[]>([{ kind: 'agent', text: `Hi ${person.name.split(' ')[0]}. You’re connected through Login.gov. What can I help with?` }]);
  const [asked, setAsked] = useState<Topic[]>([]);
  const allowed = (a: AmericaAgency) => america.allowed.includes(a);
  const refused = (a: AmericaAgency, asked: string): Message => ({ kind: 'tool', agency: a, asked, answer: 'You didn’t allow me to ask', refused: true });
  const street = (address: string) => address.split(',').slice(0, 2).join(',');

  // The update happens in Login.gov. When it comes back, the approval card turns into the receipt.
  const updated = america.updated;
  const receipt: Message[] = updated.length ? [{ kind: 'done', agencies: updated },
    { kind: 'agent', text: `Done. ${updated.map((a) => AGENCIES[a].name).join(' and ')} ${updated.length === 1 ? 'has' : 'have'} ${street(current)} now. Each agency got the change from your phone, not from me.` }] : [];
  const shown = updated.length ? messages.flatMap((m) => m.kind === 'approval' ? receipt : [m]) : messages;

  const pick = (t: Topic) => {
    setAsked((a) => [...a, t]);
    const reply: Message[] = [{ kind: 'you', text: ASK[t] }];
    if (t === 'refund') {
      reply.push(allowed('irs')
        ? { kind: 'tool', agency: 'irs', asked: 'Refund status for 2025', answer: `Approved · ${person.refund.amount}` }
        : refused('irs', 'Refund status for 2025'));
      reply.push({ kind: 'agent', text: allowed('irs')
        ? `The IRS approved your 2025 refund of ${person.refund.amount}. It goes to the account on your return, and you can claim it in the Login.gov app.`
        : 'I can’t ask the IRS. You can allow it in the Login.gov app under Activity, by connecting again.' });
    } else if (t === 'passport') {
      reply.push(allowed('state')
        ? { kind: 'tool', agency: 'state', asked: 'Passport book status', answer: `Valid until ${person.passport.expires}` }
        : refused('state', 'Passport book status'));
      reply.push({ kind: 'agent', text: allowed('state') ? `Your passport is valid until ${person.passport.expires}. Nothing to do for years.` : 'I can’t ask the State Department.' });
    } else {
      const agencies = agenciesFor(person.cards.includes('veteran')).filter((a) => a !== 'state');
      for (const a of agencies) reply.push(allowed(a) ? { kind: 'tool', agency: a, asked: 'Mailing address on file', answer: street(holds(a)) } : refused(a, 'Mailing address on file'));
      const wanted = stale.filter(allowed);
      if (wanted.length) {
        reply.push({ kind: 'agent', text: `Login.gov says you live at ${street(current)}. ${wanted.map((a) => AGENCIES[a].name).join(' and ')} still ${wanted.length === 1 ? 'has' : 'have'} your old address. I can’t change records myself, so I’ve asked Login.gov. Confirm it on your phone.` });
        reply.push({ kind: 'approval' });
      } else reply.push({ kind: 'agent', text: 'Every agency I can ask already has your current address.' });
    }
    setMessages((m) => [...m, ...reply]);
    feel('tick', 'light');
  };

  const left = (['refund', 'moved', 'passport'] as const).filter((t) => !asked.includes(t));
  const wanted = stale.filter(allowed);
  return (
    <Page title="America.gov assistant" header={<AmericaHeader />} background={paper}>
      <Chat>
        {shown.map((m, i) =>
          m.kind === 'tool' ? <ToolCard key={i} message={m} />
          : m.kind === 'approval' ? <ApprovalCard key={i} agencies={wanted} address={street(current)} />
          : m.kind === 'done' ? <DoneCard key={i} agencies={m.agencies} />
          : <Bubble key={i} message={m} />)}
        <Chips topics={left} onPick={pick} />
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
