/** How tall the tab bar is. It floats over a screen and takes no room of its own. */
export const TAB_BAR = 62;
/** How far the bottom of the tab bar is from the bottom of the screen. */
export const barBottom = (inset: number) => Math.max(inset, 14);
/** How far the top of the tab bar is from the bottom of the screen: the space under the bar, and the bar. */
export const barTop = (inset: number) => barBottom(inset) + TAB_BAR;
/** The room a screen leaves at its bottom for the tab bar: the space under the bar, the bar, and a gap above it. */
export const tabRoom = (inset: number) => barTop(inset) + 16;
