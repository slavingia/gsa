import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useShort } from '../../src/frame';
import { continueWithLogin, usePersona } from '../../src/store';
import { type } from '../../src/theme';
import { CardTile } from '../../src/components/faces/tile';
import { Mark, PrintedMark } from '../../src/components/marks';
import { Tap } from '../../src/components/motion';
import { Icon, Txt } from '../../src/components/ui';
import { linkTarget, Page } from '../../src/components/portal/page';

const deep = '#2E2209';
const brown = '#5C4210';
const body = '#4A4132';
const line = '#E4DAC2';
const paper = '#FBF7EE';
const white = '#FFFFFF';
const green = '#216E46';

/**
 * A stand-in for Treasury's Trump Accounts app, at the moment after a parent has claimed a child's account there.
 * Claiming meant passing that app's own ID check. This page offers to carry the result to Login.gov, so the
 * parent is verified there without a second check. The layout is ours. It does not copy the app.
 */
function Header() {
  const short = useShort();
  return (
    <View style={{ minHeight: short ? 58 : 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: white, borderBottomWidth: 1, borderColor: line }}>
      <View accessible accessibilityRole="image" accessibilityLabel="Trump Accounts" style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
        <Mark name="accounts" size={short ? 32 : 36} />
        <Txt style={type(19, 24, 800, deep)}>Trump Accounts</Txt>
      </View>
      <Txt style={type(14, 19, 500, brown)}>Treasury</Txt>
    </View>
  );
}

function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: 1, borderColor: line }}>
      <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        scale={1} highlight="#F3EAD3" style={{ ...linkTarget, flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 10, gap: 12 }}>
        <Txt style={[type(17, 23, 700, brown), { flex: 1 }]}>{label}</Txt>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon name="next" size={19} color={brown} /></View>
      </Tap>
      {open ? <Txt style={[type(16, 23, 400, body), { paddingBottom: 16 }]}>{children}</Txt> : null}
    </View>
  );
}

function Fact({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <Txt style={type(15, 21, 400, body)}>{label}</Txt>
      <Txt style={[type(15, 21, 700, deep), { flexShrink: 1, textAlign: 'right' }]}>{value}</Txt>
    </View>
  );
}

export function Accounts() {
  const person = usePersona();
  const short = useShort();
  const child = person.children.find((c) => c.trump === 'claim') ?? person.children[0];
  const first = child?.first ?? 'Your child';
  return (
    <Page title="Trump Accounts" enter={false} header={<Header />} background={paper}>
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: short ? 18 : 26, paddingBottom: 22, gap: short ? 15 : 20 }}>
        <View style={{ gap: 8 }}>
          <Txt accessibilityRole="header" aria-level={1} style={[type(short ? 27 : 31, short ? 33 : 37, 800, deep), { letterSpacing: -0.6 }]}>{first}’s account is claimed</Txt>
          <Txt style={type(17, 24, 400, body)}>You verified your identity here with a photo ID and a selfie. You now manage this account for {first}.</Txt>
        </View>
        <View style={{ backgroundColor: white, borderWidth: 1, borderColor: line, borderRadius: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingBottom: 13 }}>
            <CardTile id="account" width={56} />
            <View style={{ flex: 1, gap: 1 }}>
              <Txt style={type(18, 23, 700, deep)}>{child?.name ?? first}</Txt>
              <Txt style={type(14, 19, 400, body)}>Trump Account</Txt>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="check" size={17} sw={2.6} color={green} />
              <Txt style={type(14, 19, 700, green)}>Claimed</Txt>
            </View>
          </View>
          <Fact first label="Managed by" value={`${person.name}, parent`} />
          <Fact label="Seed deposit" value="$1,000" />
        </View>
        <View style={{ gap: 12 }}>
          <Txt accessibilityRole="header" aria-level={2} style={type(21, 27, 800, deep)}>Add it to Login.gov</Txt>
          <Txt style={type(16, 23, 400, body)}>Keep {first}’s account with your other government cards. Treasury can tell Login.gov it has checked your ID, so you won’t show it again.</Txt>
          <Tap accessibilityRole="button" accessibilityLabel="Add to Login.gov" onPress={continueWithLogin} scale={0.99} highlight="#00000030"
            style={{ backgroundColor: '#205493', minHeight: 54, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' }}>
            <Txt style={type(18, 24, 700, white)}>Add to</Txt>
            <PrintedMark name="white" width={118} height={17} />
          </Tap>
          <Txt style={type(14, 20, 400, body)}>You see what is sent before anything goes. Your ID photo and selfie stay here.</Txt>
        </View>
        <View style={{ borderBottomWidth: 1, borderColor: line }}>
          <Disclosure label="What does Login.gov get?">Your name and date of birth, how and when your ID was checked, and that you manage {first}’s account. It does not get your ID photo, your selfie, a Social Security number or the account number.</Disclosure>
          <Disclosure label="Do I have to?">No. {first}’s account stays claimed either way, and you can keep managing it here.</Disclosure>
        </View>
      </View>
      <View style={{ backgroundColor: '#F3EDE0', borderTopWidth: 1, borderColor: line, paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Icon name="lock" color={body} size={18} />
        <Txt style={type(15, 21, 400, body)}>U.S. Department of the Treasury</Txt>
      </View>
    </Page>
  );
}
