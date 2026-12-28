import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Code } from '../../src/components/code';
import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Intro, Seal, Sheet, Txt } from '../../src/components/ui';
import { useFrame, useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { heldSealed, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { inWords, parseAsk, programFor } from '../../src/zk/sealed';

/**
 * The answer, as a code a camera reads. It carries yes or no, Login with America's signature on one seal and the proof. It is
 * good for the one question it answers, for as long as that question is: five minutes.
 */
export default function SealedCode() {
  const short = useShort();
  const frame = useFrame();
  const wallet = useWallet();
  const { answered } = wallet;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const ask = answered ? parseAsk(answered.question) : null;
  const sealed = ask && typeof ask === 'object' ? heldSealed(wallet, ask.fact) : null;
  const program = ask && typeof ask === 'object' ? programFor(ask) : undefined;
  if (!answered || !sealed || !program || !ask || typeof ask !== 'object') return <Redirect href="/" />;
  const left = Math.max(0, ask.iat + 300 - Math.floor(now / 1000));
  const size = Math.min(frame.width - 68, short ? 236 : 322);
  const said = inWords(program, sealed.amount < ask.limit);
  return (
    <Screen
      title="Show this code"
      nav="back"
      lead={ask.fact === 'agi' ? 'Logged in Activity. The amount isn’t in the code.' : 'Logged in Activity. Only the answer is in the code.'}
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
          <Seal size={22} fill={said.startsWith('Yes') ? C.green : C.ink2} />
          <Txt style={type(17, 22, 600)}>{said}</Txt>
        </View>
        <Txt style={[type(13, 18, 600, left ? C.blue : C.ink2), { marginTop: 3, fontVariant: ['tabular-nums'] }]}>
          {left ? `Good for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Their question has expired'}
        </Txt>
      </Sheet>
    </Screen>
  );
}
