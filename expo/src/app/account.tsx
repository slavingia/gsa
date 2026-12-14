import { router } from 'expo-router';
import { View } from 'react-native';

import { Radio, Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { openPreset, replayOpening, startReview, startUnverified, setHaptics, setPersona, setSound, startOver, useWallet } from '../store';

const PEOPLE = Object.keys(PERSONAS) as PersonaId[];

/** Who the prototype is showing, and how it sounds and feels. */
export default function Account() {
  const short = useShort();
  const { proof, personaId, sound, haptics, renewal } = useWallet();
  return (
    <Screen
      title="Account"
      nav="close"
      lead="Changes last until you close this wallet."
      actions={proof ? (
        <>
          <Button
            label="Replay the opening"
            icon="replay"
            onPress={() => {
              replayOpening();
              closeFlow();
            }}
          />
          <Button
            label="Start this wallet over"
            onPress={() => {
              startOver();
              closeFlow();
            }}
          />
        </>
      ) : <Button label="Open an already verified wallet" onPress={() => { openPreset(); closeFlow(); }} />}>
      <Heading>{short ? 'Viewing as · Switching resets the wallet' : 'Viewing as'}</Heading>
      <Sheet>
        <View accessibilityRole="radiogroup" accessibilityLabel="Person">
          {PEOPLE.map((id, i) => (
            <Row key={id} first={i === 0} minHeight={54} left={<IconTile name="person" />} title={PERSONAS[id].name} sub={PERSONAS[id].about} checked={personaId === id} right={<Radio on={personaId === id} />} onPress={() => setPersona(id)} sound="select" hap="select" />
          ))}
        </View>
      </Sheet>
      {short ? null : <Note>Switching people resets the wallet.</Note>}
      {short ? null : <Heading>Sound and touch</Heading>}
      <Sheet mt={short ? 8 : 0}>
        <Row
          first
          minHeight={54}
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
        <Row minHeight={54} left={<IconTile name="haptic" />} title="Haptics" sub="Small taps you can feel" right={<Toggle label="Haptics" value={haptics} onChange={setHaptics} />} />
      </Sheet>
      {proof ? <Sheet mt={10}>
        <Row first minHeight={50} left={<IconTile name="wallet" size={32} />} title="Arrange cards" right={chevron} onPress={() => router.push('/arrange')} />
        <Row minHeight={50} left={<IconTile name="id" size={32} />} title="Start unverified" right={chevron} onPress={() => { startUnverified(); closeFlow(); }} />
        {renewal && !short ? <Row minHeight={50} left={<IconTile name="health" size={32} />} title={renewal.records === 'differ' ? 'Start with matching wage records' : 'Start with a wage mismatch'} right={chevron} onPress={() => { startReview(renewal.records !== 'differ'); closeFlow(); }} /> : null}
      </Sheet> : null}
    </Screen>
  );
}
