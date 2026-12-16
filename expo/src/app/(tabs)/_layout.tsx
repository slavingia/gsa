import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { WalletTabBar } from '../../components/tabbar';
import { useWallet } from '../../store';
import { C } from '../../theme';

export default function TabsLayout() {
  const { proof, surface } = useWallet();
  return (
    <Tabs tabBar={(props) => proof && surface === 'wallet' ? <WalletTabBar {...props} /> : null} screenOptions={{ headerShown: false, tabBarPosition: Platform.OS === 'web' ? 'top' : 'bottom', sceneStyle: { backgroundColor: C.denim } }}>
      <Tabs.Screen name="index" options={{ title: 'Wallet' }} />
      <Tabs.Protected guard={!!proof}>
        <Tabs.Screen name="records" options={{ title: 'Records' }} />
        <Tabs.Screen name="share" options={{ title: 'Share' }} />
        <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
        <Tabs.Screen name="chat" options={{ title: 'Chat' }} />
      </Tabs.Protected>
    </Tabs>
  );
}
