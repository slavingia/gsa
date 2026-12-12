import { Tabs } from 'expo-router';

import { WalletTabBar } from '../../components/tabbar';
import { C } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <WalletTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.denim } }}>
      <Tabs.Screen name="index" options={{ title: 'Wallet' }} />
      <Tabs.Screen name="share" options={{ title: 'Share' }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
    </Tabs>
  );
}
