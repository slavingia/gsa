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
import { Camera, cameras } from '../camera';
import { holdCover } from '../cover';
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
  const [step, setStep] = useState<'opening' | 'page' | 'found' | 'type' | 'check'>(on('mrzCamera') && cameras ? 'opening' : 'type');
  const opened = useCallback(() => setStep((now) => (now === 'opening' ? 'page' : now)), []);
  const [seen, setSeen] = useState<MrzKey | null>(null);
  const [ending, setEnding] = useState<'read' | 'settle' | null>(null);
  const closed = useRef<(() => void) | null>(null);
  const onClosed = useCallback(() => closed.current?.(), []);
  const scanning = step === 'opening' || step === 'page';
  const phase: Phase = ending ?? (busy ? 'reading' : scanning ? step : 'found');
  const scan = useBook({ phase, progress: busy?.progress, onOpen: opened, onClosed });
  const [accept] = useState(() => steady(3));
  const look = useCallback(
    (lines: string[]) => {
      const found = accept(scanMrz(lines));
      if (!found || !taken.current.opened) return;
      taken.current.lines = { source: 'camera', ms: Date.now() - taken.current.opened };
      taken.current.opened = 0;
      setSeen({ documentNumber: found.documentNumber, birthDate: found.birthDate, expiryDate: found.expiryDate });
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
    let lifted: Promise<void> | null = null;
    const shut = (how: 'read' | 'settle') =>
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
      setBusy({ line: W.passport.lift, progress: 0.94 });
      lifted = shut('read');
      const sent = await to.submit(session.uuid, evidenceFrom(chip, live.nonce, live.portrait));
      await lifted;
      lap('done');
      result = sent.verified ? 'verified' : `refused:${sent.code}`;
      if (sent.verified) {
        saveTrial();
        clear();
        forget(chip);
        if (sent.next === 'selfie' && on('selfie') && cameras) return router.replace('/selfie');
        arrive(null);
        finish({ outcome: sent, from: 'passport', acted: false, uuid: session.uuid, partial: sent.next === 'selfie' });
        return router.replace('/done');
      }
      setFailed(refused(sent.code));
      feel('end', 'warning');
    } catch (error) {
      tries.current += 1;
      const said = shown(error, classify, tries.current);
      if (!said) tries.current -= 1;
      else record.errors.push(said.kind === 'ended' && error instanceof ServerError ? error.code : said.kind);
      result = said ? `failed:${said.kind}` : null;
      await (lifted ?? shut('settle'));
      setFailed(said);
      if (said) feel('end', 'warning');
    }
    reading.current = false;
    holdCover(false);
    lap('done');
    saveTrial();
    if (chip) forget(chip);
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
  const title = ending === 'read' ? W.passport.chipRead : busy ? W.passport.readingChip : scanning ? W.passport.scanPage : typed ? W.passport.scan : W.passport.found;
  const booked = !typed || !!busy;
  const label = ending === 'read' ? W.passport.chipRead : busy ? fill(W.passport.reading, String(percentOf(busy.progress))) : step === 'page' ? W.passport.framed : step === 'opening' ? W.passport.booklet : W.passport.open;
  const line = busy ? busy.line : scanning ? slow ? W.passport.slow : W.passport.fit : TRIAL ? W.passport.trial : typed ? W.passport.type : W.passport.place;
  const action = busy ? null : scanning ? (
    <Button outline label={W.passport.typeInstead} onPress={() => setStep('type')} />
  ) : (
    <Button label={emulated ? W.passport.readTest : W.passport.read} disabled={!filled || reader === null} onPress={go} />
  );
  return (
    <Screen harness={emulated} title={title} line={line} alert={typing && step === 'check' ? W.failure.wrong_key[1] : null} action={action} ground={booked ? <BookGround scan={scan} /> : null} art={booked ? <Book scan={scan} label={label} /> : null}>
      {!booked ? <Booklet compact /> : (
        <View style={{ flex: 1, alignSelf: 'stretch', alignItems: 'center' }}>
          {step === 'page' && !busy ? (
            <View style={{ width: 300, flex: 1, maxHeight: 200, marginVertical: short ? 10 : 20, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }}>
              <Camera mode="text" active={!away} onText={look} onState={(state) => state !== 'ready' && setStep('type')} style={{ flex: 1 }} />
              <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8, height: 44, borderRadius: 8, borderWidth: 2, borderColor: '#FBBF24', pointerEvents: 'none' }} />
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
