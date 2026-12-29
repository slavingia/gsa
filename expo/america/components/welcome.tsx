import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNfc } from '../../src/chip/use-nfc';
import { useShort } from '../../src/frame';
import { look, NAVY, PRINT, title } from '../../src/look';
import { useSenderWords } from '../../src/components/portal/sender';
import { cancelSignIn, useFeature, usePersona, useSender } from '../../src/store';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { FocusRegion } from '../../src/components/focus';
import { LinearGradient } from '../../src/components/gradient';
import { Mark, PrintedMark, type Emblem } from '../../src/components/marks';
import { PopIn, Rise, Tap } from '../../src/components/motion';
import { Icon, Txt, type IconName } from '../../src/components/ui';
import { AmericaMark } from '../../src/components/america/mark';
import { Booklet } from '../../src/login/book';
import type { Method } from '../../src/proof/options';

const AGENCIES: Emblem[] = ['ssa', 'va', 'irs', 'state'];

/** The way in the phone chose: one button with a picture on it, navy by day and ivory at night. */
function Way({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  const l = look();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.985} highlight={l.night ? '#0B143326' : '#FFFFFF22'}
      style={{ height: 58, borderRadius: 29, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, overflow: 'hidden', backgroundColor: l.fill, boxShadow: l.night ? '0px 10px 28px rgba(0,0,0,0.36)' : '0px 1px 2px rgba(0,38,100,0.20), 0px 10px 24px rgba(0,38,100,0.20)' }}>
      <Icon name={icon} size={22} color={l.onFill} />
      <Txt style={type(18, 24, 600, l.onFill)}>{label}</Txt>
    </Tap>
  );
}

// Every other way to verify, each with a button of its own, so nobody opens a list to learn what there is. `say`
// is what a screen reader adds to the two words on the button.
const OTHERS: { method: Method; label: string; icon: IconName; say: string }[] = [
  { method: 'passport', label: 'Passport', icon: 'passport', say: 'Scan a passport book with this phone' },
  { method: 'id', label: 'ID card', icon: 'id', say: 'A state ID card and a selfie' },
  { method: 'visit', label: 'In person', icon: 'building', say: 'Show your ID at a Post Office' },
  { method: 'agency', label: 'No SSN', icon: 'person', say: 'For someone without a Social Security number' },
];

/** One of the other ways in: a quiet button with a fine edge, beside the rest in one row. White by day, a dark sheet at night. */
function Other({ label, icon, say, onPress }: { label: string; icon: IconName; say: string; onPress: () => void }) {
  const short = useShort();
  const l = look();
  const ink = l.night ? l.control : NAVY;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`${label}. ${say}`} onPress={onPress} scale={0.97} highlight={l.night ? '#FFFFFF14' : '#00266412'}
      style={{ flex: 1, height: short ? 64 : 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: short ? 3 : 5, overflow: 'hidden', backgroundColor: l.night ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: l.night ? l.line : 'rgba(0,38,100,0.16)', boxShadow: l.night ? undefined : '0px 1px 2px rgba(13,20,36,0.04)' }}>
      <Icon name={icon} size={23} color={ink} sw={1.8} />
      <Txt numberOfLines={1} style={type(13, 17, 600, ink)}>{label}</Txt>
    </Tap>
  );
}

const STITCHES = Array.from({ length: 19 }, (_, i) => i);

/**
 * What the phone found: an ID, rising out of a wallet, with a check on it. The card carries no name and no face,
 * because before anyone is asked the phone says only that an ID of this kind is there.
 */
function Found({ kind }: { kind: 'state' | 'passport' }) {
  const short = useShort();
  const width = short ? 168 : 212;
  const height = Math.round(width / 1.586);
  const pocket = Math.round(height * 0.44);
  const bar = { borderRadius: 5, backgroundColor: '#C9D5E6' } as const;
  // At night the page is as dark as the wallet, so the wallet is a lighter blue with a fine edge, and shadows are black.
  const night = look().night;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="An ID card in a wallet, with a check mark on it" style={{ alignSelf: 'center', width: width + 60, height: height + 30, alignItems: 'center' }}>
      <Rise from={34} delay={140} style={{ position: 'absolute', top: 0 }}>
        <View aria-hidden style={{ width, height, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(0,38,100,0.16)', boxShadow: night ? '0px 12px 28px rgba(0,0,0,0.42)' : '0px 12px 28px rgba(0,38,100,0.22)', transform: [{ rotate: '-3deg' }] }}>
          <LinearGradient colors={['#FFFFFF', '#E6EEF9']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ height: Math.round(height * 0.23), paddingHorizontal: 12, justifyContent: 'center', backgroundColor: NAVY }}>
            <Txt style={type(12.5, 15, 700, '#FFFFFF')}>{kind === 'state' ? 'State ID' : 'Passport ID'}</Txt>
          </View>
          <View style={{ flex: 1, flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingTop: 10 }}>
            <View style={{ width: Math.round(width * 0.25), height: Math.round(width * 0.3), borderRadius: 8, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: '#D8E1EE' }}>
              <Icon name="person" size={Math.round(width * 0.22)} color="#8FA3C0" />
            </View>
            <View style={{ flex: 1, gap: 7, paddingTop: 4 }}>
              <View style={[bar, { height: 9, width: '84%' }]} />
              <View style={[bar, { height: 7, width: '56%', opacity: 0.7 }]} />
              <View style={[bar, { height: 7, width: '68%', opacity: 0.7 }]} />
            </View>
          </View>
        </View>
      </Rise>
      <View aria-hidden style={{ position: 'absolute', bottom: 0, width: width + 60, height: pocket, borderRadius: 20, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden', backgroundColor: night ? '#1C3688' : '#0A2152', borderWidth: night ? 1 : 0, borderColor: 'rgba(255,255,255,0.14)', boxShadow: night ? '0px 10px 24px rgba(0,0,0,0.46)' : '0px 10px 24px rgba(0,38,100,0.28)' }}>
        <LinearGradient colors={night ? ['#2F52B8', '#1C3688'] : ['#17377A', '#0A2152']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 14, right: 14, top: 9, flexDirection: 'row', justifyContent: 'space-between' }}>
          {STITCHES.map((i) => <View key={i} style={{ width: 7, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.34)' }} />)}
        </View>
      </View>
      <View aria-hidden style={{ position: 'absolute', top: -10, right: 12 }}>
        <PopIn delay={560}>
          <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1F9D55', borderWidth: 3, borderColor: '#FFFFFF', boxShadow: '0px 6px 14px rgba(31,157,85,0.36)' }}>
            <Icon name="check" size={25} sw={3} color="#FFFFFF" />
          </View>
        </PopIn>
      </View>
    </View>
  );
}

/**
 * America before it knows who is holding the phone. There is one navy button. The quick ways in both check an ID the
 * government already issued: the ID in the phone’s wallet when there is one, and otherwise a passport, read by the
 * camera and then by its chip. Under it every other way has a quiet button of its own (Sahil, 2026-12-28: a button
 * for each way, not a link that hides what is available).
 * It is the same page when another app sent the person here to sign in, and then it says which app and offers the
 * way back. The page follows America.gov’s: the flag and the name in the corner, a greeting, navy to press. Once
 * someone is in, the name is not printed again.
 */
export function Welcome() {
  const insets = useSafeAreaInsets();
  const short = useShort();
  const l = look();
  const america = useFeature('americaFont');
  const person = usePersona();
  const sender = useSender();
  const { the, back } = useSenderWords();
  // Another app sent the person here. Treasury's has a page of its own, so it never reaches this one.
  const partner = sender === 'accounts' ? null : sender;
  // The phone is asked first, silently, whether its wallet holds an ID this app can request. An iPhone answers yes
  // or no and nothing more; here the sample person stands in for that answer. So the page has one button and nobody
  // has to know what a wallet ID is: with one, a look is enough, and without one the passport is scanned.
  const held = !!person.walletId;
  // A phone that can read a chip reads the real passport. Anywhere else the scan is acted.
  const nfc = useNfc();
  const scan = () => router.push(sender === 'medicaid' && person.itin ? '/itin-chip' : person.itin ? '/itin' : nfc ? '/alternative?method=passport' : '/scan');
  const cancel = partner === 'irs' ? 'Cancel and return to IRS' : `Cancel and ${back.charAt(0).toLowerCase()}${back.slice(1)}`;
  const top = Math.max(insets.top, 10) + 30;
  return (
    <FocusRegion title="America">
      <View style={{ flex: 1, backgroundColor: l.page }}>
        {/* A sky behind the top of the page, where America.gov has a photograph of one: pale by day, and at night the
            deep blue Home's sky has then, so the name on it is in the ink of the hour. */}
        <LinearGradient colors={l.night ? ['#24377F', '#141D4A', l.page] : ['#DDE8F6', '#EEF1F1', l.page]} locations={[0, 0.55, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '46%' }} />
        <View style={{ position: 'absolute', zIndex: 1, top, left: 20, right: 20, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <AmericaMark size={21} ink={l.night ? l.title : PRINT.ink} />
            {partner ? <>
              <View style={{ height: 24, width: 1, marginHorizontal: 4, backgroundColor: l.night ? l.line : 'rgba(13,20,36,0.18)' }} />
              {partner === 'irs' ? <PrintedMark name="irsBlue" width={58} height={22} tint={l.night ? '#FFFFFF' : undefined} /> : <Mark name={partner === 'va' ? 'va' : 'dws'} size={28} />}
            </> : null}
          </View>
          <Tap accessibilityRole="button" accessibilityLabel="Account and settings" onPress={() => router.push('/account')} hitSlop={8}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
            <Txt style={type(15, 20, 600, l.night ? l.link : NAVY)}>Settings</Txt>
          </Tap>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 28, paddingTop: 44, gap: short ? 18 : 28 }}>
          {held ? <Found kind={person.walletId!} /> : person.itin ? null : <View style={{ alignSelf: 'center' }}><Booklet compact /></View>}
          <View style={{ gap: 12 }}>
            {held ? (
              <Txt accessibilityRole="header" aria-level={1} style={[title(short ? 34 : 40, short ? 40 : 47, america, l.title), { textAlign: 'center' }]}>{'ID found\nin your wallet'}</Txt>
            ) : (
              <Txt accessibilityRole="header" aria-level={1} style={[title(short ? 40 : 47, short ? 47 : 56, america, l.title), { textAlign: 'center' }]}>{!partner ? 'Hello, America' : partner === 'utah' ? 'Verify for your claim' : partner === 'medicaid' ? 'Show it’s you' : `Sign in to ${the}`}</Txt>
            )}
            <Txt style={[type(18, 26, 400, l.text), { textAlign: 'center' }]}>
              {held ? (partner === 'utah' ? 'One look proves it’s you.\nNo selfie, no typing.' : partner ? `One look and you’re signed in to ${the}.` : 'One look and you’re in.\nNo selfie, no typing.')
                : partner === 'medicaid' ? 'Your passport and a look.\nNo Social Security number.' : partner ? `Check your ID once. After that it’s just ${UNLOCK}.` : 'One app for every agency. Check your ID once and you’re in.'}
            </Txt>
          </View>
          <View style={{ gap: short ? 10 : 14 }}>
            {held
              ? <Way icon="wallet" label="Continue" onPress={() => router.push('/verify')} />
              : <Way icon="passport" label="Scan your passport" onPress={scan} />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: l.line }} />
              <Txt style={type(13, 18, 600, l.quiet)}>Or verify with</Txt>
              <View style={{ flex: 1, height: 1, backgroundColor: l.line }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {OTHERS.filter(({ method }) => (held || method !== 'passport') && !(partner === 'medicaid' && method === 'agency')).map(({ method, label, icon, say }) => (
                <Other key={method} label={label} icon={icon} say={say}
                  onPress={() => (method === 'passport' ? scan() : person.itin && method === 'agency' ? router.push('/itin') : router.push({ pathname: '/alternative', params: { method } }))} />
              ))}
            </View>
          </View>
          {partner ? (
            <Tap accessibilityRole="button" accessibilityLabel={cancel} onPress={cancelSignIn} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, marginTop: short ? -14 : -18 }}>
              <Txt style={type(15, 20, 500, l.quiet)}>{cancel}</Txt>
            </Tap>
          ) : (
            <View accessible accessibilityRole="image" accessibilityLabel="Social Security, Veterans Affairs, the IRS and the State Department" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
              {AGENCIES.map((name) => <Mark key={name} name={name} size={short ? 40 : 46} />)}
            </View>
          )}
        </View>
      </View>
    </FocusRegion>
  );
}
