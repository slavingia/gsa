import { useState } from 'react';
import { Platform, View } from 'react-native';

import { LoginWithAmerica } from '../../src/components/america/login-with';
import { AmericaTile } from '../../src/components/america/mark';
import { Radio } from '../../src/components/controls';
import { StateTile } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Action, Link, Page } from '../../src/components/portal/daylight';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { usePersona } from '../../src/store';
import { comeBack, file, keepAccount, removeAccount, skipCheck, toClaim, useBackup, type Answers } from '../backup';
import { useClaim, verifyWithAmerica, type Checked } from '../store';
import { Card, Gets, green, Header, ink, line, sans } from './dws';

const QUESTIONS: { id: keyof Answers; ask: string; choices: string[] }[] = [
  { id: 'employer', ask: 'Where did you work last?', choices: ['Snowbasin Resort', 'Another employer'] },
  { id: 'last', ask: 'When was your last day?', choices: ['This week', 'Last week', 'Before that'] },
  { id: 'why', ask: 'Why did it end?', choices: ['Laid off', 'Let go', 'I quit'] },
];

const day = (at: Date) => at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Denver' });
const hour = (at: Date) => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Denver' });

/** Moves the story along where a real page would wait for the state to do something. */
export function Harness({ label, onPress }: { label: string; onPress: () => void }) {
  return <Link center label={`${Platform.OS === 'web' ? 'Browser harness' : 'Demo'}: ${label}`} onPress={onPress} />;
}

function Heading({ title, sub }: { title: string; sub: string }) {
  const short = useShort();
  return (
    <View style={{ gap: 4 }}>
      <Txt accessibilityRole="header" aria-level={1} style={sans(short ? 25 : 28, short ? 31 : 34, true, ink)}>{title}</Txt>
      <Txt accessibilityLiveRegion="polite" style={sans(17, 24)}>{sub}</Txt>
    </View>
  );
}

function Known({ checked }: { checked: Checked }) {
  const state = checked.by === 'state';
  const how = state ? 'Utah’s signature checked' : 'Name verified by America';
  return (
    <View accessible accessibilityLabel={`${checked.name}. ${how}.`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 10, padding: 12, backgroundColor: '#EAF5EE' }}>
      {state ? <StateTile size={38} /> : <AmericaTile size={38} />}
      <View style={{ flex: 1 }}>
        <Txt style={sans(16.5, 21, true, ink)}>{checked.name}</Txt>
        <Txt style={sans(14.5, 20)}>{how}</Txt>
      </View>
      <Icon name="check" size={24} sw={2.8} color={green} />
    </View>
  );
}

const Trouble = () => <Txt accessibilityLiveRegion="polite" style={sans(15.5, 21, true, '#B50909')}>We couldn’t check that. Nothing was saved. Please try again.</Txt>;
const NoPhone = () => <Txt style={[sans(15, 21), { textAlign: 'center' }]}>No smartphone, or no ID on it? Call Workforce Services or visit an employment center.</Txt>;

function Choice({ label, on, stop, first, onPress }: { label: string; on: boolean; stop: boolean; first: boolean; onPress: () => void }) {
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} tabIndex={stop ? 0 : -1} sound={on ? null : 'select'} hap={on ? null : 'select'} onPress={onPress} scale={0.99} highlight="#E9EEF7"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <Radio on={on} />
      <Txt style={[sans(16.5, 22, on, ink), { flex: 1 }]}>{label}</Txt>
    </Tap>
  );
}

function Form() {
  const { checked, failed } = useClaim();
  const { unchecked } = useBackup();
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const whole = QUESTIONS.every(({ id }) => answers[id]);
  if (!checked && !unchecked) return <>
    <Heading title="My Unemployment is down. You can still file." sub="Answer three questions here today and we’ll save the date." />
    <Card>
      <Txt accessibilityRole="header" aria-level={2} style={sans(19, 24, true, ink)}>First, show us it’s you</Txt>
      {failed ? <Trouble /> : null}
      <LoginWithAmerica verb="Verify with" onPress={verifyWithAmerica} />
      <View accessibilityRole="list" accessibilityLabel="What this form asks for" style={{ gap: 5 }}>
        <Gets>Your name and your last job</Gets>
        <Gets kept>No Social Security number</Gets>
        <Gets kept>No bank account</Gets>
      </View>
    </Card>
    <Action outline label="File without verifying" onPress={skipCheck} />
    <Txt style={[sans(15, 21), { textAlign: 'center' }]}>We’ll save the date and check your ID later. You can also call Workforce Services or visit an employment center.</Txt>
  </>;
  return <>
    <Heading title="Tell us about your last job" sub="We’ll ask for the rest when My Unemployment is back." />
    {checked ? <Known checked={checked} /> : (
      <View style={{ borderLeftWidth: 4, borderLeftColor: '#C28A00', backgroundColor: '#FFF8E5', paddingHorizontal: 14, paddingVertical: 11 }}>
        <Txt style={sans(15, 21)}>You haven’t verified yet. We’ll check your ID before we decide your claim.</Txt>
      </View>
    )}
    {QUESTIONS.map(({ id, ask, choices }) => (
      <Card key={id}>
        <Txt accessibilityRole="header" aria-level={2} style={sans(17, 22, true, ink)}>{ask}</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel={ask}>
          {choices.map((choice, i) => <Choice key={choice} label={choice} first={i === 0} on={answers[id] === choice} stop={answers[id] ? answers[id] === choice : i === 0} onPress={() => setAnswers((a) => ({ ...a, [id]: choice }))} />)}
        </View>
      </Card>
    ))}
    <Action label="File my claim" disabled={!whole} onPress={() => file(answers as Answers, checked?.name ?? null)} />
    <Txt style={[sans(15, 21), { textAlign: 'center' }]}>{whole ? 'Workforce Services decides your claim.' : 'Answer all three to file.'}</Txt>
  </>;
}

function Row({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <Txt style={sans(14.5, 20)}>{label}</Txt>
      <Txt style={sans(17, 23, true, ink)}>{value}</Txt>
    </View>
  );
}

function Filed() {
  const { receipt } = useBackup();
  if (!receipt) return null;
  return <>
    <Heading title="We have your claim" sub={receipt.name ? 'Keep this receipt. It shows when you filed.' : 'Keep this receipt. We need it to find your claim.'} />
    <Card>
      <View>
        <Row first label="Filed" value={`${day(receipt.at)}, ${hour(receipt.at)}`} />
        <Row label="Receipt" value={receipt.code} />
        {receipt.name ? <Row label="Name" value={receipt.name} /> : <Row label="Your ID" value="Not checked yet" />}
        <Row label="Last job" value={`${receipt.employer}. ${receipt.last}. ${receipt.why}.`} />
      </View>
    </Card>
    <Card>
      <Txt accessibilityRole="header" aria-level={2} style={sans(17, 22, true, ink)}>What happens next</Txt>
      <Txt style={sans(16, 23)}>When My Unemployment is back, sign in there to finish. We won’t call or text to ask for your bank account.</Txt>
    </Card>
    <Harness label="My Unemployment is back" onPress={comeBack} />
  </>;
}

/** The sign-in that stands in front of the main system, and the first thing behind it: where the money goes. */
function Gate() {
  const { checked, failed } = useClaim();
  const { receipt, account } = useBackup();
  const { first } = usePersona();
  if (!checked) return <>
    <Heading title="My Unemployment is back" sub="Show us it’s you. Nothing behind this page opens until you do." />
    <Card>
      {failed ? <Trouble /> : null}
      <LoginWithAmerica verb="Verify with" onPress={verifyWithAmerica} />
      <Txt style={sans(16, 22, true, ink)}>This keeps other people out of</Txt>
      <View accessibilityRole="list" accessibilityLabel="This keeps other people out of" style={{ gap: 5 }}>
        <Gets>Your claim and the date you filed</Gets>
        <Gets>Where your money goes</Gets>
      </View>
    </Card>
    <NoPhone />
  </>;
  return <>
    <Heading title={`Welcome back, ${first}`} sub={receipt ? `Your claim is here, filed ${day(receipt.at)}.` : 'Your claim is here.'} />
    <Known checked={checked} />
    <Card>
      <Txt accessibilityRole="header" aria-level={2} style={sans(19, 24, true, ink)}>{account === 'ask' ? 'Is this still your bank account?' : account === 'kept' ? 'Your bank account is confirmed' : 'We removed that account'}</Txt>
      <View accessible accessibilityLabel="Checking account ending in 0148, from your last claim" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: line, borderRadius: 10, padding: 12 }}>
        <Icon name="bank" size={26} color={account === 'removed' ? '#5B6474' : ink} />
        <View style={{ flex: 1 }}>
          <Txt style={[sans(16.5, 22, true, ink), account === 'removed' ? { textDecorationLine: 'line-through' } : null]}>Checking •••• 0148</Txt>
          <Txt style={sans(14.5, 20)}>From your last claim</Txt>
        </View>
        {account === 'kept' ? <Icon name="check" size={24} sw={2.8} color={green} /> : null}
      </View>
      {account === 'ask' ? <>
        <Action label="Yes, it’s mine" onPress={keepAccount} />
        <Action outline label="No, remove it" onPress={removeAccount} />
      </> : <Txt accessibilityLiveRegion="polite" style={sans(16, 23)}>{account === 'kept' ? 'Changing it takes the same check you just did.' : 'Nothing will be sent there. Call Workforce Services to set up a new one.'}</Txt>}
    </Card>
    {account === 'ask' ? <Txt style={[sans(15, 21), { textAlign: 'center' }]}>We won’t send money until you answer.</Txt> : <Action label="Go to your claim" onPress={toClaim} />}
  </>;
}

/**
 * Utah's unemployment claim on a day the main system is down, and the day it comes back. Nothing here says why it is
 * down, and nothing says it ever was: the header calls it a drill, so a picture of it is not taken for news about Utah.
 * docs/continuity/README.md is the design.
 */
export function Backup() {
  const short = useShort();
  const { stage } = useBackup();
  const title = stage === 'gate' ? 'My Unemployment (drill)' : 'Backup claim form (drill)';
  return (
    <Page title={title} header={<Header section={title} />} enter={false} background="#F4F6FA">
      <View style={{ padding: 18, gap: short ? 12 : 16 }}>
        {stage === 'form' ? <Form /> : stage === 'filed' ? <Filed /> : <Gate />}
      </View>
    </Page>
  );
}
