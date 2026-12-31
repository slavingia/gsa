import { View } from 'react-native';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { type } from '../theme';
import type { Wallet } from './device';
import type { Held } from './hold';
import { Button } from './ui';

type Props = { wallet: Wallet; disabled?: boolean; onPress: () => void; held?: Held };

export function WalletButton({ wallet, disabled, onPress, held }: Props) {
  if (wallet.id !== 'apple') return <Button label={wallet.label} disabled={disabled} onPress={onPress} held={held} />;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={wallet.label} accessibilityHint="A stand-in for Apple’s button, which a browser cannot draw" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} {...held} style={{ opacity: disabled ? 0.55 : 1 }}>
      <View style={{ minHeight: 60, paddingHorizontal: 20, borderRadius: 18, backgroundColor: '#000000', borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', alignItems: 'center', justifyContent: 'center' }}>
        <Txt style={[type(20, 26, 600, '#FFFFFF'), { textAlign: 'center' }]}>{wallet.label}</Txt>
      </View>
    </Tap>
  );
}
