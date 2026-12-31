import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { activeChallenge, evidenceFrom } from '../../chip/evidence';
import type { ChipRead } from '../../chip/reader';
import { ChipField } from '../../components/chip-field';
import { Sheet, Txt } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useFrame } from '../../frame';
import { look, type } from '../../theme';
import { Booklet } from '../book';
import { signWithPasskey } from '../device';
import { emulated, read } from '../reader';
import { Button, Screen } from '../ui';
import { ServerError } from '../wire';
import { A, fill, W } from '../words';
import { FLAG_REASONS, over, type Agent, type FlagReason, type Lapse, type Started } from '../verifier/client';
import { agents } from '../verifier/here';
import { Check, Choice, Code, drawable, Long, Portrait, Quiet, spaced, usePoll } from '../verifier/parts';

type Step = 'start' | 'consent' | 'read' | 'compare' | 'flag' | 'waiting' | 'result';

function forget(chip: ChipRead | null) {
  if (!chip) return;
  chip.raw.sod.fill(0);
  chip.raw.activeSignature?.fill(0);
  for (const file of Object.values(chip.raw.files)) file.fill(0);
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The agent's side of an in-person verification, on the agent's own phone, signed in to their own account. Shown only
 * when the server says this account is on an agency's roster (`GET /api/verifier_agent` → `active: true`). The agent sees
 * the chip's photo, the document type and the outcome, never the person's name, birth date or Social Security number.
 */
export default function AgentScreen() {
  const frame = useFrame();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [lapse, setLapse] = useState<Lapse | null>(null);
  const [step, setStep] = useState<Step>('start');
  const [started, setStarted] = useState<Started | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [face, setFace] = useState<ChipRead['face']>(null);
  const [ticked, setTicked] = useState(false);
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [flagged, setFlagged] = useState(false);
  const [from, setFrom] = useState<Step>('read');
  const [outcome, setOutcome] = useState<'verified' | 'failed' | 'ended' | 'checking'>('checking');
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const chip = useRef<ChipRead | null>(null);

  useEffect(() => {
    if (!agents) return void router.replace('/');
    agents.me().then((found) => (found.agent ? setAgent(found.agent) : found.lapse ? setLapse(found.lapse) : router.replace('/')), () => router.replace('/'));
    return () => {
      forget(chip.current);
      chip.current = null;
    };
  }, []);

  const end = useCallback((how: 'verified' | 'failed' | 'ended') => {
    forget(chip.current);
    chip.current = null;
    setFace(null);
    setTicked(false);
    setOutcome(how);
    setStep('result');
    feel(how === 'verified' ? 'success' : 'end', how === 'verified' ? 'success' : 'warning');
  }, []);

  // While the person agrees on their phone, and later while they type on it, ask the server how it stands.
  const watched = step === 'consent' || step === 'waiting' || (step === 'result' && outcome === 'checking');
  const id = started?.id ?? null;
  const poll = useCallback(async () => {
    if (!agents || !id) return true;
    const now = await agents.status(id);
    if (now.status === 'consented' && step === 'consent') {
      feel('tick', 'soft');
      setStep('read');
      return true;
    }
    if (now.status === 'proofing') {
      if (step !== 'result') {
        setOutcome('checking');
        setStep('result');
      }
      return false;
    }
    if (now.status === 'verified') return end('verified'), true;
    if (now.status === 'failed') return end('failed'), true;
    if (over(now.status)) return end('ended'), true;
    return false;
  }, [id, step, end]);
  usePoll(watched && id ? poll : null);

  if (lapse) {
    return (
      <Screen title={A.lapse[lapse].title} line={A.lapse[lapse].line} action={<Button label={A.lapse.back} onPress={leave} />}>
        <Booklet />
      </Screen>
    );
  }
  if (!agents || !agent) return <Screen title={A.start.title} />;
  const to = agents;

  const begin = async () => {
    setBusy(true);
    setError(null);
    try {
      setStarted(await to.start());
      setStep('consent');
    } catch (problem) {
      setError(problem instanceof ServerError ? problem.message : W.welcome.tryAgain);
    }
    setBusy(false);
  };

  const cancel = async () => {
    if (id) await to.cancel(id).catch(() => {});
    forget(chip.current);
    chip.current = null;
    setStarted(null);
    setFace(null);
    setStep('start');
  };

  const readChip = async () => {
    if (!id || busy) return;
    if (!emulated && (number.length < 5 || born.length !== 6 || expires.length !== 6)) return setError(A.read.type);
    setBusy(true);
    setError(null);
    try {
      // A fresh nonce, asked immediately before the read, binds the chip's own signature to this verification.
      const asked = await to.ask(id);
      const done = await read(emulated ? null : { documentNumber: number, birthDate: born, expiryDate: expires }, () => {}, on('boundActiveAuthentication') ? { activeChallenge: activeChallenge(asked.nonce) } : undefined);
      chip.current = done;
      setNumber('');
      setBorn('');
      setExpires('');
      const sent = await to.chip(id, evidenceFrom(done, asked.nonce, true));
      if (!sent.ok) {
        forget(done);
        chip.current = null;
        setError(sent.error);
        feel('nope');
      } else {
        setFace(done.face);
        // The photo stays on this screen. The rest of the read is not needed again.
        forget(done);
        setStep('compare');
      }
    } catch (problem) {
      setError(problem instanceof ServerError ? problem.message : A.refused.unknown);
    }
    setBusy(false);
  };

  const attest = async () => {
    if (!id || busy) return;
    if (!ticked) {
      setError(A.compare.boxFirst);
      feel('nope');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const asked = await to.challenge(id);
      const used = await signWithPasskey(asked);
      if (!used) {
        setError(A.compare.noPasskey);
      } else {
        const said = await to.attest(id, used);
        if (said.ok) {
          setFace(null);
          setTicked(false);
          feel('success', 'success');
          setStep('waiting');
        } else setError(said.error);
      }
    } catch (problem) {
      setError(problem instanceof ServerError ? problem.message : A.refused.unknown);
    }
    setBusy(false);
  };

  const report = async () => {
    if (!id) return;
    if (!reason) return setError(A.flag.pick);
    setBusy(true);
    try {
      await to.flag(id, reason);
      setFlagged(true);
      end('ended');
    } catch (problem) {
      setError(problem instanceof ServerError ? problem.message : W.welcome.tryAgain);
    }
    setBusy(false);
  };

  const quietStop = <Quiet label={A.flag.open} onPress={() => (setError(null), setFrom(step), setStep('flag'))} />;

  if (step === 'start') {
    return (
      <Screen title={A.start.title} line={fill(A.start.line, `${agent.agency} · ${agent.location_id}`)} alert={error} action={<View style={{ gap: 10 }}><Button label={busy ? W.passport.ready : A.start.go} onPress={begin} /><Quiet label={A.start.back} onPress={leave} /></View>}>
        <Booklet />
      </Screen>
    );
  }

  if (step === 'consent' && started) {
    const size = Math.min(frame.width - 120, 260);
    return (
      <Screen title={A.consent.title} line={A.consent.line} alert={error} action={<Button outline label={A.consent.cancel} onPress={cancel} />}>
        <View style={{ alignItems: 'center', gap: 16 }}>
          <Code link={started.url} size={size} />
          <Txt accessibilityLabel={fill(A.consent.code, started.code.split('').join(' '))} style={[type(30, 36, 700, look().title), { letterSpacing: 4, fontVariant: ['tabular-nums'] }]}>{spaced(started.code)}</Txt>
          <Txt accessibilityLiveRegion="polite" style={type(15, 20, 500, look().quiet)}>{A.consent.waiting}</Txt>
        </View>
      </Screen>
    );
  }

  if (step === 'read') {
    return (
      <Screen harness={emulated} title={A.read.title} line={emulated ? W.passport.holdTest : A.read.line} alert={error} action={<View style={{ gap: 10 }}><Button label={busy ? A.read.reading : emulated ? A.read.goTest : A.read.go} onPress={readChip} />{quietStop}</View>}>
        {emulated ? (
          <Booklet />
        ) : (
          <View style={{ alignSelf: 'stretch', marginHorizontal: -28 }}>
            <Sheet>
              <ChipField first label={A.read.number} hint={A.read.asPrinted} value={number} onChange={setNumber} />
              <ChipField label={A.read.born} hint={A.read.date} value={born} onChange={setBorn} numeric />
              <ChipField label={A.read.expires} hint={A.read.date} value={expires} onChange={setExpires} numeric />
            </Sheet>
          </View>
        )}
      </Screen>
    );
  }

  if (step === 'compare') {
    const width = Math.min(frame.width - 56, 340);
    const shown = drawable(face) || emulated;
    return (
      <Long
        title={A.compare.title}
        line={A.compare.line}
        alert={error}
        harness={emulated && !drawable(face)}
        action={
          <View style={{ gap: 10 }}>
            {shown ? <Button label={busy ? W.ssn.sending : A.compare.go} onPress={attest} /> : null}
            {quietStop}
          </View>
        }>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Txt style={type(14, 19, 600, look().quiet)}>{A.compare.chip}</Txt>
          <Portrait face={face} standIn={emulated} width={width} />
          {emulated && !drawable(face) ? <Txt style={[type(13, 18, 500, look().quiet), { textAlign: 'center' }]}>{A.compare.standIn}</Txt> : null}
          {!shown ? <Txt style={[type(15, 20, 600, look().title), { textAlign: 'center' }]}>{A.compare.noPhoto}</Txt> : <Txt style={[type(15, 20, 500, look().text), { textAlign: 'center' }]}>{A.compare.look}</Txt>}
        </View>
        {shown ? <Check label={A.compare.box} checked={ticked} onChange={(next) => (setTicked(next), setError(null))} /> : null}
      </Long>
    );
  }

  if (step === 'flag') {
    return (
      <Long title={A.flag.title} line={A.flag.line} alert={error} action={<View style={{ gap: 10 }}><Button label={busy ? W.ssn.sending : A.flag.go} onPress={report} /><Quiet label={A.flag.back} onPress={() => (setError(null), setStep(from))} /></View>}>
        <View accessibilityRole="radiogroup" accessibilityLabel={A.flag.title} style={{ gap: 4 }}>
          {FLAG_REASONS.map((value) => (
            <Choice key={value} label={A.flag.reasons[value]} chosen={reason === value} onPress={() => (setReason(value), setError(null))} />
          ))}
        </View>
      </Long>
    );
  }

  if (step === 'waiting') {
    return (
      <Screen title={A.waiting.title} line={A.waiting.line} alert={error} action={<Quiet label={A.waiting.stop} onPress={cancel} />}>
        <Booklet compact />
      </Screen>
    );
  }

  const again = () => {
    setStarted(null);
    setFlagged(false);
    setReason(null);
    setError(null);
    setStep('start');
  };
  const title = flagged ? A.flag.done : outcome === 'verified' ? A.result.verified : outcome === 'failed' ? A.result.failed : outcome === 'checking' ? A.result.checking : A.result.ended;
  const line = flagged ? A.flag.doneLine : outcome === 'verified' ? A.result.verifiedLine : outcome === 'failed' ? A.result.failedLine : outcome === 'checking' ? A.result.checkingLine : A.subject.stoppedLine;
  return (
    <Screen title={title} line={line} action={outcome === 'checking' ? <Quiet label={A.waiting.stop} onPress={cancel} /> : <View style={{ gap: 10 }}><Button label={A.result.next} onPress={again} /><Quiet label={A.result.done} onPress={leave} /></View>}>
      <Booklet compact stamped={outcome === 'verified'} />
    </Screen>
  );
}
