import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buildMrz } from '../../src/chip/mrz';
import { CardFace } from '../../src/components/document';
import { geometry } from '../../src/components/faces/geometry';
import { FocusRegion } from '../../src/components/focus';
import { Portrait } from '../../src/components/marks';
import { Pop, Tap } from '../../src/components/motion';
import { useSenderWords } from '../../src/components/portal/sender';
import { Icon, Txt } from '../../src/components/ui';
import { feel, timeline } from '../../src/feel';
import { useFrame, useShort } from '../../src/frame';
import { Book, BookGround, percentOf, useBook, type Phase } from '../../src/login/book';
import { Screen } from '../../src/login/ui';
import { closeFlow, returnToApp } from '../../src/navigation';
import { usePersona } from '../../src/store';
import { type } from '../../src/theme';

type Step = 'opening' | 'page' | 'found' | 'reading' | 'sent' | 'accepted' | 'face' | 'matched';

/** What the chip read says as it goes, and how far along it is. The times are in milliseconds from its start. */
const READ: [at: number, line: string, progress: number][] = [
  [0, 'Opening the chip', 0.06],
  [500, 'Reading the details', 0.2],
  [1000, 'Reading the photo', 0.36],
  [1500, 'Reading the photo', 0.52],
  [2000, 'Reading the signature', 0.68],
  [2450, 'Checking it is not a copy', 0.78],
  [2900, 'Checking the signature', 0.88],
];
const READ_MS = 3400;

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const mono = { fontFamily: Platform.OS === 'web' ? 'ui-monospace, Menlo, monospace' : Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: '#1B1B1B' } as const;

/** The two lines at the foot of the sample person’s photo page, built the way a passport prints them. */
function useZone() {
  const person = usePersona();
  const [month, day, year] = person.born.split('/');
  const [d, m, y] = person.passport.expires.split(' ');
  const names = person.name.toUpperCase().split(' ');
  const zone = buildMrz({
    issuingState: 'USA', nationality: 'USA', sex: '<',
    surname: names[names.length - 1], givenNames: names.slice(0, -1).join(' '),
    documentNumber: person.passport.number,
    birthDate: `${year.slice(2)}${month}${day}`,
    expiryDate: `${y.slice(2)}${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}${d}`,
  });
  return [zone.slice(0, 44), zone.slice(44)];
}

/** What the camera is looking at: the photo page of the sample person’s passport, with the two lines it reads outlined. */
function PageView({ found }: { found: boolean }) {
  const { width } = useFrame();
  const short = useShort();
  const still = useReducedMotion();
  const lines = useZone();
  const page = width - 56 - 44;
  const frame = geometry('passport', page);
  const size = (page - 16) / 44 / 0.602;
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (!still) sweep.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [still, sweep]);
  const line = useAnimatedStyle(() => ({ opacity: found || still ? 0 : 0.9, transform: [{ translateY: sweep.value * 30 }] }));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="The camera, on the photo page of a passport. The two lines at its foot are outlined."
      style={{ alignSelf: 'stretch', height: short ? 236 : 300, marginVertical: short ? 8 : 14, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: '#14181F', alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden style={{ width: page, transform: [{ rotate: '-1.5deg' }, { scale: short ? 0.82 : 1 }], borderRadius: 8, overflow: 'hidden', backgroundColor: '#EFE9DC', boxShadow: '0px 10px 30px rgba(0,0,0,0.5)' }}>
        <View style={{ height: frame.height, width: page }}>
          <CardFace design="passport" frame={frame} details="full" />
        </View>
        <View style={{ paddingHorizontal: 8, paddingVertical: 7, gap: 1 }}>
          {lines.map((text) => <Txt key={text} numberOfLines={1} style={{ ...mono, fontSize: size, lineHeight: size * 1.5 }}>{text}</Txt>)}
          <View style={{ position: 'absolute', left: 3, right: 3, top: 3, bottom: 3, borderRadius: 6, borderWidth: 2, borderColor: found ? '#4ADE80' : '#FBBF24' }} />
          <Animated.View style={[{ position: 'absolute', left: 6, right: 6, top: 5, height: 2, borderRadius: 1, backgroundColor: '#FBBF24' }, line]} />
        </View>
      </View>
    </View>
  );
}

/** What the camera is looking at: the sample person’s face, in a round frame that turns green when it matches the chip’s photo. */
function FaceView({ matched }: { matched: boolean }) {
  const person = usePersona();
  const short = useShort();
  const size = short ? 190 : 232;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={matched ? `The camera, on ${person.first}’s face. It matches the photo on the chip.` : `The camera, on ${person.first}’s face`} style={{ width: size + 16, height: size + 16, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size + 16, height: size + 16, borderRadius: (size + 16) / 2, borderWidth: 4, borderColor: matched ? '#4ADE80' : 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
        <View aria-hidden><Portrait size={size} selfie /></View>
      </View>
      <Pop show={matched} style={{ position: 'absolute', right: 6, bottom: 6, width: 46, height: 46, borderRadius: 23, backgroundColor: '#1F9D55', borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={24} sw={3} color="#FFFFFF" />
      </Pop>
    </View>
  );
}

/**
 * The quick way in: the camera reads the photo page, the phone reads the chip, and a look at the camera shows the
 * passport is yours. The chip is what proves the passport is real. The face is what NIST asks for on top of it,
 * because a passport cannot be unlocked the way an ID in a phone’s wallet can.
 *
 * All of it is acted here, with the sample person’s passport and face, and the screen says so. On a phone that can
 * read a chip, the welcome sends a person to the real reader instead (alternative.tsx).
 */
export default function Scan() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { leaving } = useSenderWords();
  const [step, setStep] = useState<Step>('opening');
  const [busy, setBusy] = useState<{ line: string; progress: number }>({ line: READ[0][1], progress: 0.02 });

  const onOpen = useCallback(() => setStep((now) => (now === 'opening' ? 'page' : now)), []);
  const onRested = useCallback(() => setStep((now) => (now === 'found' ? 'reading' : now)), []);
  const onGlow = useCallback(() => feel('success', 'success'), []);
  const onClosed = useCallback(() => setStep((now) => (now === 'accepted' ? 'face' : now)), []);
  const booked = step !== 'face' && step !== 'matched';
  const phase: Phase = step === 'face' || step === 'matched' ? 'accepted' : step;
  const scan = useBook({ phase, back: true, progress: step === 'reading' ? busy.progress : step === 'sent' ? 1 : undefined, onOpen, onRested, onGlow, onClosed });

  useEffect(() => {
    if (!focused) return;
    if (step === 'page') return timeline([[1700, () => { setStep('found'); feel('tick', 'soft'); }]]);
    if (step === 'reading') {
      return timeline([
        ...READ.map(([at, line, progress]): [number, () => void] => [at, () => setBusy({ line, progress })]),
        [READ_MS, () => setStep('sent')],
      ]);
    }
    if (step === 'sent') return timeline([[900, () => setStep('accepted')]]);
    if (step === 'face') return timeline([[1900, () => { setStep('matched'); feel('success', 'success'); }]]);
    if (step === 'matched') return timeline([[1300, () => returnToApp('passport')]]);
  }, [step, focused]);

  const title = { opening: 'Scan your passport', page: 'Scan the photo page', found: 'Found it', reading: 'Reading passport chip', sent: 'Chip read', accepted: 'Chip accepted', face: 'Now look at the camera', matched: 'It’s you' }[step];
  const line = {
    opening: 'Open it to the photo page.',
    page: 'Frame both bottom lines.',
    found: 'Rest the phone on the back cover.',
    reading: busy.line,
    sent: 'You can lift your phone.',
    accepted: 'The State Department signed it.',
    face: 'Your face is compared with the photo on the chip.',
    matched: leaving,
  }[step];
  const label = step === 'accepted' ? 'Chip accepted' : step === 'sent' ? 'Chip read' : step === 'reading' ? `Reading your passport, ${percentOf(busy.progress)} percent` : step === 'opening' ? 'A passport' : step === 'page' ? 'The two lines at the foot of the photo page are outlined.' : 'An open passport at the back cover, with a phone resting on it';
  return (
    <FocusRegion title="Scan your passport">
      <View style={{ flex: 1 }}>
        <Screen
          title={title}
          line={line}
          ground={booked ? <BookGround scan={scan} /> : null}
          art={booked ? <Book scan={scan} label={label} /> : <View style={{ height: 58 }} />}
          action={(
            <View style={{ gap: 10 }}>
              {step === 'opening' || step === 'page' ? (
                <Tap accessibilityRole="button" accessibilityLabel="No passport? Other ways to verify" onPress={() => router.replace('/ways')} scale={0.985} highlight="#FFFFFF22"
                  style={{ alignSelf: 'stretch', height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.34)' }}>
                  <Txt style={type(16, 22, 600, '#FFFFFF')}>No passport? Other ways to verify</Txt>
                </Tap>
              ) : null}
              <Txt style={[type(13, 18, 600, '#DCE5F6'), { textAlign: 'center' }]}>{Platform.OS === 'web' ? 'Browser harness: a sample passport and face, acted.' : 'Acted. This phone can’t read a chip.'}</Txt>
            </View>
          )}>
          {step === 'page' ? <PageView found={false} /> : step === 'face' || step === 'matched' ? <FaceView matched={step === 'matched'} /> : null}
        </Screen>
        <Tap accessibilityRole="button" accessibilityLabel="Close" sound="back" onPress={() => closeFlow()} hitSlop={8}
          style={{ position: 'absolute', left: 16, top: Math.max(insets.top, 10) + 22, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,16,40,0.42)' }}>
          <Icon name="close" size={20} sw={2.3} color="#FFFFFF" />
        </Tap>
      </View>
    </FocusRegion>
  );
}
