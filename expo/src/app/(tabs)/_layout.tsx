import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { WalletTabBar } from '../../components/tabbar';
import { C } from '../../theme';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <WalletTabBar {...props} />} screenOptions={{ headerShown: false, tabBarPosition: Platform.OS === 'web' ? 'top' : 'bottom', sceneStyle: { backgroundColor: C.denim } }}>
      <Tabs.Screen name="index" options={{ title: 'Wallet' }} />
      <Tabs.Screen name="records" options={{ title: 'Records' }} />
      <Tabs.Screen name="share" options={{ title: 'Share' }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
    </Tabs>
  );
}
