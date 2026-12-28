// The way out of this wallet and into the one that came with the phone.
import { router } from 'expo-router';
import { View } from 'react-native';

import { PHONE_WALLETS, type Copyable } from '../data';
import { look } from '../look';
import { useCopies } from '../store';
import { C } from '../theme';
import { Glass } from './glass';
import { Tap } from './motion';
import { Icon } from './ui';

/**
 * The round button at the top right of a card's screen. It opens the screen that adds the card to Apple Wallet,
 * Google Wallet or Samsung Wallet. A green dot on it means the card already has a copy in one of them.
 */
export function ToPhone({ card }: { card: Copyable }) {
  const copies = useCopies(card);
  const copied = copies.length > 0;
  const label = copies.length === PHONE_WALLETS.length ? 'View your phone wallet copies'
    : copied ? 'In your phone’s wallet. Add to another' : 'Add to your phone’s wallet';
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push({ pathname: '/phone-wallet', params: { card } })} hitSlop={8} scale={0.9}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="towallet" size={22} sw={2} color={look().control} />
      </Glass>
      {copied ? <View style={{ position: 'absolute', right: 1, top: 1, width: 12, height: 12, borderRadius: 6, backgroundColor: C.green, borderWidth: 2, borderColor: '#FFFFFF' }} /> : null}
    </Tap>
  );
}
