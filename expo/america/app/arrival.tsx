import { useState } from 'react';
import { Image, View } from 'react-native';

import { useAnswers } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { PhotoMatch } from '../../src/components/photo-match';
import { Screen } from '../../src/components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { recordArrival, usePersona, useWallet } from '../../src/store';
import { type } from '../../src/theme';

function Destination({ code, city }: { code: string; city: string }) {
  return (
    <View style={{ backgroundColor: '#003C66', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, gap: 12 }}>
      <Image accessibilityLabel="U.S. Customs and Border Protection" accessibilityRole="image" source={require('../../assets/marks/cbp.png')} resizeMode="contain" style={{ width: 154, height: 48 }} />
      <View style={{ alignItems: 'flex-end', flex: 1 }}>
        <Txt style={[type(20, 23, 700, '#FFFFFF'), { letterSpacing: 1.3 }]}>{code}</Txt>
        <Txt style={type(14, 18, 500, '#E6F4FF')}>{city}</Txt>
      </View>
    </View>
  );
}

export default function Arrival() {
  const [match, setMatch] = useState(false);
  const short = useShort();
  const { log } = useWallet();
  const sent = log.some((item) => item.id === 'arrival');
  const person = usePersona();
  const ready = useAnswers(match ? 1 : 0, { onLast: () => feel('tick', 'light') }) === 1;
  const { code, city, goods } = person.arrival;
  if (sent) {
    return (
      <Screen title="At the airport" nav="back" lead="The officer makes the final decision." actions={<Button primary label="Done" onPress={closeFlow} />}>
        <Intro>Your declaration is complete. You still need to go through inspection with your physical passport.</Intro>
        <Sheet mt={short ? 12 : 18}>
          <Destination code={code} city={city} />
          <Row first title={person.name} sub="Declaration and photo" right={<Status>Sent</Status>} />
        </Sheet>
        <Heading>When you land</Heading>
        <Sheet>
          <Row first left={<IconTile name="doc" />} title="Have your passport ready" sub="Follow the Mobile Passport Control signs." />
          <Row left={<IconTile name="person" />} title="Meet the CBP officer" sub="Take a confirmation photo and finish your inspection." />
        </Sheet>
        <Note>Keep your passport with you until you finish the inspection.</Note>
      </Screen>
    );
  }
  if (match) {
    return (
      <Screen
        title={ready ? 'Review before sharing' : 'Matching photos'}
        nav="close"
        lead="Bring your physical passport."
        actions={<Button primary label={ready ? 'Send declaration' : 'Matching photos'} busy={!ready} onPress={recordArrival} sound="send" />}>
        <Intro>{ready ? 'Your photos match. Review what you’re sharing with CBP.' : 'Comparing your selfie to the photo in your passport.'}</Intro>
        <PhotoMatch source="Passport photo" matched={ready} />
        <Heading>{`One arrival · ${code}`}</Heading>
        <Sheet>
          <Row first minHeight={56} title="Passport details" sub="Name, birth date, nationality, number and expiry" />
          <Row minHeight={56} title="Photo and arrival" sub={`Selfie · ${city} in two hours`} />
          <Row minHeight={56} title="Declaration" sub={goods} />
        </Sheet>
        <Note>Check your purchases before you send.</Note>
      </Screen>
    );
  }
  return (
    <Screen
      title="Coming home"
      nav="back"
      lead="Bring your physical passport."
      actions={<Button primary label="Compare photos" onPress={() => setMatch(true)} />}>
      <Intro>Review your declaration and photo for Mobile Passport Control before you land.</Intro>
      <Sheet mt={short ? 10 : 18}>
        <Destination code={code} city={city} />
        <Row first title={person.name} sub="U.S. passport book · landing in two hours" />
      </Sheet>
      <Heading>Customs declaration</Heading>
      <Sheet>
        <Row first left={<IconTile name="doc" />} title="What I bought abroad" sub={goods} />
      </Sheet>
      <Note>Next, match your selfie to your passport photo. You’ll review the details before sharing.</Note>
    </Screen>
  );
}
