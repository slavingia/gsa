import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';

import { activeChallenge, evidenceFrom } from '../../chip/evidence';
import { expiry } from '../../chip/proofing';
import type { MrzKey } from '../../chip/mrz';
import { scanMrz, steady } from '../../chip/mrz-scan';
import type { ChipRead, Progress } from '../../chip/reader';
import { ChipField } from '../../components/chip-field';
import { Sheet } from '../../components/ui';
import { feel } from '../../feel';
import { on } from '../../flags';
import { useShort } from '../../frame';
import { access, Camera, cameras } from '../camera';
import { holdCover } from '../cover';
import { remember } from '../benefits/answers';
import { dayOf, fromPassport } from '../benefits/finder';
import { reportOf, type Report } from '../diagnostics';
import { covers, refused, shown, shownFor, type Shown } from '../failures';
import { saveReport } from '../kept';
import { localReader } from '../local';
import { available, classify, emulated, openSettings, read, type Reader } from '../reader';
import { APP_VERSION, arrival, arrive, finish, server } from '../session';
import { TRIAL, tryAttest } from '../trial';
import { Book, BookGround, Booklet, percentOf, useBook, type Phase } from '../book';
import { Button, Screen } from '../ui';
import { ServerError } from '../wire';
import { fill, W } from '../words';
import { attestor } from '../device';

type Step = Parameters<Progress>[0];

const SPAN: Record<Step, [number, number]> = {
  opening: [0.04, 0.16],
  details: [0.16, 0.3],
  photo: [0.3, 0.62],
  signature: [0.62, 0.72],
  copy: [0.72, 0.8],
  checking: [0.8, 0.88],
};

function forget(chip: ChipRead) {
  chip.raw.sod.fill(0);
  chip.raw.activeSignature?.fill(0);
  for (const file of Object.values(chip.raw.files)) file.fill(0);
}

type ScanRecord = Pick<Report, 'attempts' | 'errors' | 'lines' | 'attest'> & { opened: number; left: number };

const SLOW_MS = 20000;
const AWAY_MS = 60000;

export default function Passport() {
  const [session] = useState(arrival);
  const short = useShort();
  const [reader, setReader] = useState<Reader | null>(null);
  const [number, setNumber] = useState('');
  const [born, setBorn] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState<{ line: string; progress: number } | null>(null);
  const [failed, setFailed] = useState<Shown | null>(null);
  const [away, setAway] = useState(false);
  const [slow, setSlow] = useState(false);
  const reading = useRef(false);
  const tries = useRef(0);
  const taken = useRef<ScanRecord>({ attempts: 0, errors: [], lines: { source: 'typed', ms: null }, opened: 0, left: 0, attest: null });
  const [step, setStep] = useState<'opening' | 'ask' | 'page' | 'found' | 'type' | 'check'>(on('mrzCamera') && cameras ? 'opening' : 'type');
  const [off, setOff] = useState(false);
  const refuse = useCallback(() => {
    setOff(true);
    setStep((now) => (now === 'opening' || now === 'ask' || now === 'page' ? 'type' : now));
  }, []);
  const opened = useCallback(() => {
    access().then((allowed) => (allowed === 'denied' ? refuse() : setStep((now) => (now === 'opening' ? (allowed === 'ask' ? 'ask' : 'page') : now))), refuse);
  }, [refuse]);
  const [seen, setSeen] = useState<MrzKey | null>(null);
  const [spot, setSpot] = useState<'back' | 'page'>('back');
  const [finds, setFinds] = useState(0);
  const [restedAt, setRestedAt] = useState(-1);
  const onRested = useCallback(() => setRestedAt(finds), [finds]);
  const rested = restedAt === finds;
  const [ending, setEnding] = useState<'sent' | 'accepted' | 'settle' | null>(null);
  const [sending, setSending] = useState(false);
  const closed = useRef<(() => void) | null>(null);
  const onClosed = useCallback(() => closed.current?.(), []);
  const onGlow = useCallback(() => feel('success', 'success'), []);
  const scanning = step === 'opening' || step === 'ask' || step === 'page';
  const phase: Phase = ending ?? (busy ? 'reading' : scanning ? step : 'found');
  const scan = useBook({ phase, back: spot === 'back', progress: busy?.progress, onOpen: opened, onRested, onGlow, onClosed });
  const [accept] = useState(() => steady(3));
  const look = useCallback(
    (lines: string[]) => {
      const found = accept(scanMrz(lines));
      if (!found || !taken.current.opened) return;
      taken.current.lines = { source: 'camera', ms: Date.now() - taken.current.opened };
      taken.current.opened = 0;
      setSeen({ documentNumber: found.documentNumber, birthDate: found.birthDate, expiryDate: found.expiryDate });
      setFinds((count) => count + 1);
      setStep('found');
      feel('tick', 'soft');
    },
    [accept],
  );
  const clear = useCallback(() => {
    setNumber('');
    setBorn('');
    setExpires('');
    setSeen(null);
  }, []);

  const refreshReader = useCallback(() => {
    available().then((found) => setReader(localReader() ?? found));
  }, []);
  useEffect(() => {
    if (!session?.chip || !server) router.replace('/');
    else refreshReader();
  }, [refreshReader, session]);
  useEffect(() => {
    if (TRIAL) tryAttest(attestor).then((result) => (taken.current.attest = result));
  }, []);
  useEffect(() => {
    if (step !== 'page') return;
    taken.current.opened = Date.now();
    const late = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(late);
  }, [step]);
  useEffect(() => {
    const watching = AppState.addEventListener('change', (state) => {
      setAway(covers(state, reading.current));
      if (state !== 'active') {
        if (!reading.current && !taken.current.left) taken.current.left = Date.now();
        return;
      }
      if (taken.current.left && Date.now() - taken.current.left > AWAY_MS) {
        clear();
        setStep((now) => (now === 'found' ? 'page' : now === 'check' ? 'type' : now));
      }
      taken.current.left = 0;
      refreshReader();
    });
    return () => {
      watching.remove();
      holdCover(false);
    };
  }, [clear, refreshReader]);
  if (!session || !server) return null;
  const to = server;

  const website = <Button label={W.next.website} onPress={() => Linking.openURL(to.origin)} />;
  const typed = step === 'type' || step === 'check';
  const filled = typed ? emulated || (number.length >= 5 && born.length === 6 && expires.length === 6) : !!seen;

  const go = async () => {
    setFailed(null);
    let chip: ChipRead | null = null;
    const ms: Record<string, number> = {};
    const record = taken.current;
    const began = Date.now();
    let mark = began;
    let part: string = 'ready';
    const lap = (next: string) => {
      const now = Date.now();
      ms[part] = (ms[part] ?? 0) + (now - mark);
      mark = now;
      part = next;
    };
    let result: string | null = null;
    let inDate: boolean | null = null;
    let quiet: ReturnType<typeof setTimeout> | null = null;
    const shut = (how: 'accepted' | 'settle') =>
      new Promise<void>((done) => {
        closed.current = done;
        setEnding(how);
        setTimeout(done, 6000);
      });
    const saveTrial = () => {
      if (!TRIAL) return;
      saveReport(reportOf({
        app: { version: APP_VERSION, platform: Platform.OS, os: String(Platform.Version ?? ''), trial: true },
        lines: record.lines,
        attempts: record.attempts,
        errors: record.errors,
        ms: { ...ms, total: Date.now() - began },
        read: chip,
        inDate,
        attest: record.attest,
        outcome: result,
      }));
    };
    record.attempts += 1;
    if (emulated || typed) record.lines = { source: emulated ? 'emulated' : 'typed', ms: null };
    try {
      setBusy({ line: W.passport.ready, progress: 0.01 });
      const live = await to.chip(session.uuid);
      if (!live) throw new ServerError('expired', W.ended.expired);
      setBusy({ line: emulated ? W.passport.holdTest : W.passport.hold, progress: 0.02 });
      reading.current = true;
      holdCover(true);
      lap('waiting');
      chip = await read(emulated ? null : typed ? { documentNumber: number, birthDate: born, expiryDate: expires } : seen, (stage, fraction) => {
        if (part !== stage) lap(stage);
        const [from, until] = SPAN[stage];
        setBusy({ line: W.step[stage], progress: from + (until - from) * (fraction ?? 0) });
      }, on('boundActiveAuthentication') ? { activeChallenge: activeChallenge(live.nonce) } : undefined);
      reading.current = false;
      holdCover(false);
      lap('send');
      inDate = /^\d{6}$/.test(chip.mrz.expiryDate) ? expiry(chip.mrz.expiryDate) >= new Date() : null;
      setBusy({ line: W.passport.lift, progress: 1 });
      setEnding('sent');
      quiet = setTimeout(() => setSending(true), 1500);
      const sent = await to.submit(session.uuid, evidenceFrom(chip, live.nonce, live.portrait));
      lap('done');
      result = sent.verified ? 'verified' : `refused:${sent.code}`;
      if (sent.verified) {
        if (quiet) clearTimeout(quiet);
        await shut('accepted');
        saveTrial();
        clear();
        if (on('benefitFinder') && !TRIAL) remember(fromPassport(chip.mrz, dayOf(new Date())), emulated);
        forget(chip);
        // A chip read shows the passport is genuine, not who holds it: opened cold, the face step comes before the number.
        finish({ outcome: sent, from: 'passport', acted: false, uuid: session.uuid, partial: sent.next === 'selfie', cold: session.cold });
        if (sent.next === 'selfie' && cameras && (session.cold ? on('passportSelfie') : on('selfie'))) return router.replace('/selfie');
        arrive(null);
        return router.replace('/done');
      }
      await shut('settle');
      setFailed(refused(sent.code));
      feel('end', 'warning');
    } catch (error) {
      tries.current += 1;
      const said = shown(error, classify, tries.current);
      if (!said) tries.current -= 1;
      else record.errors.push(said.kind === 'ended' && error instanceof ServerError ? error.code : said.kind);
      result = said ? `failed:${said.kind}` : null;
      if (said) await shut('settle');
      if (said?.kind === 'not_found' && !typed) setSpot(spot === 'back' ? 'page' : 'back');
      setFailed(said?.kind === 'not_found' ? { ...said, line: spot === 'back' ? W.passport.tryPage : W.passport.tryBack } : said);
      if (said) feel('end', 'warning');
    }
    reading.current = false;
    holdCover(false);
    lap('done');
    saveTrial();
    if (chip) forget(chip);
    if (quiet) clearTimeout(quiet);
    setSending(false);
    setBusy(null);
    setEnding(null);
  };

  const stopped = failed?.kind === 'ended' ? failed : reader === 'none' ? shownFor('no_reader') : reader === 'off' ? shownFor('off') : busy ? null : failed;
  if (stopped) {
    const again = () => {
      if (stopped.next === 'check') {
        setSeen(null);
        setStep(typed ? 'check' : 'type');
      }
      if (stopped.kind === 'stuck') tries.current = 0;
      setFailed(null);
    };
    const { link, next } = stopped;
    const primary = next === 'website' ? website : (
      <Button label={W.next[next]} onPress={link ? () => Linking.openURL(link) : next === 'settings' ? openSettings : next === 'retry' ? go : again} />
    );
    return (
      <Screen
        harness={emulated}
        title={stopped.title}
        alert={stopped.line}
        action={
          stopped.kind === 'stuck' ? (
            <View style={{ gap: 10 }}>
              {primary}
              <Button outline label={W.next.back} onPress={again} />
            </View>
          ) : (
            primary
          )
        }>
        <Booklet />
      </Screen>
    );
  }
  const typing = typed && !busy && !away;
  const edit = (set: (text: string) => void) => (text: string) => {
    if (step === 'check') setStep('type');
    set(text);
  };
  const title = ending === 'accepted' ? W.passport.accepted : ending === 'sent' || (ending === 'settle' && busy?.progress === 1) ? W.passport.chipRead : busy ? W.passport.readingChip : scanning ? W.passport.scanPage : typed ? W.passport.scan : W.passport.found;
  const booked = !typed || !!busy;
  const label = ending === 'accepted' ? W.passport.accepted : ending === 'sent' ? W.passport.chipRead : busy ? fill(W.passport.reading, String(percentOf(busy.progress))) : step === 'opening' ? W.passport.booklet : scanning ? W.passport.framed : spot === 'back' ? W.passport.openBack : W.passport.open;
  const line = ending === 'sent' && sending ? W.passport.sending : busy ? busy.line : step === 'ask' ? W.passport.camera : scanning ? slow ? W.passport.slow : W.passport.fit : TRIAL ? W.passport.trial : typed ? off ? W.passport.cameraOff : W.passport.type : spot === 'back' ? W.passport.place : W.passport.placePage;
  const action = busy ? null : step === 'ask' ? (
    <Button label={W.passport.turnOn} onPress={() => setStep('page')} />
  ) : scanning ? (
    <Button outline label={W.passport.typeInstead} onPress={() => setStep('type')} />
  ) : typed || rested ? (
    <Button label={emulated ? W.passport.readTest : W.passport.read} disabled={!filled || reader === null} onPress={go} />
  ) : null;
  return (
    <Screen harness={emulated} title={title} line={line} alert={typing && step === 'check' ? W.failure.wrong_key[1] : null} action={action} ground={booked ? <BookGround scan={scan} /> : null} art={booked ? <Book scan={scan} label={label} /> : null}>
      {!booked ? <Booklet compact /> : (
        <View style={{ flex: 1, alignSelf: 'stretch', alignItems: 'center' }}>
          {step === 'page' && !busy ? (
            <View style={{ alignSelf: 'stretch', flex: 1, maxHeight: 340, marginVertical: short ? 10 : 16, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }}>
              <Camera mode="text" active={!away} onText={look} onState={(state) => state !== 'ready' && refuse()} style={{ flex: 1 }} />
              <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, height: 52, borderRadius: 8, borderWidth: 2, borderColor: '#FBBF24', pointerEvents: 'none' }} />
            </View>
          ) : null}
        </View>
      )}
      {typing ? (
        <View style={{ alignSelf: 'stretch', marginHorizontal: -28 }}>
          <Sheet mt={short ? 10 : 18}>
            <ChipField first label={W.passport.number} hint={W.passport.asPrinted} value={number} onChange={edit(setNumber)} />
            <ChipField label={W.passport.born} hint={W.passport.date} value={born} onChange={edit(setBorn)} numeric />
            <ChipField label={W.passport.expires} hint={W.passport.date} value={expires} onChange={edit(setExpires)} numeric />
          </Sheet>
        </View>
      ) : null}
    </Screen>
  );
}
