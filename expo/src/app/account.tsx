import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { Radio, Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet, Status } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { useNotices } from '../notify/inbox';
import { scenario as scenarioOf } from '../scenarios';
import { feel } from '../feel';
import { useShort } from '../frame';
import { C } from '../theme';
import { closeFlow } from '../navigation';
import { openPreset, replayOpening, startReview, startUnverified, setHaptics, setPersona, setSound, startOver, useWallet } from '../store';

const PEOPLE = Object.keys(PERSONAS) as PersonaId[];

/** Who the prototype is showing, and how it sounds and feels. */
export default function Account() {
  const short = useShort();
  const { proof, personaId, sound, haptics, renewal, scenario } = useWallet();
  const unread = useNotices().filter((n) => !n.read).length;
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
      <Sheet mt={8}>
        <Row first minHeight={54} left={<IconTile name="replay" size={32} />} title="Choose a person" sub={scenario ? `Now: ${scenarioOf(scenario).title}` : 'Start anyone from the beginning'} right={chevron} onPress={() => router.push('/personas')} />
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
        <Row first minHeight={50} left={<IconTile name="mail" size={32} />} title="Notifications" label={`Notifications${unread ? `, ${unread} new` : ''}`} right={unread ? <Status color={C.blue}>{`${unread} new`}</Status> : chevron} onPress={() => router.push('/notifications')} />
        <Row minHeight={50} left={<IconTile name="doc" size={32} />} title="Forms" right={chevron} onPress={() => router.push('/forms')} />
        <Row minHeight={50} left={<IconTile name="wallet" size={32} />} title="Arrange cards" right={chevron} onPress={() => router.push('/arrange')} />
        <Row minHeight={50} left={<IconTile name="id" size={32} />} title="Start unverified" right={chevron} onPress={() => { startUnverified(); closeFlow(); }} />
        {renewal && !short ? <Row minHeight={50} left={<IconTile name="health" size={32} />} title={renewal.records === 'differ' ? 'Start with matching wage records' : 'Start with a wage mismatch'} right={chevron} onPress={() => { startReview(renewal.records !== 'differ'); closeFlow(); }} /> : null}
      </Sheet> : null}
      <Heading>Sign-in API</Heading>
      <Sheet>
        <Row first minHeight={58} left={<IconTile name="lock" />} title="Sign in against the API" sub="Typed sign-in and account screens" right={chevron} onPress={() => router.push('/idp')} />
      </Sheet>
      <Heading>Readers</Heading>
      <Sheet>
        <Row first minHeight={58} left={<IconTile name="doc" />} title="Read a passport chip" sub="Passports and identity cards, and whether the chip is a copy" right={chevron} onPress={() => router.push('/chip')} />
        <Row minHeight={58} left={<IconTile name="id" />} title="Ask for a mobile ID" sub="How a website checks a license" right={chevron} onPress={() => router.push('/mobile-id')} />
        <Row minHeight={58} left={<IconTile name="qr" />} title="Read an ID nearby" sub="The reader a checkpoint points at a phone" right={chevron} onPress={() => router.push('/nearby')} />
        {Platform.OS === 'ios' ? <Row minHeight={58} left={<IconTile name="id" />} title="Check an age in person" sub="The iPhone’s own reader, which shows only yes or no" right={chevron} onPress={() => router.push('/id-verifier')} /> : null}
        <Row minHeight={58} left={<IconTile name="building" />} title="Read a federal ID card" sub="A PIV or CAC, checked without its PIN" right={chevron} onPress={() => router.push('/piv')} />
        <Row minHeight={58} left={<IconTile name="id" />} title="Read a license barcode" sub="A fallback that reads but cannot verify" right={chevron} onPress={() => router.push('/license-scan')} />
      </Sheet>
    </Screen>
  );
}
