import { createContext, useContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The size of the phone-shaped area the app draws in. On a phone that is the screen; on a desktop browser it is a frame. */
export type Frame = { width: number; height: number; framed: boolean };

export const FrameContext = createContext<Frame>({ width: 390, height: 844, framed: false });

export const useFrame = () => useContext(FrameContext);

/**
 * True when the screen is too short for the roomy layout: a phone browser with its bars showing, most phones once
 * the notch and home bar are taken out, a laptop window. Inner screens then put their title in the top bar, shorten
 * the card and let the hint line scroll with the rest, so the fullest screens still fit without scrolling.
 */
export function useShort() {
  const { height } = useFrame();
  const insets = useSafeAreaInsets();
  return height - Math.max(insets.top, 10) - Math.max(insets.bottom, 14) < 800;
}
