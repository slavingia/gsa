// A gradient that stays the way it was drawn while it is out of sight.
//
// Expo's works its angle out from the size of its view. A view on a screen that another screen covers has no size,
// so every gradient there was worked out again for a view of nothing, and when the screen came back each one lay on
// its side for a frame before it was measured again. For Home's sky that is the whole screen. This one draws the same
// gradient from the same sums and keeps the last size it really had.
import type { LinearGradientProps } from 'expo-linear-gradient';
import { getLinearGradientBackgroundImage } from 'expo-linear-gradient/build/NativeLinearGradient.web';
import { useState } from 'react';
import { View, type ViewStyle } from 'react-native';

type Point = LinearGradientProps['start'];

/** A corner as Expo passes it on: a pair, or nothing for its own default. */
const pair = (point: Point): [number, number] | undefined => (!point ? undefined : Array.isArray(point) ? [point[0], point[1]] : [point.x, point.y]);

export function LinearGradient({ colors, locations, start, end, style, onLayout, dither: _, ...props }: LinearGradientProps) {
  const [size, setSize] = useState({ width: 1, height: 1 });
  const backgroundImage = getLinearGradientBackgroundImage([...colors], locations ? locations.slice(0, colors.length) : locations, pair(start), pair(end), size.width, size.height);
  return (
    <View
      {...props}
      style={[style, { backgroundImage } as ViewStyle]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        // Out of sight it measures nothing, which says nothing about how it should be drawn.
        if (width > 0 && height > 0) setSize((was) => (was.width === width && was.height === height ? was : { width, height }));
        onLayout?.(event);
      }}
    />
  );
}
