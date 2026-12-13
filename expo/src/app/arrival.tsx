import { useState } from 'react';
import { Image, View } from 'react-native';

import { useAnswers } from '../components/checks';
import { Button } from '../components/glass';
import { PhotoMatch } from '../components/photo-match';
import { Screen } from '../components/screen';
import { Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../components/ui';
import { feel } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { recordArrival, usePersona, useWallet } from '../store';
import { type } from '../theme';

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
        <Intro>The sample declaration is complete. You still need to go through inspection with your physical passport.</Intro>
        <Sheet mt={short ? 12 : 18}>
          <Destination code={code} city={city} />
          <Row first title={person.name} sub="Declaration and photo" right={<Status>Simulated</Status>} />
        </Sheet>
        <Heading>When you land</Heading>
        <Sheet>
          <Row first left={<IconTile name="doc" />} title="Have your passport ready" sub="Follow the Mobile Passport Control signs." />
          <Row left={<IconTile name="person" />} title="Meet the CBP officer" sub="Take a confirmation photo and finish your inspection." />
        </Sheet>
        <Note>Nothing was sent to CBP. You can’t use this screen to enter the United States.</Note>
      </Screen>
    );
  }
  if (match) {
    return (
      <Screen
        title={ready ? 'Review before sharing' : 'Matching photos'}
        nav="close"
        lead="Bring your physical passport."
        actions={<Button primary label={ready ? 'Send sample declaration' : 'Matching photos'} busy={!ready} onPress={recordArrival} sound="send" />}>
        <Intro>{ready ? 'The two sample photos match. Check what would go to CBP for this arrival.' : 'The wallet would compare a fresh photo to the one in your passport.'}</Intro>
        <PhotoMatch source="Passport photo" matched={ready} />
        <Heading>{`One arrival · ${code}`}</Heading>
        <Sheet>
          <Row first minHeight={56} title="Passport details" sub="Name, birth date, nationality, number and expiry" />
          <Row minHeight={56} title="Photo and arrival" sub={`Sample selfie · ${city} in two hours`} />
          <Row minHeight={56} title="Declaration" sub={goods} />
        </Sheet>
        <Note>The match and submission are simulated.</Note>
      </Screen>
    );
  }
  return (
    <Screen
      title="Coming home"
      nav="back"
      lead="Bring your physical passport."
      actions={<Button primary label="Use sample photo" onPress={() => setMatch(true)} />}>
      <Intro>CBP’s Mobile Passport Control lets eligible travelers send a photo and declaration before arrival. This wallet version would need CBP approval.</Intro>
      <Sheet mt={short ? 10 : 18}>
        <Destination code={code} city={city} />
        <Row first title={person.name} sub="U.S. passport book · landing in two hours" />
      </Sheet>
      <Heading>Sample customs declaration</Heading>
      <Sheet>
        <Row first left={<IconTile name="doc" />} title="What I bought abroad" sub={goods} />
      </Sheet>
      <Note>Next, compare a sample selfie to the passport photo. The camera stays off. You’ll review the details before sharing.</Note>
    </Screen>
  );
}
