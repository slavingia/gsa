// On iOS the tabs are the system's own bar (`app/(tabs)/_layout.ios.tsx`), which the system draws. On iOS 26 it is a
// capsule of Liquid Glass 62 points tall, 21 points over the bottom of a phone with a home indicator, so its top is
// 49 points over the safe area, as a UITabBar's always was. A screen pushed over the tabs draws its own bar in the
// same place. Inside a tab the safe area already counts the system's bar and on a pushed screen it does not, so both
// measure from the window's own inset, which is the same on every screen.
import { initialWindowMetrics } from 'react-native-safe-area-context';

/** How tall the tab bar is. It floats over a screen and takes no room of its own. */
export const TAB_BAR = 62;
const windowInset = (inset: number) => initialWindowMetrics?.insets.bottom ?? inset;
/** How far the bottom of the tab bar is from the bottom of the screen. */
export const barBottom = (inset: number) => Math.max(windowInset(inset) + 49 - TAB_BAR, 14);
/** How far the top of the tab bar is from the bottom of the screen: the space under the bar, and the bar. */
export const barTop = (inset: number) => barBottom(inset) + TAB_BAR;
/** The room a screen leaves at its bottom for the tab bar: the space under the bar, the bar, and a gap above it. */
export const tabRoom = (inset: number) => barTop(inset) + 16;
