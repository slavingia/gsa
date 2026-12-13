import { router } from 'expo-router';
import { View } from 'react-native';

import { Radio, Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { feel } from '../feel';
import { replayOpening, setHaptics, setPersona, setSound, startOver, useWallet } from '../store';

const PEOPLE = Object.keys(PERSONAS) as PersonaId[];

/** Who the prototype is showing, and how it sounds and feels. */
export default function Account() {
  const { personaId, sound, haptics } = useWallet();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen
      title="Account"
      nav="close"
      lead="Sample data only. Nothing is saved or sent."
      actions={
        <>
          <Button
            label="Replay the opening"
            icon="replay"
            onPress={() => {
              replayOpening();
              close();
            }}
          />
          <Button
            label="Start this wallet over"
            onPress={() => {
              startOver();
              close();
            }}
          />
        </>
      }>
      <Heading>Viewing as</Heading>
      <Sheet>
        <View accessibilityRole="radiogroup" accessibilityLabel="Sample person">
          {PEOPLE.map((id, i) => (
            <Row key={id} first={i === 0} minHeight={64} left={<IconTile name="person" />} title={PERSONAS[id].name} sub={PERSONAS[id].about} checked={personaId === id} right={<Radio on={personaId === id} />} onPress={() => setPersona(id)} sound="select" hap="select" />
          ))}
        </View>
      </Sheet>
      <Note>Switching people starts a fresh sample wallet.</Note>
      <Heading>Sound and touch</Heading>
      <Sheet>
        <Row
          first
          minHeight={58}
          left={<IconTile name="sound" />}
          title="Sound effects"
          sub="Play sounds as you tap"
          right={
            <Toggle
              label="Sound effects"
              value={sound}
              onChange={(v) => {
                setSound(v);
                // The switch's own sound ran while sound was still off, so say hello once it is on.
                if (v) feel('toggleOn', null);
              }}
            />
          }
        />
        <Row minHeight={58} left={<IconTile name="haptic" />} title="Haptics" sub="Small taps you can feel" right={<Toggle label="Haptics" value={haptics} onChange={setHaptics} />} />
      </Sheet>
      <Sheet mt={12}>
        <Row first minHeight={58} left={<IconTile name="wallet" />} title="Arrange cards" sub="Change their order in the pocket" right={chevron} onPress={() => router.push('/arrange')} />
      </Sheet>
    </Screen>
  );
}
