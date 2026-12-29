import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNfc } from '../../src/chip/use-nfc';
import { useFrame, useShort } from '../../src/frame';
import { greetingType, look } from '../../src/look';
import { useSenderWords } from '../../src/components/portal/sender';
import { cancelSignIn, usePersona, useSender, useWallet } from '../../src/store';
import { greetingSize, helloTop, inks } from '../../src/sun';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';
import { AmericaMark } from '../../src/components/america/mark';
import { Sky, skyAt, useSky } from '../../src/components/america/sky';
import { Connection, type End } from '../../src/components/connect';
import { FocusRegion } from '../../src/components/focus';
import { Rise, Tap } from '../../src/components/motion';
import { OnSky, Txt, useSurface } from '../../src/components/ui';
import type { Method } from '../../src/proof/options';

/** The way in the phone chose: one button and its words, navy by day and ivory at night. */
function Way({ label, onPress }: { label: string; onPress: () => void }) {
  const l = look();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scale={0.985} highlight={l.night ? '#0B143326' : '#FFFFFF22'}
      style={{ height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: l.fill, boxShadow: l.night ? '0px 10px 28px rgba(0,0,0,0.36)' : '0px 1px 2px rgba(0,38,100,0.20), 0px 10px 24px rgba(0,38,100,0.20)' }}>
      <Txt style={type(18, 24, 600, l.onFill)}>{label}</Txt>
    </Tap>
  );
}

// Every other way to verify, each with a button of its own, so nobody opens a list to learn what there is. `say`
// is what a screen reader adds to the two words on the button.
const OTHERS: { method: Method; label: string; say: string }[] = [
  { method: 'passport', label: 'Passport', say: 'Scan a passport book with this phone' },
  { method: 'id', label: 'ID card', say: 'A state ID card and a selfie' },
  { method: 'visit', label: 'In person', say: 'Show your ID at a Post Office' },
  { method: 'agency', label: 'No SSN', say: 'For someone without a Social Security number' },
];

/** One of the other ways in: a quiet button of glass on the sky, its words alone, beside the rest in one row. */
function Other({ label, say, onPress }: { label: string; say: string; onPress: () => void }) {
  const l = look();
  const surface = useSurface();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`${label}. ${say}`} onPress={onPress} scale={0.97} highlight={l.down}
      style={{ flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...surface }}>
      <Txt numberOfLines={1} style={type(14.5, 19, 600, l.control)}>{label}</Txt>
    </Tap>
  );
}

const ENDS: Record<'irs' | 'va' | 'utah' | 'medicaid', End> = { irs: 'irs', va: 'va', utah: 'utah', medicaid: 'medicaid' };
/** How long the opening takes to clear, in milliseconds. The page’s own words wait for it, so two lines never cross. */
const CLEARS = 150;

/**
 * America before it knows who is holding the phone. It is the opening screen with a way in: the hour’s sky from
 * edge to edge, the words where the opening has “Hello, America” and in the same serif, one line that says plainly
 * what happens next, and one navy button. Nothing is drawn on it: no icons, no agency seals and no picture (Sahil,
 * 2026-12-29: “Remove the icons and seals from splash completely”, and of “One look and you’re in”, “ai slop and
 * vague”).
 *
 * The quick ways in both check an ID the government already issued: the ID in the phone’s wallet when there is one,
 * and otherwise a passport, read by the camera and then by its chip. Under the button every other way has a quiet
 * button of its own (Sahil, 2026-12-28: a button for each way, not a link that hides what is available).
 *
 * It is the same page when another app sent the person here to sign in. Then the two apps’ icons stand over the
 * words with dots between them, the page says which app, and it offers the way back.
 */
export function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrame();
  const short = useShort();
  const l = look();
  const { sky } = useSky();
  const { opening } = useWallet();
  const person = usePersona();
  const sender = useSender();
  const { the, back } = useSenderWords();
  // Another app sent the person here. Treasury's has a page of its own, so it never reaches this one.
  const partner = sender === 'accounts' ? null : sender;
  // The phone is asked first, silently, whether its wallet holds an ID this app can request. An iPhone answers yes
  // or no and nothing more; here the sample person stands in for that answer. So the page has one button and nobody
  // has to know what a wallet ID is: with one, it is shared, and without one the passport is scanned.
  const held = !!person.walletId;
  // A phone that can read a chip reads the real passport. Anywhere else the scan is acted.
  const nfc = useNfc();
  const scan = () => router.push(sender === 'medicaid' && person.itin ? '/itin-chip' : person.itin ? '/itin' : nfc ? '/alternative?method=passport' : '/scan');
  const cancel = partner === 'irs' ? 'Cancel and return to IRS' : `Cancel and ${back.charAt(0).toLowerCase()}${back.slice(1)}`;

  // The headline, a softer part and then the part it lands on, as the greeting has. Each is a line of its own unless
  // the two are short enough to stand on one, as “Hello, America” does on the opening.
  const [lead, name, one] = held ? ['ID found', 'in your wallet', false] as const
    : !partner ? ['Hello,', 'America', true] as const
      : partner === 'utah' ? ['Verify for', 'your claim', false] as const
        : partner === 'medicaid' ? ['Verify for', 'your application', false] as const
          : ['Sign in to', the, true] as const;
  // What happens next, said plainly: what is shared or scanned, what checks it, and what that gets the person.
  const share = `Use ${UNLOCK} to share it with America.`;
  const says = held
    ? (partner === 'utah' ? `${share} That verifies your identity for your unemployment claim.`
      : partner === 'medicaid' ? `${share} That verifies your identity for your application.`
        : partner ? `${share} That verifies your identity and signs you in to ${the}.`
          : `${share} That verifies your identity.`)
    : partner === 'medicaid' ? 'Verify your identity with your passport and a selfie. You don’t need a Social Security number.'
      : partner ? `Verify your identity once with your passport. After that, you sign in with ${UNLOCK}.`
        : 'One app for every government agency. To start, verify your identity with your passport.';

  // The type and the place of the opening's words (splash.tsx), so they are standing here when it clears.
  const size = greetingSize(width, short);
  const line = size + 6;
  const lines = one ? 1 : 2;
  const icons = short ? 60 : 72;
  const above = partner ? icons + (short ? 18 : 26) : 0;
  const y = helloTop(height, line) - ((lines - 1) * line) / 2 + above / 2 - (partner ? 6 : 0);
  // Words on the sky are in the inks it takes at their height: white at night, ink by day, and a softer one of each.
  const at = (from: number, to: number) => inks([skyAt(sky, from / height), skyAt(sky, to / height)], l.night);
  const head = at(y, y + lines * line);
  const body = at(y + lines * line, y + lines * line + 100).soft;
  const foot = at(height - 150, height).soft;
  const top = Math.max(insets.top, 10) + 30;
  // The opening's own words are these when the page says hello, so they stay put. Anything else comes up as it clears.
  const greets = !held && !partner;
  const headline = (
    <Txt accessibilityRole="header" aria-level={1} style={[greetingType(size, line, head.soft), { textAlign: 'center' }]}>
      {lead}{one ? ' ' : '\n'}<Txt style={{ color: head.title }}>{name}</Txt>
    </Txt>
  );
  return (
    <FocusRegion title="America">
      <View style={{ flex: 1, backgroundColor: l.page }}>
        <Sky sky={sky} />
        <OnSky value>
          <View style={{ position: 'absolute', zIndex: 1, top, left: 20, right: 20, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View accessible accessibilityRole="image" accessibilityLabel="America">
              <AmericaMark size={21} light={l.night} ink={head.title} />
            </View>
            <Tap accessibilityRole="button" accessibilityLabel="Account and settings" onPress={() => router.push('/account')} hitSlop={8}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Txt style={type(15, 20, 600, l.night ? '#FFFFFF' : l.link)}>Settings</Txt>
            </Tap>
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, top: y - above, paddingHorizontal: 30, alignItems: 'center' }}>
            {partner ? (
              <View style={{ height: above }}>
                <Connection key={opening} delay={CLEARS} from={ENDS[partner]} to="america" size={icons} dark={l.night} label={`${partner === 'irs' ? 'The IRS' : partner === 'va' ? 'The VA' : partner === 'utah' ? 'Utah Workforce Services' : 'Utah Medicaid'} is asking America who you are`} />
              </View>
            ) : null}
            {greets ? headline : <Rise key={opening} delay={CLEARS} from={10}>{headline}</Rise>}
            <Rise key={`says-${opening}`} delay={CLEARS} index={1} style={{ marginTop: short ? 10 : 14 }}>
              <Txt style={[type(17, 25, 400, body), { textAlign: 'center' }]}>{says}</Txt>
            </Rise>
          </View>
          <View style={{ flex: 1 }} />
          <Rise key={`ways-${opening}`} delay={CLEARS} index={2} style={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 12) + (partner ? 0 : short ? 8 : 14), gap: short ? 10 : 14 }}>
            {held
              ? <Way label="Verify with this ID" onPress={() => router.push('/verify')} />
              : <Way label="Scan your passport" onPress={scan} />}
            <Txt style={[type(13, 18, 600, foot), { textAlign: 'center' }]}>Or verify with</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {OTHERS.filter(({ method }) => (held || method !== 'passport') && !(partner === 'medicaid' && method === 'agency')).map(({ method, label, say }) => (
                <Other key={method} label={label} say={say}
                  onPress={() => (method === 'passport' ? scan() : person.itin && method === 'agency' ? router.push('/itin') : router.push({ pathname: '/alternative', params: { method } }))} />
              ))}
            </View>
            {partner ? (
              <Tap accessibilityRole="button" accessibilityLabel={cancel} onPress={cancelSignIn} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, marginTop: short ? -8 : -6 }}>
                <Txt style={type(15, 20, 500, foot)}>{cancel}</Txt>
              </Tap>
            ) : null}
          </Rise>
        </OnSky>
      </View>
    </FocusRegion>
  );
}
