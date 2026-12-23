import { Redirect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { masterListAnchors } from '../chip';
import { readOverNfc } from '../chip/nfc';
import { passportRows } from '../chip/passport-check';
import { proofing, type Proofing } from '../chip/proofing';
import type { Progress } from '../chip/reader';
import { recall, remember } from '../chip/remember';
import { useNfc } from '../chip/use-nfc';
import { useAnswers, type Source } from '../components/checks';
import { ChipField } from '../components/chip-field';
import { StepMark } from '../components/controls';
import { Mark, Portrait } from '../components/marks';
import { Action, Body, Close, gray, ink, LoginHeader, Page, Title } from '../components/portal/page';
import { IconTile, Row, Status, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow, returnToIRS } from '../navigation';
import { methods, options, type Method } from '../proof/options';
import { usePersona, useSender } from '../store';
import { C, type } from '../theme';

export default function Alternative() {
  const { method } = useLocalSearchParams<{ method: Method }>();
  const nfc = useNfc();
  if (!methods.includes(method)) return <Redirect href="/" />;
  // A phone that can read a chip reads the real passport. Anywhere else the step is acted.
  if (method === 'passport' && nfc === null) return null;
  if (method === 'passport' && nfc) return <RealPassport />;
  return <Check key={method} method={method} />;
}

const TONE = { good: undefined, bad: C.red, plain: C.ink2 };

/**
 * The passport step for real. The three details printed on the photo page open the chip, the reader in `src/chip`
 * checks what the country signed, and a genuine, in-date passport with a photo verifies the person in the story.
 * Two things stay acted and the screen says so: nobody's face is matched to the photo, and the account that comes
 * out belongs to the sample person, not to whoever holds the passport. Nothing read from the chip is kept or sent.
 */
function RealPassport() {
  const short = useShort();
  const person = usePersona();
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [proof, setProof] = useState<Proofing | null>(null);
  useEffect(() => {
    recall().then((saved) => {
      if (!saved) return;
      setNumber(saved.number);
      setBorn(saved.born);
      setExpires(saved.expires);
    });
  }, []);
  const ready = number.length >= 5 && born.length === 6 && expires.length === 6;
  const read = async () => {
    setFailed(null);
    setProof(null);
    setBusy('Hold the passport to the phone');
    void remember({ number, born, expires });
    try {
      const chip = await readOverNfc({ documentNumber: number, birthDate: born, expiryDate: expires }, masterListAnchors(), (step) => setBusy(READING[step]));
      setProof(proofing(chip));
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The chip could not be read.');
      feel('end', 'warning');
    }
    setBusy(null);
  };
  return (
    <Page title="Passport chip" header={<LoginHeader right={<Close onPress={closeFlow} />} />} enter={false}>
      <View style={{ padding: 20, gap: short ? 13 : 20 }}>
        {proof ? (
          <Outcome proof={proof} again={() => setProof(null)} />
        ) : (
          <>
            <Title>Passport chip</Title>
            <Body>Type three things from the photo page. They are the key to the chip. Then hold the top of the phone to the photo page or the back cover.</Body>
            <View style={{ borderColor: '#C6CBD2', borderWidth: 1, borderRadius: 10 }}>
              <ChipField first label="Passport number" hint="As printed" value={number} onChange={setNumber} />
              <ChipField label="Date of birth" hint="YYMMDD" value={born} onChange={setBorn} numeric />
              <ChipField label="Date of expiry" hint="YYMMDD" value={expires} onChange={setExpires} numeric />
            </View>
            {failed ? <View accessibilityLiveRegion="polite"><Body>{`${failed} Nothing was read.`}</Body></View> : null}
            <Action label={busy ?? (failed ? 'Try again' : 'Read passport chip')} busy={!!busy} disabled={!ready} onPress={read} />
            <Body small>{`The three details are kept on this phone for next time. What the chip holds is not saved or sent. This concept then signs in as the sample person, ${person.name}.`}</Body>
          </>
        )}
      </View>
    </Page>
  );
}

const READING: Record<Parameters<Progress>[0], string> = {
  opening: 'Opening the chip',
  details: 'Reading the details',
  photo: 'Reading the photo',
  signature: 'Reading the signature',
  copy: 'Checking the chip is not a copy',
  checking: 'Checking the signature',
};

/** Where a verified person goes next: back to the IRS, or into the wallet when they came to add an account. */
function useAfter() {
  const pushed = useSender() === 'accounts';
  return {
    leaving: pushed ? 'Opening your wallet…' : 'Returning you to the IRS…',
    then: pushed ? 'Once verified, the account you claimed is added to your wallet.' : 'Once verified, you’ll share your name and account identifier to sign in to the IRS.',
  };
}

function Outcome({ proof, again }: { proof: Proofing; again: () => void }) {
  const focused = useIsFocused();
  const { leaving } = useAfter();
  const rows = [
    ...passportRows(proof),
    ...(proof.evidence ? [{ title: 'Login.gov', sub: 'Identity verification', left: <Mark name="login" />, result: 'Verified', tone: 'good' as const }] : []),
  ];
  const step = useAnswers(rows.length, { onLast: () => (proof.evidence ? feel('success', 'success') : feel('end', 'warning')) });
  const shown = step === rows.length;
  const done = shown && proof.evidence;
  useEffect(() => {
    if (!done || !focused) return;
    const timer = setTimeout(() => returnToIRS('passport'), 1600);
    return () => clearTimeout(timer);
  }, [done, focused]);
  return (
    <>
      <View accessibilityLiveRegion="polite"><Title>{done ? 'Identity verified' : shown ? 'Not verified' : 'Checking your passport'}</Title></View>
      <Body>{done ? leaving : shown ? 'This read is not enough to verify you. Nothing was shared.' : 'The chip was read. Checking what its country signed.'}</Body>
      <View style={{ borderColor: '#C6CBD2', borderWidth: 1, borderRadius: 10 }}>
        <View accessibilityLiveRegion="polite">
          {rows.map((row, i) => (
            <Row
              first={i === 0}
              key={row.title}
              left={'left' in row ? row.left : <IconTile name={row.icon} />}
              title={row.title}
              sub={row.sub}
              right={step > i ? <Status color={TONE[row.tone]}>{row.result}</Status> : <StepMark state={step === i ? 'busy' : 'idle'} />}
            />
          ))}
        </View>
      </View>
      {done ? <Body small>Verified on the passport alone. A real check would also match your face to the photo on the chip.</Body> : null}
      {shown && !done ? <Action label="Try again" onPress={again} /> : null}
    </>
  );
}

function Check({ method }: { method: Method }) {
  const [started, setStarted] = useState(false);
  const short = useShort();
  const person = usePersona();
  const focused = useIsFocused();
  const { leaving, then } = useAfter();
  const option = options[method];
  const sources: Source[] = [
    ...option.checks,
    { title: 'Login.gov', sub: 'Identity verification', left: <Mark name="login" />, result: 'Verified' },
  ];
  const step = useAnswers(started ? sources.length : 0, { onLast: () => feel('success', 'success') });
  const done = started && step === sources.length;
  useEffect(() => {
    if (!done || !focused) return;
    const timer = setTimeout(() => returnToIRS(method), 1250);
    return () => clearTimeout(timer);
  }, [done, focused, method]);
  return (
    <Page title={option.title} header={<LoginHeader right={<Close onPress={closeFlow} />} />} enter={false}>
      <View style={{ padding: 20, gap: short ? 13 : 20 }}>
        <View accessibilityLiveRegion="polite"><Title>{done ? 'Identity verified' : option.title}</Title></View>
        <Body>{done ? leaving : option.intro}</Body>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Portrait size={short ? 46 : 56} />
          <View style={{ flex: 1 }}>
            <Txt style={type(17, 23, 700, ink)}>{person.name}</Txt>
            <Txt style={type(15, 20, 400, gray)}>{option.title}</Txt>
          </View>
        </View>
        <View style={{ borderColor: '#C6CBD2', borderWidth: 1, borderRadius: 10 }}>
          <View accessibilityLiveRegion="polite">
            {sources.slice(0, started ? sources.length : option.checks.length).map((check, i) => (
              <Row
                first={i === 0}
                key={check.title}
                left={check.left ?? <IconTile name={check.icon ?? 'id'} />}
                title={check.title}
                sub={check.sub}
                right={!started ? null : step > i ? <Status>{check.result}</Status> : <StepMark state={step === i ? 'busy' : 'idle'} />}
              />
            ))}
          </View>
        </View>
        {!started ? <>
          <Body small>{option.note}</Body>
          <Action label={option.tryIt} onPress={() => setStarted(true)} />
          <Body small>{then}</Body>
        </> : null}
      </View>
    </Page>
  );
}
