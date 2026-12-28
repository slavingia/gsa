import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { CardTile } from '../components/cards';
import { StepMark } from '../components/controls';
import { CredentialCard } from '../components/credential';
import { Button } from '../components/glass';
import { Flash, PopIn } from '../components/motion';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, Row, Sheet, Status } from '../components/ui';
import { CARDS, isCopyable, listNames, PHONE_WALLETS, type Copyable, type PhoneWallet } from '../data';
import { feel, timeline } from '../feel';
import { closeFlow } from '../navigation';
import { addCopy, useCopies, useFeature, usePersona, useWallet } from '../store';
import { C } from '../theme';

/**
 * A card here does not have to live only here. This screen copies one into the wallet that came with the phone:
 * Apple Wallet, Google Wallet or Samsung Wallet. The agency that issued the card issues the copy, so whoever
 * checks it sees the same source. Each copy is listed in Activity, and ending it there takes it back.
 *
 * Opened from a card it adds that card. Opened from Show in Login it lists the cards first.
 */
export default function PhoneWalletScreen() {
  const { card } = useLocalSearchParams<{ card?: string }>();
  const { order } = useWallet();
  const federal = useFeature('federalCards');
  const { license } = usePersona();
  if (!isCopyable(card) || (card !== 'person' && !order.includes(card))) return <Cards />;
  return card === 'person' ? <Person /> : <Add card={card} from={card === 'license' ? license.issuer : federal && (card === 'employee' || card === 'cac') ? 'Login.gov' : CARDS[card].from} face={<CredentialCard compact id={card} />} />;
}

/** "Also in Apple and Google Wallet". */
const where = (wallets: PhoneWallet[]) => (wallets.length ? `Also in ${listNames(wallets.map((w) => w.replace(' Wallet', '')))} Wallet` : 'Only in this wallet');

function CardRow({ id, first }: { id: Copyable; first?: boolean }) {
  const copies = useCopies(id);
  const tile = <CardTile id={id} />;
  return <Row first={first} minHeight={62} left={tile} title={id === 'person' ? 'Verified person' : CARDS[id].title} sub={where(copies)} right={chevron} onPress={() => router.push({ pathname: '/phone-wallet', params: { card: id } })} />;
}

function Cards() {
  const order = useWallet().order;
  const tucked = order.filter((c) => c === 'family' || isCopyable(c));
  return (
    <Screen title="Your phone’s wallet" nav="back" lead="Each agency issues its own copy.">
      <Intro>Choose a credential to copy to Apple Wallet, Google Wallet or Samsung Wallet.</Intro>
      <Heading>Your cards</Heading>
      <Sheet>
        <CardRow id="person" first />
        {tucked.map((c) => (c === 'family' ? <Row key={c} minHeight={62} left={<CardTile id={c} />} title="Family" sub="Stays here. It holds your children’s cards." /> : <CardRow key={c} id={c} />))}
      </Sheet>
    </Screen>
  );
}

function Person() {
  return <Add card="person" from="GSA" face={<CredentialCard compact id="person" />} />;
}

function Add({ card, from, face }: { card: Copyable; from: string; face: ReactNode }) {
  const copies = useCopies(card);
  // The wallet being asked, and the one whose copy has just arrived.
  const [asking, setAsking] = useState<PhoneWallet | null>(null);
  const [arrived, setArrived] = useState<PhoneWallet | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  const add = (wallet: PhoneWallet) => {
    if (asking) return;
    setAsking(wallet);
    cancel.current = timeline([
      [
        980,
        () => {
          addCopy(card, wallet);
          setAsking(null);
          setArrived(wallet);
          feel('success', 'success');
        },
      ],
    ]);
  };
  const From = from.charAt(0).toUpperCase() + from.slice(1);
  return (
    <Screen
      title="Add to phone wallet"
      nav="back"
      lead={copies.length ? 'Take a copy back any time in Activity.' : 'Manage copies in Activity.'}
      card={face}
      actions={<Button primary busy={!!asking} label={asking ? 'Adding the copy' : 'Done'} onPress={closeFlow} sound="back" />}>
      <Intro>{`${From} issues a separate copy.`}</Intro>
      <Sheet mt={12}>
        {PHONE_WALLETS.map((w, i) => {
          const added = copies.includes(w);
          const busy = asking === w;
          return (
            <View key={w}>
              <Flash on={arrived === w} color="rgba(26,127,71,0.16)" />
              <Row
                first={i === 0}
                minHeight={60}
                left={<IconTile name="wallet" />}
                title={w}
                label={`${w}. Not added. Add a copy.`}
                sub={added ? `${From} issued it today` : busy ? `Asking ${from}` : 'Not added'}
                right={
                  added ? (
                    arrived === w ? (
                      <PopIn>
                        <Status>Added</Status>
                      </PopIn>
                    ) : (
                      <Status>Added</Status>
                    )
                  ) : busy ? (
                    <StepMark state="busy" />
                  ) : asking ? null : (
                    <Status color={C.blue}>Add</Status>
                  )
                }
                onPress={added || asking ? undefined : () => add(w)}
                sound="send"
                hap="medium"
              />
            </View>
          );
        })}
      </Sheet>
    </Screen>
  );
}
