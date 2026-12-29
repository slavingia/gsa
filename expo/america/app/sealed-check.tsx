import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Told } from '../../src/components/told';
import { Note, Sheet } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { SOURCES } from '../../src/sealing';
import { heldSealed, useWallet } from '../../src/store';
import { check, parseAsk, type Answer, type Refusal } from '../../src/zk/sealed';

/**
 * The checker's side of the code, on this device: the same check a checker's own device runs, on the same bytes the
 * code carries, against the keys the seal was signed with. It replaces the code so Done returns to the card.
 */
export default function SealedCheck() {
  const short = useShort();
  const wallet = useWallet();
  const { answered } = wallet;
  const ask = answered ? parseAsk(answered.question) : null;
  const sealed = ask && typeof ask === 'object' ? heldSealed(wallet, ask.fact) : null;
  const source = ask && typeof ask === 'object' ? SOURCES[ask.fact] : null;
  const [result, setResult] = useState<Answer | Refusal | null>(null);
  useEffect(() => {
    if (!answered || !sealed) return;
    const timer = setTimeout(() => setResult(check(answered.answer, answered.question, sealed.trust)), 420);
    return () => clearTimeout(timer);
  }, [answered, sealed]);
  if (!answered || !sealed || !source) return <Redirect href="/" />;
  const passed = !!result && typeof result === 'object';
  return (
    <Screen
      title="What they see"
      nav="back"
      lead={passed ? `Checked without contacting ${source.short} or Login with America.` : 'Their device checks the proof itself.'}
      actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Sheet mt={short ? 10 : 16}>
        <Told result={result} />
      </Sheet>
      {passed ? <Note>{`Not sent: ${source.notSent}.`}</Note> : null}
    </Screen>
  );
}
