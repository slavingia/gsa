/** How tall the tab bar is. It floats over a screen and takes no room of its own. */
export const TAB_BAR = 62;
/** The room a screen leaves at its bottom for the tab bar: the space under the bar, the bar, and a gap above it. */
export const tabRoom = (inset: number) => Math.max(inset, 14) + TAB_BAR + 16;
