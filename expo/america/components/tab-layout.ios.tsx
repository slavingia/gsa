import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { markTab } from '../../src/components/tabbar';
import { useUnread } from '../../src/notify/inbox';
import { useWallet } from '../../src/store';
import { look, NAVY } from '../../src/look';
import { C } from '../../src/theme';

/**
 * On iOS the tabs are the system's own: a UITabBar, which on iOS 26 is Liquid Glass. The web and Android keep the
 * drawn capsule (`_layout.tsx`). Before someone is verified there is only Home, and the bar shows only on the wallet.
 */
export default function TabsLayout() {
  const { proof, surface } = useWallet();
  const unread = useUnread();
  const l = look();
  return (
    <NativeTabs
      hidden={!(proof && surface === 'wallet')}
      minimizeBehavior="never"
      tintColor={l.night ? '#F4F1EA' : NAVY}
      badgeBackgroundColor={l.night ? '#D7373F' : C.red}
      // A screen pushed over the tabs draws the bar again, with the tab the person came from lit.
      screenListeners={({ route }) => ({ focus: () => markTab(route.name) })}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets contentStyle={{ backgroundColor: l.page }}>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <Tabs.Protected guard={!!proof}>
        <NativeTabs.Trigger name="wallet" disableAutomaticContentInsets contentStyle={{ backgroundColor: l.page }}>
          <NativeTabs.Trigger.Icon sf={{ default: 'wallet.pass', selected: 'wallet.pass.fill' }} />
          <NativeTabs.Trigger.Label>Wallet</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="benefits" disableAutomaticContentInsets contentStyle={{ backgroundColor: l.page }}>
          <NativeTabs.Trigger.Icon sf={{ default: 'heart', selected: 'heart.fill' }} />
          <NativeTabs.Trigger.Label>Benefits</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="inbox" disableAutomaticContentInsets contentStyle={{ backgroundColor: l.page }} accessibilityLabel={unread ? `Inbox, ${unread} unread ${unread === 1 ? 'message' : 'messages'}` : 'Inbox'}>
          <NativeTabs.Trigger.Icon sf={{ default: 'tray', selected: 'tray.fill' }} />
          <NativeTabs.Trigger.Label>Inbox</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Badge hidden={!unread}>{unread > 99 ? '99+' : String(unread)}</NativeTabs.Trigger.Badge>
        </NativeTabs.Trigger>
      </Tabs.Protected>
    </NativeTabs>
  );
}
