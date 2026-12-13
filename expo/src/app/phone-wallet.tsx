import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { FullCard } from '../components/cards';
import { StepMark } from '../components/controls';
import { Button } from '../components/glass';
import { Flash, PopIn } from '../components/motion';
import { Screen } from '../components/screen';
import { chevron, Heading, IconTile, Intro, MiniCard, Note, Row, Sheet, Status } from '../components/ui';
import { cardholder, CARDS, isCopyable, listNames, PHONE_WALLETS, type Copyable, type PhoneWallet } from '../data';
import { feel, timeline } from '../feel';
import { addCopy, useCard, useCopies, usePersona, useWallet } from '../store';
import { C } from '../theme';

/**
 * A card here does not have to live only here. This screen copies one into the wallet that came with the phone:
 * Apple Wallet, Google Wallet or Samsung Wallet. The agency that issued the card issues the copy, so whoever
 * checks it sees the same source. Each copy is listed in Activity, and ending it there takes it back.
 *
 * Opened from a card it adds that card. Opened from the Share tab it lists the cards first.
 */
export default function PhoneWalletScreen() {
  const { card } = useLocalSearchParams<{ card?: string }>();
  const { order } = useWallet();
  if (!isCopyable(card) || (card !== 'person' && !order.includes(card))) return <Cards />;
  return card === 'person' ? <Person /> : <Tucked id={card} />;
}

/** "Also in Apple and Google Wallet". */
const where = (wallets: PhoneWallet[]) => (wallets.length ? `Also in ${listNames(wallets.map((w) => w.replace(' Wallet', '')))} Wallet` : 'Only in this wallet');

function CardRow({ id, first }: { id: Copyable; first?: boolean }) {
  const copies = useCopies(id);
  const tile = id === 'person' ? <MiniCard icon="check" bg={C.cardWhite} fg={C.blue} /> : <MiniCard icon="id" bg={CARDS[id].bg} fg={CARDS[id].face.ink ? C.ink : '#FFFFFF'} />;
  return <Row first={first} minHeight={62} left={tile} title={id === 'person' ? 'Verified person' : CARDS[id].title} sub={where(copies)} right={chevron} onPress={() => router.push({ pathname: '/phone-wallet', params: { card: id } })} />;
}

function Cards() {
  const { order } = useWallet();
  const tucked = order.filter((c) => c !== 'refund');
  return (
    <Screen title="Your phone’s wallet" nav="back" lead="Each copy is issued by the agency itself.">
      <Intro>Choose a credential to copy to Apple Wallet, Google Wallet or Samsung Wallet.</Intro>
      <Heading>Your cards</Heading>
      <Sheet>
        <CardRow id="person" first />
        {tucked.map((c) => (c === 'family' ? <Row key={c} minHeight={62} left={<MiniCard icon="heart" bg={CARDS.family.bg} />} title="Family" sub="Stays here. It holds your children’s cards." /> : <CardRow key={c} id={c} />))}
      </Sheet>
    </Screen>
  );
}

function Tucked({ id }: { id: Exclude<Copyable, 'person'> }) {
  const person = usePersona();
  const card = useCard(id);
  return <Add card={id} from={card.from} face={<FullCard compact arrive="rise" bg={card.bg} ink={card.face.ink} title={card.title} label={card.face.label} value={cardholder(id, person)} labelColor={card.face.labelColor} fields={card.face.fields} />} />;
}

function Person() {
  const person = usePersona();
  return <Add card="person" from="GSA" face={<FullCard compact arrive="rise" bg={C.cardWhite} ink stripe title="Verified person" label="Name" value={person.name} labelColor={C.ink2} fields={[]} />} />;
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
      lead={copies.length ? 'Take a copy back any time in Activity.' : 'Each copy is issued by the agency itself.'}
      card={face}
      actions={<Button primary busy={!!asking} label={asking ? 'Adding the copy' : 'Done'} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} sound="back" />}>
      <Intro>{`Keep this card in your phone’s own wallet too. It says the same thing there, because ${from} issues the copy.`}</Intro>
      <Heading>Wallets</Heading>
      <Sheet>
        {PHONE_WALLETS.map((w, i) => {
          const added = copies.includes(w);
          const busy = asking === w;
          return (
            <View key={w}>
              <Flash on={arrived === w} color="rgba(26,127,71,0.16)" />
              <Row
                first={i === 0}
                minHeight={64}
                left={<IconTile name="wallet" />}
                title={w}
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
      <Note>A phone would list only the wallets it has. Apple, Google and Samsung decide which cards theirs accept.</Note>
    </Screen>
  );
}
