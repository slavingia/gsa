import { Image, View } from 'react-native';

import { sample } from '../proof/utah.json';
import { usePersona } from '../store';

const marks = {
  utah: require('../../assets/marks/utah.png'),
  get: require('../../assets/marks/get.png'),
  tsa: require('../../assets/marks/tsa.png'),
  irs: require('../../assets/marks/irs.png'),
  login: require('../../assets/marks/login.png'),
};

export function Mark({ name, size = 38 }: { name: keyof typeof marks; size?: number }) {
  const wide = name === 'irs';
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: wide ? '#003C71' : 'transparent', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <Image accessible={false} source={marks[name]} resizeMode="contain" style={{ width: wide ? size * 0.86 : size, height: size }} />
    </View>
  );
}

const portrait = { uri: `data:image/jpeg;base64,${sample.fields.portrait}` };

export function Portrait({ size, ghost, selfie }: { size: number; ghost?: boolean; selfie?: boolean }) {
  const person = usePersona();
  return (
    <View accessible={!ghost} aria-hidden={!!ghost} accessibilityRole="image" accessibilityLabel={selfie ? 'Illustrated sample selfie' : `${person.first}’s sample portrait`}
      style={{ height: size, width: size, overflow: 'hidden', borderRadius: size / 2, backgroundColor: '#63C3EB', opacity: ghost ? 0.17 : 1 }}>
      <Image accessible={false} source={person.id === 'jordan' ? portrait : require('../../assets/portraits/casey.png')} style={{ width: size, height: size * 208 / 180, transform: selfie ? [{ scale: 1.16 }, { rotate: '-4deg' }] : [] }} />
    </View>
  );
}
