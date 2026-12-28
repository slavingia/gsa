import { useState } from 'react';
import { View } from 'react-native';

import { CardTile } from '../components/cards';
import { Button } from '../components/glass';
import { Tap } from '../components/motion';
import { Screen } from '../components/screen';
import { Icon, Intro, Row, Sheet } from '../components/ui';
import { CARDS, moved } from '../data';
import { closeFlow } from '../navigation';
import { setOrder, useWallet } from '../store';
import { C } from '../theme';

type ArrowProps = {
  direction: 'up' | 'down';
  title: string;
  blocked: boolean;
  onPress: () => void;
  explain: () => void;
};

function Arrow({ direction, title, blocked, onPress, explain }: ArrowProps) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`Move ${title} ${direction}`}
      disabled={blocked}
      tabIndex={blocked ? -1 : 0}
      onDisabledPress={explain}
      onPress={onPress}
      sound="tick"
      hap="select"
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: blocked ? '#F3F5F8' : '#E7EFF9', borderRadius: 17 }}>
        <Icon name={direction} color={blocked ? '#8995A7' : C.blue} size={20} sw={2.4} />
      </View>
    </Tap>
  );
}

export default function Arrange() {
  const { order: kept, children } = useWallet();
  // The Family card is not in the wallet's pile. Its place there is where the children's Trump Accounts are, and
  // they move as one. Someone whose children have none has nothing to move for it.
  const accounts = children.some((child) => child.trump);
  const order = kept.filter((id) => id !== 'family' || accounts);
  const [message, setMessage] = useState('Changes show up in your wallet right away.');
  return (
    <Screen title="Arrange cards" nav="back" lead={message} actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Intro>Use the arrows to move a card up or down.</Intro>
      <Sheet mt={14}>
        {order.map((id, i) => {
          const title = id === 'family' ? 'Trump Accounts' : CARDS[id].title;
          function move(to: number) {
            setOrder(moved(order, i, to));
            setMessage(`${title} is now ${to + 1} of ${order.length}.`);
          }
          return (
            <Row
              key={id}
              first={i === 0}
              title={title}
              left={<CardTile id={id === 'family' ? 'account' : id} />}
              minHeight={60}
              right={
                <View style={{ flexDirection: 'row', marginVertical: -4, marginRight: -6 }}>
                  <Arrow direction="up" title={title} blocked={i === 0} onPress={() => move(i - 1)} explain={() => setMessage(`${title} is already first.`)} />
                  <Arrow direction="down" title={title} blocked={i === order.length - 1} onPress={() => move(i + 1)} explain={() => setMessage(`${title} is already last.`)} />
                </View>
              }
            />
          );
        })}
      </Sheet>
    </Screen>
  );
}
