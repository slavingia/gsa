import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '../components/glass';
import { Rise, Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { Icon, Seal, Sheet, Txt } from '../components/ui';
import { PERSONAS } from '../data';
import { feel } from '../feel';
import { useFrame, useShort } from '../frame';
import { closeFlow } from '../navigation';
import { look, onPage } from '../look';
import { C, type } from '../theme';
import { browser, openOtherPhone, sampleMark } from './channel';
import { Camera, Display } from './optics';
import { useWallet } from '../store';
import { readNeed, readNeedLink } from './need';
import { modules, readCode, type Side } from './qr';
import type { Request } from './questions';
import { current, readRequest } from './request';

export function useExpiry(expires: number | undefined, end: () => void) {
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(end, Math.max(0, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [expires, end]);
}

export function Expiry({ expires, label = 'Expires in' }: { expires: number; label?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      const left = expires - time;
      if (left > 0) timer = setTimeout(tick, left % 1000 || 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [expires]);
  const left = Math.max(0, Math.ceil((expires - now) / 1000));
  return (
    <View style={{ alignItems: 'flex-end', gap: 1 }}>
      <Txt style={type(13, 18, 500, C.ink2)}>{label}</Txt>
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        <Icon name="clock" size={15} color={C.ink2} />
        <Txt style={[type(16, 21, 600), { fontVariant: ['tabular-nums'] }]}>
          {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </Txt>
      </View>
    </View>
  );
}

export type Capture = { label: string; finish: () => boolean };
type ScanProps = {
  side: Side; title: string; failure: string; read: (bytes: Uint8Array) => Capture | null; link?: (text: string) => Capture | null; cancel: () => void;
  /** Another thing the same button leads to, offered under the camera. */
  more?: { label: string; onPress: () => void };
};

function questionCount(request: Request) {
  const count = request.questions.length;
  return `${count} ${count === 1 ? 'question' : 'questions'}`;
}

export function readAsk(accept: (request: Request) => boolean) {
  return (bytes: Uint8Array): Capture | null => {
    const signed = readRequest(bytes);
    return signed ? { label: `${PERSONAS[signed.asker].name} · ${questionCount(signed)}`, finish: () => current(signed) && accept(signed) } : null;
  };
}

export const askFailure = 'Use a current request from someone else.';
const names = { request: 'request', reply: 'reply', proof: 'proof', desk: 'desk' };

export function readPoster(open: (need: string) => void) {
  return (text: string): Capture | null => {
    const need = readNeedLink(text);
    const read = readNeed(need);
    if (!need || (!read.ok && read.why !== 'newer')) return null;
    return { label: read.ok && read.program ? `${read.program.name} · what you need` : 'A code that says what to bring', finish: () => { open(need); return true; } };
  };
}

/**
 * A phone asks before an app first uses its camera. In a browser nothing would, because the other tab stands in for
 * the camera, so the phone's question is acted once a visit and marked as the harness's. On a phone the system asks
 * for itself. The line under the title is the one this app gives the phone, `cameraPermission` in its app.json.
 */
let camera: 'unasked' | 'allowed' | 'refused' = browser ? 'unasked' : 'allowed';
const CAMERA_USE = 'Scan a request, a reply or an ID on another phone, or the barcode on a license. The app doesn’t save camera images.';
const CAMERA_OFF = 'Allow camera access in Settings to scan.';

function CameraQuestion({ answer }: { answer: (allowed: boolean) => void }) {
  const { night } = look();
  const ink = night ? '#FFFFFF' : '#0B0B0F';
  const choice = (label: string, allowed: boolean) => (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={() => answer(allowed)} sound={allowed ? 'tap' : 'back'} style={{ flex: 1 }}>
      <View style={{ height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: night ? 'rgba(255,255,255,0.14)' : 'rgba(118,118,128,0.16)' }}>
        <Txt style={type(17, 22, allowed ? 600 : 500, ink)}>{label}</Txt>
      </View>
    </Tap>
  );
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }]}>
      <Rise from={6} style={{ alignSelf: 'stretch', maxWidth: 320, marginHorizontal: 'auto', borderRadius: 32, padding: 22, paddingBottom: 18, gap: 8, backgroundColor: night ? '#26282F' : '#F7F7F9' }}>
        <Txt accessibilityRole="header" style={type(18, 23, 700, ink)}>“America” Would Like to Access the Camera</Txt>
        <Txt style={type(15, 21, 400, night ? 'rgba(255,255,255,0.72)' : 'rgba(11,11,15,0.68)')}>{CAMERA_USE}</Txt>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {choice('Don’t Allow', false)}
          {choice('Allow', true)}
        </View>
      </Rise>
      <Txt style={type(12, 18, 600, '#FFFFFF')}>Browser harness · A phone asks this itself</Txt>
    </View>
  );
}

export function Scanner({ side, title, failure, read: parse, link, cancel, more }: ScanProps) {
  const [asked, setAsked] = useState(camera);
  const [error, setError] = useState('');
  const [captured, setCaptured] = useState<Capture>();
  const focused = useIsFocused();
  const frame = useFrame();
  const size = Math.max(170, Math.min(342, frame.width - 56, frame.height - 288));
  const read = useCallback((text: string | null) => {
    const bytes = text && readCode(side, text);
    const found = (bytes && parse(bytes)) || (text && link?.(text));
    if (found) setCaptured(found);
    else setError(!browser && !text ? 'Allow camera access in Settings to scan.' : failure);
  }, [failure, link, parse, side]);
  useEffect(() => {
    if (!focused || !captured) return;
    const timer = setTimeout(() => {
      if (captured.finish()) feel('tick', 'light');
      else {
        setCaptured(undefined);
        setError(failure);
      }
    }, browser ? 1100 : 0);
    return () => clearTimeout(timer);
  }, [captured, failure, focused]);
  if (!focused) return null;
  const guide = browser ? `Show the ${names[side]} code in the other tab.` : 'Fit the whole QR code inside the frame.';
  const answer = (allowed: boolean) => {
    camera = allowed ? 'allowed' : 'refused';
    setAsked(camera);
  };
  const off = asked === 'refused';
  // Only the harness can ask twice. A phone that was told no sends the person to Settings.
  const again = () => {
    if (off) answer(true);
    setError('');
  };
  return (
    <Modal transparent onRequestClose={cancel} animationType="none">
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#09142A', alignItems: 'center', justifyContent: 'center' }}>
        <Rise style={{ gap: 18, alignItems: 'center', width: size }}>
          <Txt style={type(12, 18, 600, C.soft)}>{browser ? 'Browser harness · ' : ''}{sampleMark}</Txt>
          <Txt accessibilityRole="header" style={type(25, 30, 700, '#FFFFFF')}>{off ? 'The camera is off' : error ? 'Couldn’t read that code' : title}</Txt>
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: '#030813', borderRadius: 24, overflow: 'hidden' }}>
            {off || error ? <Icon name="qr" size={64} color={C.soft} /> : asked === 'allowed' ? <Camera size={browser ? size - 48 : size} read={read} /> : null}
            <Svg aria-hidden width={size} height={size} style={{ position: 'absolute', pointerEvents: 'none' }} viewBox="0 0 340 340">
              <Path d="M16 57V29Q16 16 29 16H57 M283 16H311Q324 16 324 29V57 M324 283V311Q324 324 311 324H283 M57 324H29Q16 324 16 311V283" stroke="white" strokeWidth={4} strokeLinecap="round" fill="none" />
            </Svg>
          </View>
          <Txt accessibilityLiveRegion="polite" style={[type(15, 21, 500, '#FFFFFF'), { textAlign: 'center' }]}>{off ? CAMERA_OFF : error || captured?.label || guide}</Txt>
          <View style={{ width: off || error || more ? size : 164, flexDirection: 'row', gap: 10 }}>
            {off || error ? <View style={{ flex: 1 }}><Button dark primary label={off ? 'Allow the camera' : 'Scan again'} onPress={again} /></View>
              : more ? <View style={{ flex: 1 }}><Button dark icon="qr" label={more.label} onPress={more.onPress} /></View> : null}
            <View style={{ flex: 1 }}><Button dark label="Cancel" sound="back" onPress={cancel} /></View>
          </View>
        </Rise>
        {asked === 'unasked' ? <CameraQuestion answer={answer} /> : null}
      </View>
    </Modal>
  );
}

export function Harness({ label, onPress }: { label: string; onPress: () => void }) {
  if (!browser) return null;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`Browser harness: ${label}`} onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6 }}>
      <Txt style={onPage(12.5, 18, 600, 'quiet')}>Browser harness ·</Txt>
      <Txt style={onPage(13.5, 19, 600, 'link')}>{label}</Txt>
      <Icon name="next" size={14} color={look().link} />
    </Tap>
  );
}

export function codeSize(frame: { width: number; height: number }, short: boolean, modules: number, used = 374) {
  const room = Math.min(frame.width - 56, short ? Math.max(224, frame.height - used) : 328);
  const aligned = Math.floor((room * 2) / modules) * modules / 2;
  return room - aligned < 12 ? aligned : room;
}

type CodeProps = { request: Request; bytes: Uint8Array } & (
  | { answerCount: number; accept?: never }
  | { answerCount?: never; accept: (bytes: Uint8Array) => boolean }
);

export function Code({ request, bytes, answerCount, accept }: CodeProps) {
  const [scanning, setScanning] = useState(false);
  const focused = useIsFocused();
  const frame = useFrame();
  const short = useShort();
  const reply = answerCount !== undefined;
  const matrix = useMemo(() => modules(reply ? 'reply' : 'request', bytes), [bytes, reply]);
  const size = codeSize(frame, short, matrix.length);
  const { scenario } = useWallet();
  const read = useCallback((bytes: Uint8Array): Capture => ({ label: 'Reply code read', finish: () => !!accept?.(bytes) }), [accept]);
  const { name, first } = PERSONAS[request.asker];
  const title = !reply ? 'Show your request' : answerCount ? 'Show your proof' : 'You declined';
  const subtitle = questionCount(request) + (reply ? ` · ${answerCount} ${answerCount === 1 ? 'answer' : 'answers'}` : '');
  return (
    <Screen
      title={title}
      followup
      nav="close"
      mark={sampleMark}
      lead={reply ? 'Nothing else is in this code.' : 'Let them scan first. Then scan their reply.'}
      overlay={scanning && accept ? <Scanner side="reply" title="Scan their reply" failure="Use the reply to this request. Nothing saved." read={read} cancel={() => setScanning(false)} /> : null}
      actions={reply
        ? <Button primary label="Done" onPress={closeFlow} sound="back" />
        : <Button primary icon="qr" label="Scan their reply" onPress={() => setScanning(true)} />}>
      <Sheet mt={short ? 6 : 16} style={{ paddingTop: short ? 12 : 18, paddingBottom: short ? 8 : 12, gap: short ? 6 : 12, alignItems: 'center' }}>
        <View style={{ alignSelf: 'stretch', paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Seal size={36} />
          <View style={{ flex: 1, gap: 1 }}>
            <Txt style={type(18, 23, 700)}>{reply ? 'For ' : ''}{name}</Txt>
            <Txt style={type(14, 19, 500, C.ink2)}>{subtitle}</Txt>
          </View>
          <Expiry expires={request.expires} />
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={`${title}. QR code ${reply ? 'for' : 'from'} ${name}, ${subtitle}.`} style={{ width: size, height: size, backgroundColor: '#FFFFFF' }}>
          {focused && !scanning ? <Display matrix={matrix} size={size} /> : null}
        </View>
      </Sheet>
      {reply ? (
        <Txt style={[onPage(15, 21, 500, 'text'), { textAlign: 'center', marginTop: short ? 10 : 18 }]}>
          {answerCount ? `Only ${first} can read your answers.` : `${first} sees only “Declined.”`}
        </Txt>
      ) : <Harness label="Open the other phone" onPress={() => openOtherPhone(request.asker, scenario)} />}
    </Screen>
  );
}
