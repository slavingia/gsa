import { router } from 'expo-router';
import { Platform } from 'react-native';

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
      lead="A design concept. Nothing you do here is saved or sent."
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
        {PEOPLE.map((id, i) => (
          <Row key={id} first={i === 0} minHeight={64} left={<IconTile name="person" />} title={PERSONAS[id].name} sub={PERSONAS[id].about} right={<Radio on={personaId === id} />} onPress={() => setPersona(id)} sound="select" hap="select" />
        ))}
      </Sheet>
      <Note>These are sample people. Switching starts that person’s wallet fresh, and so does starting over.</Note>
      <Heading>Readers</Heading>
      <Sheet>
        <Row first minHeight={64} left={<IconTile name="doc" />} title="Read a passport chip" sub="The reader behind the passport step" right={chevron} onPress={() => router.push('/chip')} />
        <Row minHeight={64} left={<IconTile name="id" />} title="Ask for a mobile ID" sub="How a website checks a license" right={chevron} onPress={() => router.push('/mobile-id')} />
        <Row minHeight={64} left={<IconTile name="qr" />} title="Read an ID nearby" sub="The reader a checkpoint points at a phone" right={chevron} onPress={() => router.push('/nearby')} />
        {Platform.OS === 'ios' ? <Row minHeight={64} left={<IconTile name="id" />} title="Check an age in person" sub="The iPhone’s own reader, which shows only yes or no" right={chevron} onPress={() => router.push('/id-verifier')} /> : null}
        <Row minHeight={64} left={<IconTile name="building" />} title="Read a federal ID card" sub="A PIV or CAC, checked without its PIN" right={chevron} onPress={() => router.push('/piv')} />
        <Row minHeight={64} left={<IconTile name="id" />} title="Read a license barcode" sub="A fallback that reads but cannot verify" right={chevron} onPress={() => router.push('/license-scan')} />
      </Sheet>
      <Heading>Sound and touch</Heading>
      <Sheet>
        <Row
          first
          minHeight={58}
          left={<IconTile name="sound" />}
          title="Sound effects"
          sub="Quiet when your phone is on silent"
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
    </Screen>
  );
}
