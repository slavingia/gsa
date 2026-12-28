import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { Radio, Toggle } from '../components/controls';
import { Button } from '../components/glass';
import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Note, Row, Sheet } from '../components/ui';
import { PERSONAS, type PersonaId } from '../data';
import { scenario as scenarioOf } from '../scenarios';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { replayOpening, startReview, startUnverified, setHaptics, setPersona, setSound, startOver, useWallet } from '../store';

const PEOPLE = Object.keys(PERSONAS) as PersonaId[];

/**
 * A person's profile: who they are here, what this app has done for them, and how it sounds and feels. Under that
 * are the prototype's own controls, for whoever is being shown and where they start. Someone who is not signed in
 * has no profile, and the same screen is only those controls.
 */
export default function Account() {
  const short = useShort();
  const { proof, personaId, sound, haptics, renewal, scenario, log } = useWallet();
  const person = PERSONAS[personaId];
  const sharing = log.filter((entry) => entry.status === 'Active').length;
  return (
    <Screen
      title={proof ? 'Profile' : 'Settings'}
      nav={proof ? 'back' : 'close'}
      scrollLabel={proof ? 'Profile' : 'Settings'}
      lead={proof ? undefined : 'Changes last until you close this page.'}
      actions={proof ? undefined : <Button label="Skip to already verified" onPress={() => { startOver(); closeFlow(); }} />}>
      {proof ? (
        <>
          <Sheet mt={4}>
            <Row first minHeight={66} left={<Mark name="america" />} title={person.name} sub="Verified. See your Verified person card." right={chevron} onPress={() => router.push('/person')} />
          </Sheet>
          <Sheet mt={12}>
            <Row first minHeight={62} left={<IconTile name="activity" />} title="Activity" sub={sharing ? `${sharing} shared now. Everything this app has done.` : 'Everything this app has shared and signed.'} right={chevron} onPress={() => router.push('/activity')} />
            <Row minHeight={62} left={<IconTile name="bell" />} title="Notifications" sub="Who may reach you, and how." right={chevron} onPress={() => router.push('/notification-settings')} />
            <Row minHeight={62} left={<IconTile name="wallet" />} title="Arrange cards" sub="The order of the cards in your wallet." right={chevron} onPress={() => router.push('/arrange')} />
          </Sheet>
        </>
      ) : null}
      <Heading>Sound and touch</Heading>
      <Sheet>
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
      {/* From here down the screen is the prototype's own: who is being shown, and where they start. */}
      <Heading>{short ? 'Viewing as · Switching starts over' : 'Viewing as'}</Heading>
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
      {short ? null : <Note>Switching people starts every app over. Changes last until you close this page.</Note>}
      {proof ? (
        <Sheet mt={12}>
          <Row first minHeight={50} left={<IconTile name="replay" size={32} />} title="Replay the opening" right={chevron} onPress={() => { replayOpening(); router.dismissTo('/'); }} />
          <Row minHeight={50} left={<IconTile name="id" size={32} />} title="Start unverified" right={chevron} onPress={() => { startUnverified(); router.dismissTo('/'); }} />
          {renewal ? <Row minHeight={50} left={<IconTile name="health" size={32} />} title={renewal.records === 'differ' ? 'Start with matching wage records' : 'Start with a wage mismatch'} right={chevron} onPress={() => { startReview(renewal.records !== 'differ'); router.dismissTo('/'); }} /> : null}
          <Row minHeight={50} left={<IconTile name="home" size={32} />} title="Start over" right={chevron} onPress={() => { startOver(); router.dismissTo('/'); }} />
        </Sheet>
      ) : null}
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
