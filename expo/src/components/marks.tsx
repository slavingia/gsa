import { Image, View } from 'react-native';

import { sample } from '../proof/utah.json';
import { usePersona } from '../store';

const marks = {
  accounts: require('../../assets/marks/accounts.png'),
  army: require('../../assets/marks/army.png'),
  fiscal: require('../../assets/marks/fiscal.png'),
  flag: require('../../assets/marks/flag.png'),
  gsa: require('../../assets/marks/gsa.png'),
  nc: require('../../assets/marks/nc.png'),
  parks: require('../../assets/marks/parks.png'),
  ssa: require('../../assets/marks/ssa.png'),
  state: require('../../assets/marks/state.png'),
  treasury: require('../../assets/marks/treasury.png'),
  va: require('../../assets/marks/va.png'),
  utah: require('../../assets/marks/utah.png'),
  get: require('../../assets/marks/get.png'),
  tsa: require('../../assets/marks/tsa.png'),
  irs: require('../../assets/marks/irs.png'),
  login: require('../../assets/marks/login.png'),
};

export type Emblem = keyof typeof marks;

export function PrintedMark({ name, width, height = width }: { name: Emblem; width: number; height?: number }) {
  return <Image aria-hidden accessible={false} source={marks[name]} resizeMode="contain" style={{ width, height }} />;
}

export function Mark({ name, size = 38 }: { name: Emblem; size?: number }) {
  const wide = name === 'irs';
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: wide ? '#003C71' : 'transparent', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <PrintedMark name={name} width={wide ? size * 0.86 : size} height={size} />
    </View>
  );
}

const portrait = { uri: `data:image/jpeg;base64,${sample.fields.portrait}` };

export function Portrait({ size, ghost, selfie, square }: { size: number; ghost?: boolean; selfie?: boolean; square?: boolean }) {
  const person = usePersona();
  return (
    <View accessible={!ghost} aria-hidden={!!ghost} accessibilityRole="image" accessibilityLabel={selfie ? 'Illustrated sample selfie' : `${person.first}’s sample portrait`}
      style={{ height: square ? size * 208 / 180 : size, width: size, overflow: 'hidden', borderRadius: square ? 2 : size / 2, backgroundColor: '#63C3EB', opacity: ghost ? 0.17 : 1 }}>
      <Image accessible={false} source={person.id === 'jordan' ? portrait : require('../../assets/portraits/casey.png')} style={{ width: size, height: size * 208 / 180, transform: selfie ? [{ scale: 1.16 }, { rotate: '-4deg' }] : [] }} />
    </View>
  );
}
