import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FullCard } from '../../../src/components/cards';
import { geometry } from '../../../src/components/faces/geometry';
import { Avatar, Button } from '../../../src/components/glass';
import { Review } from '../../components/review';
import { Vouch } from '../../components/vouch';
import { Screen } from '../../../src/components/screen';
import { Start } from '../../../src/components/start';
import { PeekStack } from '../../../src/components/stack';
import { Txt } from '../../../src/components/ui';
import { UNLOCK } from '../../../src/unlock';
import { useFrame, useShort } from '../../../src/frame';
import { useFeature, usePersona, useWallet } from '../../../src/store';
import { C, onDenim, type } from '../../../src/theme';
import { sampleMark, verificationStart } from '../../../src/verifier/channel';
import { usePlaying } from '../../../src/screens/playing';
import { openApp } from '../../../src/apps/phone';

export default function Login() {
  const { surface, sessions, sender } = useWallet();
  if (surface === 'start') return sender === 'accounts' ? <Vouch /> : <Start />;
  if (surface === 'review' && sessions[0] && !sessions[0].ended) return <Review session={sessions[0]} />;
  return <Ids />;
}

/** Login: who you are, and the IDs that prove it. */
function Ids() {
  const { scenario, order, approval } = useWallet();
  const person = usePersona();
  // A sign-in on a computer that is waiting for this phone. It is answered from here when its alert was missed.
  const asked = useFeature('computerSignIn') && approval?.state === 'open';
  const federal = useFeature('federalCards');
  const frame = useFrame();
  const insets = useSafeAreaInsets();
  const short = useShort();
  const playing = usePlaying(order.length);
  const count = order.length;
  const usable = frame.height - Math.max(insets.top, 10) - Math.max(insets.bottom, 14);
  const space = usable - (78 + (short ? 8 : 54)) - 91 - 79 - 8 - 28;
  const full = geometry('person', frame.width - 40).height;
  const height = Math.max(86, Math.min(full, space - count * 44));
  const step = Math.max(28, Math.min(66, Math.floor((space - height) / Math.max(count, 1))));
  if (!playing) return null;
  return (
    <Screen
      title="Your IDs"
      mark={verificationStart(scenario) ? sampleMark : undefined}
      tabs="IDs"
      right={<Avatar initials={person.initials} onPress={() => router.push('/account')} />}
      stack={<PeekStack key={playing} ids={order} step={step} />}
      card={<FullCard key={playing} arrive="drop" delay={140} stamp quietStamp height={height} tilt="free" onPress={() => router.push('/person')} design="person" />}
      actions={(
        <>
          {asked ? <Button label="Answer the sign-in request" onPress={() => router.push('/approve')} />
            : federal ? <Button label="Add a federal ID card" icon="plus" onPress={() => router.push('/federal-read')} /> : <Button label="Sign in to the IRS" onPress={() => openApp('irs', 'sign-in')} />}
          <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center' }]}>{asked ? 'Someone is signing in on a computer.' : federal ? 'A PIV card or a CAC, read by this phone' : `Just ${UNLOCK}. No password, no code.`}</Txt>
        </>
      )}
    />
  );
}

