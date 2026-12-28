import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useShort } from '../../src/frame';
import { MONEY } from '../../src/look';
import { continueWithLogin, useFeature, usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { FullCard } from '../../src/components/cards';
import { Mark, PrintedMark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { linkTarget, Page } from '../../src/components/portal/page';

// The colours of Treasury's Trump Accounts app: cream paper, near-black ink, a slate button, green for money.
const cream = '#FAF5EB';
const ink = '#0D1018';
const body = '#434957';
const quiet = '#6A6E78';
const line = '#E7E0CF';
const slate = '#2D3A50';
const white = '#FFFFFF';

/** A headline or a figure. With the `americaFont` flag on it is a narrow serif like that app's; off, the phone's own font. */
const display = (size: number, lineHeight: number, serif: boolean, color = ink) =>
  serif
    ? ({ fontFamily: 'InstrumentSerif', fontSize: Math.round(size * 1.26), lineHeight, color, letterSpacing: -0.2 } as const)
    : ({ ...type(size, lineHeight, 700, color), letterSpacing: size < 24 ? -0.2 : -0.6 } as const);

/**
 * A stand-in for Treasury's Trump Accounts app, at the moment after a parent has claimed a child's account there.
 * Claiming meant passing that app's own ID check. This page offers to carry the result to Login.gov, so the
 * parent is verified there without a second check. Its look follows that app's: cream paper, a certificate with a
 * gold seal, green for money, a slate button. The certificate is our own drawing and the layout is ours. Nothing
 * here is Treasury's artwork, and the page does not copy a screen of the app.
 */
function Header({ serif }: { serif: boolean }) {
  const short = useShort();
  return (
    <View style={{ minHeight: short ? 48 : 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View accessible accessibilityRole="image" accessibilityLabel="Trump Accounts" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <Mark name="accounts" size={short ? 28 : 32} />
        <Txt style={display(17, 24, serif)}>Trump Accounts</Txt>
      </View>
      <Txt style={type(14, 19, 500, quiet)}>Treasury</Txt>
    </View>
  );
}

function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderColor: line }}>
      <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        scale={1} highlight="#EFE8D6" style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 10, gap: 12 }}>
        <Txt style={[type(16, 22, 600, ink), { flex: 1 }]}>{label}</Txt>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon name="next" size={18} color={quiet} /></View>
      </Tap>
      {open ? <Txt style={[type(15, 22, 400, body), { paddingBottom: 16 }]}>{children}</Txt> : null}
    </View>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 1 }}>
      <Txt style={type(12.5, 17, 500, quiet)}>{label}</Txt>
      {children}
    </View>
  );
}

export function Accounts() {
  const person = usePersona();
  const short = useShort();
  const serif = useFeature('americaFont');
  const child = person.children.find((c) => c.trump === 'claim') ?? person.children[0];
  const first = child?.first ?? 'Your child';
  return (
    <Page title="Trump Accounts" enter={false} header={<Header serif={serif} />} background={cream} bar={cream}>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingBottom: 22, gap: short ? 13 : 20 }}>
        <View style={{ marginTop: short ? -6 : -2 }}>
          <FullCard design="account" child={child?.name ?? first} compact />
        </View>
        <View style={{ gap: short ? 5 : 8, alignItems: 'center' }}>
          <Txt accessibilityRole="header" aria-level={1} style={[display(short ? 25 : 29, short ? 31 : 37, serif), { textAlign: 'center' }]}>{first}’s account is claimed</Txt>
          <Txt style={[type(short ? 15 : 16, short ? 21 : 23, 400, body), { textAlign: 'center' }]}>You verified your identity here with a photo ID and a selfie. You now manage this account for {first}.</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: line, paddingVertical: short ? 8 : 12 }}>
          <Figure label="Seed deposit"><Txt style={display(21, 28, serif, MONEY)}>$1,000</Txt></Figure>
          <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: line }} />
          <Figure label="Managed by"><Txt numberOfLines={1} adjustsFontSizeToFit style={[type(15, 28, 600, ink), { paddingHorizontal: 8 }]}>{person.name}, parent</Txt></Figure>
        </View>
        <View style={{ gap: short ? 9 : 12 }}>
          <Txt accessibilityRole="header" aria-level={2} style={display(20, 27, serif)}>Add it to Login.gov</Txt>
          <Txt style={type(short ? 15 : 16, short ? 21 : 23, 400, body)}>Keep {first}’s account with your other government cards. Treasury can tell Login.gov it has checked your ID, so you won’t show it again.</Txt>
          <Tap accessibilityRole="button" accessibilityLabel="Add to Login.gov" onPress={continueWithLogin} scale={0.985} highlight="#FFFFFF22"
            style={{ backgroundColor: slate, minHeight: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' }}>
            <Txt style={type(17, 23, 600, white)}>Add to</Txt>
            <PrintedMark name="white" width={114} height={16.5} />
          </Tap>
          <Txt style={[type(13.5, 19, 400, quiet), { textAlign: 'center' }]}>You see what is sent before anything goes. Your ID photo and selfie stay here.</Txt>
        </View>
        <View style={{ borderBottomWidth: 1, borderColor: line }}>
          <Disclosure label="What does Login.gov get?">Your name and date of birth, how and when your ID was checked, and that you manage {first}’s account. It does not get your ID photo, your selfie, a Social Security number or the account number.</Disclosure>
          <Disclosure label="Do I have to?">No. {first}’s account stays claimed either way, and you can keep managing it here.</Disclosure>
        </View>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Icon name="lock" color={quiet} size={16} />
        <Txt style={type(13.5, 19, 400, quiet)}>U.S. Department of the Treasury</Txt>
      </View>
    </Page>
  );
}
