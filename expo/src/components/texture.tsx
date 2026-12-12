import type { ReactNode } from 'react';
import { ImageBackground, type StyleProp, type ViewStyle } from 'react-native';

type Props = { source: number; style?: StyleProp<ViewStyle>; children?: ReactNode };

/** A tiled texture behind its children: the denim of the wallet, the steel under the tab bar. */
export function Texture({ source, style, children }: Props) {
  return (
    <ImageBackground source={source} resizeMode="repeat" style={style}>
      {children}
    </ImageBackground>
  );
}
