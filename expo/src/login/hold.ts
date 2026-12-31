// A hold on one of the welcome's own buttons opens the sample chooser in the browser harness, as a hold on the
// prototype's opening screen does (`src/components/splash.tsx`). A tap does what it does in the store build. In a phone
// build `switchable` is false (`device.ts`), so `hold` gives nothing and the button is only its tap.
export const HOLD_MS = 500;
export const CHOOSE = 'Choose a sample person';

export type Held = {
  onLongPress: () => void;
  delayLongPress: number;
  accessibilityActions: { name: 'longpress'; label: string }[];
  onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => void;
};

export function hold(able: boolean, open: () => void): Held | undefined {
  if (!able) return undefined;
  return {
    onLongPress: open,
    delayLongPress: HOLD_MS,
    accessibilityActions: [{ name: 'longpress', label: CHOOSE }],
    onAccessibilityAction: (event) => {
      if (event.nativeEvent.actionName === 'longpress') open();
    },
  };
}
