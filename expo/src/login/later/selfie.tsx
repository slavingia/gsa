import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, View } from 'react-native';

import { feel } from '../../feel';
import { on } from '../../flags';
import { acted, Camera, cameras, type CameraHandle, type CameraState } from '../camera';
import { actedLive, liveCheck } from '../facelive';
import type { LiveCapture, Outcome } from '../handoff';
import { challenge, plan, type Ask, type Pose } from '../liveness';
import { arrival, arrive, finish, server } from '../session';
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

export default function Selfie() {
  const [session] = useState(arrival);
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
    if (!session || !server || !on('selfie') || !cameras) router.replace('/');
  }, [session]);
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
    finish({ outcome: { verified: true, next: null }, acted: false, uuid: session.uuid, partial: true });
    router.replace('/done');
  }, [session]);

  const settle = useCallback(
    (outcome: Outcome, harness: boolean) => {
      if (outcome.verified) {
        arrive(null);
        feel('success', 'success');
        finish({ outcome, acted: harness, uuid: session!.uuid });
        router.replace('/done');
      } else {
        setRefused(outcome);
        feel('end', 'warning');
      }
    },
    [session],
  );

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
          settle(await to.selfie(session!.uuid, { nonce, liveness: { provider: capture.kind, session_id: capture.sessionId, ...(actedLive ? { acted: acting } : {}) } }), actedLive);
        }
      } catch (error) {
        if (error instanceof ServerError && error.code === 'rate_limited') setOver(true);
        setFailed(error instanceof ServerError ? error.message : W.face.checkNotSent);
      }
      sending.current = false;
      setPosting(false);
      setStage('intro');
    },
    [session, acting, settle],
  );

  const begin = async () => {
    setFailed(null);
    setRefused(null);
    if (on('faceLiveness') && liveCheck && server) {
      try {
        const offered = await server.face(session!.uuid);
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
      const live = await to.face(session!.uuid);
      if (!live) throw new ServerError('expired', W.ended.expired);
      if (live.vendor) throw new ServerError('vendor', W.face.vendor);
      const outcome = await to.selfie(session!.uuid, { nonce: live.nonce, image, liveness: { provider: taken.transcript().provider, transcript: taken.transcript() } });
      settle(outcome, acted);
    } catch (error) {
      if (error instanceof ServerError && (error.code === 'rate_limited' || error.code === 'vendor')) setOver(true);
      setFailed(error instanceof ServerError ? error.message : W.face.notSent);
    }
    run.current = null;
    sending.current = false;
    setStage('intro');
  }, [session, settle]);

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
