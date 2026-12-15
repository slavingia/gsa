import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const curves = Array.from({ length: 38 }, (_, i) => `M-5 ${7 * i - 8}C135 ${i * 1.5 + 49} 186 ${300 - i * 8} 358 ${6 * i - 1}`).join('');
const fine = Array.from({ length: 33 }, (_, i) => `M${175 + 6 * i} 240q-45 -111 ${140 - 4 * i} -265`).join('');
const fibers = Array.from({ length: 340 }, (_, i) => `M${(29 * i + i * i) % 349} ${(i * 74 + 67) % 221}l${2 + i % 4} ${i % 3 - 1}`).join('');

type SurfaceProps = {
  colors: [string, string, ...string[]];
  line?: string;
  paper?: boolean;
  children?: ReactNode;
};

export function Surface({ colors, line, paper, children }: SurfaceProps) {
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      <LinearGradient colors={colors} start={{ x: 0.09, y: 0 }} end={{ x: 0.93, y: 1 }} style={StyleSheet.absoluteFill} />
      {line || paper ? (
        <Svg width="100%" height="100%" viewBox="0 0 350 221" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          {line ? <Path d={curves} stroke={line} strokeWidth={0.7} opacity={0.18} fill="none" /> : null}
          {line ? <Path d={fine} stroke="#FFFFFF" strokeWidth={1} opacity={0.25} fill="none" /> : null}
          {paper ? <Path d={fibers} stroke="#3A688C" opacity={0.13} strokeWidth={0.65} /> : null}
        </Svg>
      ) : null}
      {children}
      {paper ? null : (
        <LinearGradient
          colors={['#FFFFFF27', '#FFFFFF00', '#FFFFFF16', '#FFFFFF00', '#162D450B']}
          locations={[0, 0.3, 0.5, 0.68, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.94, y: 0.43 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}
