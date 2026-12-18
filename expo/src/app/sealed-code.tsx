import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Code } from '../components/code';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { inWords } from '../components/told';
import { Intro, Seal, Sheet, Txt } from '../components/ui';
import { useFrame, useShort } from '../frame';
import { closeFlow } from '../navigation';
import { useWallet } from '../store';
import { C, type } from '../theme';
import { parseAsk } from '../zk/sealed';

/**
 * The answer, as a code a camera reads. It carries yes or no, Login.gov's signature on one seal and the proof. It is
 * good for the one question it answers, for as long as that question is: five minutes.
 */
export default function SealedCode() {
  const short = useShort();
  const frame = useFrame();
  const { answered, sealed } = useWallet();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const ask = answered ? parseAsk(answered.question) : null;
  if (!answered || !sealed || !ask || typeof ask !== 'object') return <Redirect href="/income" />;
  const left = Math.max(0, ask.iat + 300 - Math.floor(now / 1000));
  const size = Math.min(frame.width - 68, short ? 236 : 322);
  const under = sealed.amount < ask.limit;
  return (
    <Screen
      title="Show this code"
      nav="back"
      lead="Logged in Activity. The amount isn’t in the code."
      actions={
        <>
          <Button primary label="Done" onPress={closeFlow} sound="back" />
          <Button label="See what they see" onPress={() => router.replace('/sealed-check')} />
        </>
      }>
      {short ? null : <Intro>Hold it up to the checker’s camera.</Intro>}
      <Sheet mt={short ? 8 : 14} style={{ alignItems: 'center', paddingTop: 14, paddingBottom: short ? 10 : 14, paddingHorizontal: 14 }}>
        <Code text={answered.answer} size={size} label="QR code with your answer and its proof" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: short ? 8 : 12 }}>
          <Seal size={22} fill={under ? C.green : C.ink2} />
          <Txt style={type(17, 22, 600)}>{inWords({ under, limit: ask.limit })}</Txt>
        </View>
        <Txt style={[type(13, 18, 600, left ? C.blue : C.ink2), { marginTop: 3, fontVariant: ['tabular-nums'] }]}>
          {left ? `Good for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Their question has expired'}
        </Txt>
      </Sheet>
    </Screen>
  );
}
