import { Asset } from 'expo-asset';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

type Props = { source: number; style?: StyleProp<ViewStyle>; children?: ReactNode };

/**
 * A tiled texture behind its children. On the web it is a CSS background at the tile's own size, repeated both ways.
 * An image background set to repeat draws the tile once here and stops, which left most of a screen flat.
 */
export function Texture({ source, style, children }: Props) {
  const tile = Asset.fromModule(source);
  const paint = { backgroundImage: `url("${tile.uri}")`, backgroundRepeat: 'repeat', backgroundSize: `${tile.width}px ${tile.height}px` };
  return <View style={[style, paint as ViewStyle]}>{children}</View>;
}
