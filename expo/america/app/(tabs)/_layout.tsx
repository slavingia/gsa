import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { WalletTabBar } from '../../../src/components/tabbar';
import { useWallet } from '../../../src/store';
import { look } from '../../../src/look';

export default function TabsLayout() {
  const { proof, surface } = useWallet();
  return (
    <Tabs tabBar={(props) => proof && surface === 'wallet' ? <WalletTabBar {...props} /> : null} screenOptions={{ headerShown: false, tabBarPosition: Platform.OS === 'web' ? 'top' : 'bottom', sceneStyle: { backgroundColor: look().page } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Protected guard={!!proof}>
        <Tabs.Screen name="wallet" options={{ title: 'Wallet' }} />
        <Tabs.Screen name="benefits" options={{ title: 'Benefits' }} />
        <Tabs.Screen name="inbox" options={{ title: 'Inbox' }} />
      </Tabs.Protected>
    </Tabs>
  );
}
