import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { FullCard } from '../../src/components/cards';
import { Button } from '../../src/components/glass';
import { Flash } from '../../src/components/motion';
import { ToPhone } from '../../src/components/phone';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, Row, Sheet, Status } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { confirmMove, usePersona, useRecordRequests, useWallet } from '../../src/store';
import { C } from '../../src/theme';

/**
 * What stands behind the Verified person card. An ID goes out of date when someone moves or changes their name.
 * Here the name and address printed on the ID sit beside the ones that are true today, each with its source,
 * so a check can ask for the one it needs and nobody has to type an old address to pass.
 *
 * A new address is not current until a letter sent there confirms it. The letter would carry a code. The
 * prototype does not ask for one: a button stands in for it.
 */
export default function Person() {
  const person = usePersona();
  const { address: { current: home, pending }, proof } = useWallet();
  const { oldName, idAddress, idSource = 'On your driver’s license', nameSource = 'Social Security' } = person.identity;
  const byState = person.id === 'jordan' && (proof === 'utah' || proof === 'preset');
  const byLicense = person.walletId === 'license' && (proof === 'license' || proof === 'preset');
  const byTreasury = proof === 'treasury';
  const short = useShort();
  const offer = useRecordRequests().find((entry) => entry.from === 'verified');
  const full = !!oldName && !!(pending || offer);
  // An address row that changed while another screen was on top glows when this one comes back.
  const seen = useRef(`${home}|${pending}`);
  const [fresh, setFresh] = useState<'current' | 'pending' | null>(null);
  const [was] = useState(home);
  // On a short screen the address rows start below the fold, so a change there is scrolled into view.
  const [reveal, setReveal] = useState(0);
  useFocusEffect(
    useCallback(() => {
      const now = `${home}|${pending}`;
      if (now === seen.current) return;
      seen.current = now;
      setFresh(pending ? 'pending' : 'current');
      setReveal((n) => n + 1);
    }, [home, pending]),
  );
  return (
    <Screen
      title="Verified person"
      nav="back"
      right={<ToPhone card="person" />}
      reveal={reveal}
      lead={pending ? 'Confirm your new address when the letter arrives.' : 'Your ID and current address can differ.'}
      actions={pending ? <Button primary label="Confirm with the letter" onPress={confirmMove} sound="success" hap="success" /> : <Button label="Change your current address" onPress={() => router.push('/address')} />}
      card={<FullCard design="person" compact={full && short} height={full ? (short ? 104 : 156) : undefined} />}>
      <Heading mt={16}>Name</Heading>
      <Sheet>
        <Row first minHeight={58} title={person.name} sub={proof === 'agency' ? 'Confirmed in agency review' : `Matches ${nameSource}`} right={<Status>Current</Status>} />
        {oldName ? <Row minHeight={58} title={oldName.name} sub={oldName.where} right={<Status color={C.ink2}>On ID</Status>} /> : null}
      </Sheet>
      <Heading mt={14}>Address</Heading>
      <Sheet>
        <View>
          <Flash key={home} on={fresh === 'current' && home !== was} color="rgba(26,127,71,0.16)" />
          <Row first minHeight={58} title={home} sub="You added it · confirmed by mail" right={<Status>Current</Status>} />
        </View>
        {pending ? (
          <View>
            <Flash key={pending} on={fresh === 'pending'} />
            <Row minHeight={58} title={pending} sub="Letter sent today · awaiting code" right={<Status color={C.blue}>Pending</Status>} />
          </View>
        ) : null}
        {offer ? (
          <Row minHeight={58} title="USPS request" sub="Review a mail forwarding order." right={chevron}
            onPress={() => router.push({ pathname: '/record-request', params: { id: offer.id } })} />
        ) : null}
        <Row minHeight={58} title={idAddress} sub={idSource} right={<Status color={C.ink2}>{person.itin ? 'On file' : 'On ID'}</Status>} />
      </Sheet>
      {byState || byLicense || byTreasury ? (
        <>
          <Heading mt={14}>How you verified</Heading>
          <Sheet>
            {byTreasury
              ? <Row first minHeight={58} title="Trump Accounts ID check" sub="Signed by Treasury · no second ID check" right={<Status>Verified</Status>} />
              : byLicense ? <Row first minHeight={58} title={`${person.license.state} mobile license`} sub="The DMV’s signature checked · no selfie" right={<Status>Verified</Status>} />
              : <Row first minHeight={58} title="Utah digital identity" sub="Utah’s signature checked · no selfie" right={<Status>Verified</Status>} />}
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}
