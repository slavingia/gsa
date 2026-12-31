import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, View } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { acted, Camera, cameras, type CameraHandle, type CameraState } from '../camera';
import { actedLive, liveCheck } from '../facelive';
import type { LiveCapture, Outcome } from '../handoff';
import { challenge, plan, type Ask, type Pose } from '../liveness';
import { arrival, arrive, finish, finishing, server } from '../session';
import { Button, Pick, Screen } from '../ui';
import { ServerError } from '../wire';
import { W } from '../words';

const ACTS = { match: 'Match', no_match: 'No match', not_live: 'Not live', poor_quality: 'Unclear', unavailable: 'No answer', exhausted: 'No tries' } as const;

type Acting = keyof typeof ACTS;

function Pair({ label, onPress, other }: { label: string; onPress: () => void; other: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Button label={label} onPress={onPress} />
      {other}
    </View>
  );
}

/**
 * The face step after a passport chip read: one live capture, compared by the server with the chip's photo. Handed off
 * from the website it goes to the chip's own selfie endpoint and the website finishes. Opened cold it goes to the digital
 * evidence steps (`/verify/digital_evidence/selfie`), and a match leads to the Social Security number. A chip read shows
 * only that the passport is genuine; this is what ties it to the person (NIST SP 800-63A-4, the biometric pathway).
 */
export default function Selfie() {
  const [session] = useState(arrival);
  const [before] = useState(finishing);
  const cold = !!session?.cold;
  const [stage, setStage] = useState<'intro' | 'live' | 'vendor' | 'sending'>('intro');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [refused, setRefused] = useState<Extract<Outcome, { verified: false }> | null>(null);
  const [state, setState] = useState<CameraState | null>(null);
  const [acting, setActing] = useState<Acting>('match');
  const [over, setOver] = useState(false);
  const [posting, setPosting] = useState(false);
  const camera = useRef<CameraHandle>(null);
  const run = useRef<ReturnType<typeof challenge> | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!session || !server || !(cold ? on('passportSelfie') : on('selfie')) || !cameras) router.replace('/');
  }, [session, cold]);
  useEffect(() => {
    const watching = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && !sending.current) {
        run.current = null;
        setStage('intro');
      }
    });
    return () => watching.remove();
  }, []);

  const skip = useCallback(() => {
    if (!session) return;
    arrive(null);
    if (cold && before?.outcome.verified) finish({ ...before, outcome: { ...before.outcome, next: null } });
    else finish({ outcome: { verified: true, next: null }, acted: false, uuid: session.uuid, partial: true });
    router.replace('/done');
  }, [session, cold, before]);

  const settle = useCallback(
    (outcome: Outcome, harness: boolean) => {
      if (outcome.verified) {
        arrive(null);
        feel('success', 'success');
        if (cold && before?.outcome.verified) {
          finish({ ...before, acted: harness, outcome: { ...before.outcome, next: outcome.next } });
          router.replace(outcome.next === 'ssn' && on('digitalIal2') ? '/ssn' : '/done');
          return;
        }
        finish({ outcome, acted: harness, uuid: session!.uuid });
        router.replace('/done');
      } else {
        setRefused(outcome);
        feel('end', 'warning');
      }
    },
    [session, cold, before],
  );

  const face = useCallback((uuid: string) => (cold ? server!.evidenceFace(uuid) : server!.face(uuid)), [cold]);
  const post = useCallback((uuid: string, selfie: Parameters<NonNullable<typeof server>['selfie']>[1]) => (cold ? server!.evidenceSelfie(uuid, selfie) : server!.selfie(uuid, selfie)), [cold]);

  const vendor = useCallback(
    async (nonce: string, capture: LiveCapture) => {
      const to = server;
      if (!to || !liveCheck || sending.current) return;
      sending.current = true;
      setStage('vendor');
      try {
        const end = await liveCheck(capture);
        if (end === 'camera') setState('denied');
        else if (end === 'failed') setFailed(W.face.liveFailed);
        else if (end === 'finished') {
          setPosting(true);
          settle(await post(session!.uuid, { nonce, liveness: { provider: capture.kind, session_id: capture.sessionId, ...(actedLive ? { acted: acting } : {}) } }), actedLive);
        }
      } catch (error) {
        if (error instanceof ServerError && error.code === 'rate_limited') setOver(true);
        setFailed(error instanceof ServerError ? error.message : W.face.checkNotSent);
      }
      sending.current = false;
      setPosting(false);
      setStage('intro');
    },
    [session, acting, settle, post],
  );

  const begin = async () => {
    setFailed(null);
    setRefused(null);
    if (on('faceLiveness') && liveCheck && server) {
      try {
        const offered = await face(session!.uuid);
        if (offered?.live) return vendor(offered.nonce, offered.live);
      } catch (error) {
        setFailed(error instanceof ServerError ? error.message : W.face.noAnswer);
        return;
      }
    }
    const asks = plan();
    run.current = challenge(asks, Date.now());
    setAsk(asks[0]);
    setStage('live');
  };

  const send = useCallback(async () => {
    const to = server;
    const taken = run.current;
    if (!to || !taken || sending.current) return;
    sending.current = true;
    setStage('sending');
    try {
      const image = await camera.current!.capture();
      const live = await face(session!.uuid);
      if (!live) throw new ServerError('expired', W.ended.expired);
      if (live.vendor) throw new ServerError('vendor', W.face.vendor);
      const outcome = await post(session!.uuid, { nonce: live.nonce, image, liveness: { provider: taken.transcript().provider, transcript: taken.transcript() } });
      settle(outcome, acted);
    } catch (error) {
      if (error instanceof ServerError && (error.code === 'rate_limited' || error.code === 'vendor')) setOver(true);
      setFailed(error instanceof ServerError ? error.message : W.face.notSent);
    }
    run.current = null;
    sending.current = false;
    setStage('intro');
  }, [session, settle, face, post]);

  const see = useCallback(
    (pose: Pose) => {
      const taken = run.current;
      if (!taken || sending.current) return;
      const progress = taken.see(pose, Date.now());
      if (progress.failed) {
        run.current = null;
        setStage('intro');
        setFailed(W.face.prompts);
        return;
      }
      setAsk(progress.ask);
      if (progress.done) send();
    },
    [send],
  );

  if (!session || !server) return null;
  const other = <Button outline label={W.face.skip} onPress={skip} />;
  if (state === 'denied' || state === 'none') {
    return (
      <Screen title={W.face.cameraOff} line={state === 'none' ? W.face.noCamera : W.face.allowCamera} action={state === 'none' ? other : <Pair label={W.next.settings} onPress={() => Linking.openSettings()} other={other} />}>
        <View />
      </Screen>
    );
  }
  const spent = over;
  if (stage === 'intro') {
    const action = spent ? <Button label={W.face.website} onPress={skip} /> : refused || failed ? <Pair label={W.next.retry} onPress={begin} other={other} /> : <Button label={W.face.start} onPress={begin} />;
    return (
      <Screen title={refused ? ((W.faceRefused as Record<string, string>)[refused.code] ?? W.passport.refused) : W.face.title} line={W.face.line} alert={refused?.error ?? failed} action={action}>
        <View style={{ width: 220, height: 280, borderRadius: 140, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', borderStyle: 'dashed' }} />
        {acted ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Browser harness: what the server answers" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 12 }}>
            {(Object.keys(ACTS) as Acting[]).map((value) => (
              <Pick key={value} label={ACTS[value]} checked={acting === value} onPress={() => setActing(value)} />
            ))}
          </View>
        ) : null}
      </Screen>
    );
  }
  if (stage === 'vendor') {
    return (
      <Screen title={posting ? W.passport.sending : W.face.follow} line={actedLive ? W.face.liveHarness : W.face.flash}>
        <View style={{ width: 220, height: 280, borderRadius: 140, borderWidth: 2, borderColor: '#FBBF24' }} />
      </Screen>
    );
  }
  return (
    <Screen title={stage === 'sending' ? W.passport.sending : ask ? W.face[ask] : W.face.holdStill} line={acted ? W.face.harness : W.face.oval}>
      <View style={{ width: 220, height: 280, borderRadius: 140, overflow: 'hidden', borderWidth: 2, borderColor: '#FBBF24' }}>
        <Camera ref={camera} mode="face" active ask={ask} acting={acting} onFace={see} onState={setState} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}
