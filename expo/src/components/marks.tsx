import { Image, Text, View } from 'react-native';

import type { PersonaId } from '../data';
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
  tsa: require('../../assets/marks/tsa.png'),
  wordmark: require('../../assets/marks/login-wordmark.png'),
  white: require('../../assets/marks/login-white.png'),
  irsBlue: require('../../assets/marks/irs-blue.png'),
  irs: require('../../assets/marks/irs.png'),
  login: require('../../assets/marks/login.png'),
  dws: require('../../assets/marks/dws.png'),
  dwsWordmark: require('../../assets/marks/dws-wordmark.png'),
  medicaid: require('../../assets/marks/utah-medicaid.png'),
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

export function StateTile({ size, code = 'UT', color = '#181B3F' }: { size: number; code?: string; color?: string }) {
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: 'PublicSans_800ExtraBold', fontSize: size * 0.4, lineHeight: size * 0.5, letterSpacing: size * 0.02, color: '#FFFFFF' }}>{code}</Text>
    </View>
  );
}

const portraits: Partial<Record<PersonaId, number>> = {
  jordan: require('../../assets/portraits/jordan.jpg'),
  casey: require('../../assets/portraits/casey.jpg'),
};
const selfies: Partial<Record<PersonaId, number>> = {
  jordan: require('../../assets/portraits/jordan-selfie.jpg'),
  casey: require('../../assets/portraits/casey-selfie.jpg'),
};

export function Selfie() {
  return <Image accessible={false} source={selfies[usePersona().id]} style={{ width: '100%', height: '100%' }} />;
}

export function Portrait({ size, ghost, selfie, square }: { size: number; ghost?: boolean; selfie?: boolean; square?: boolean }) {
  const person = usePersona();
  return (
    <View accessible={!ghost} aria-hidden={!!ghost} accessibilityRole="image" accessibilityLabel={`${person.first}’s ${selfie ? 'selfie' : 'portrait'}`}
      style={{ height: square ? size * 208 / 180 : size, width: size, overflow: 'hidden', borderRadius: square ? 2 : size / 2, backgroundColor: '#63C3EB', opacity: ghost ? 0.17 : 1 }}>
      {!portraits[person.id] ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#35506E' }}><Text style={{ fontFamily: 'PublicSans_700Bold', fontSize: size * 0.36, color: '#FFFFFF' }}>{person.initials}</Text></View> : selfie ? <Selfie /> : <Image accessible={false} source={portraits[person.id]} style={{ width: '100%', height: '100%' }} />}
    </View>
  );
}
