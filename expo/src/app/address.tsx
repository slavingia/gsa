import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Radio } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet } from '../components/ui';
import { moveTo, usePersona, useWallet } from '../store';

/**
 * Naming a new current address. A real version would let you type one. This prototype offers sample addresses
 * instead, and a letter with a code is what would confirm the one you pick.
 */
export default function Address() {
  const person = usePersona();
  const { address } = useWallet();
  const options = [person.identity.currentAddress, ...person.identity.moves].filter((a) => a !== address.current);
  const [at, setAt] = useState(() => Math.max(0, options.indexOf(address.pending ?? '')));
  const send = () => {
    moveTo(options[at]);
    if (router.canGoBack()) router.back();
    else router.replace('/person');
  };
  return (
    <Screen title="New address" nav="close" lead="Your license keeps its printed address." actions={<Button primary label="Send the letter" onPress={send} sound="send" />}>
      <Intro>Choose where you live now. A letter goes there to confirm it.</Intro>
      <Heading>Sample addresses</Heading>
      <Sheet>
        <View accessibilityRole="radiogroup" accessibilityLabel="Sample address">
          {options.map((a, i) => (
            <Row key={a} first={i === 0} minHeight={60} left={<IconTile name="building" />} title={a} sub={a === address.pending ? 'A letter is already on its way here' : 'Sample address'} checked={at === i} right={<Radio on={at === i} />} onPress={() => setAt(i)} sound="select" hap="select" />
          ))}
        </View>
      </Sheet>
      <Note>A real version would let you type an address. This prototype has nothing to type.</Note>
    </Screen>
  );
}
