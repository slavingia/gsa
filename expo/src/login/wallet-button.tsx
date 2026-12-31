import { requireNativeView } from 'expo';
import { Platform, type ViewProps } from 'react-native';

import type { Wallet } from './device';
import type { Held } from './hold';
import { Button } from './ui';

type AppleProps = ViewProps & { label: 'verify' | 'verifyIdentity' | 'verifyAge' | 'continue'; outline: boolean; cornerRadius: number; onPress: () => void };

const AppleButton = Platform.OS === 'ios' ? requireNativeView<AppleProps>('LoginDevice') : null;

type Props = { wallet: Wallet; disabled?: boolean; onPress: () => void; held?: Held };

export function WalletButton({ wallet, disabled, onPress, held }: Props) {
  if (wallet.id === 'apple' && AppleButton) {
    return <AppleButton label="verify" outline cornerRadius={18} onPress={onPress} pointerEvents={disabled ? 'none' : 'auto'} style={{ height: 60, opacity: disabled ? 0.55 : 1 }} />;
  }
  return <Button label={wallet.label} disabled={disabled} onPress={onPress} held={held} />;
}
