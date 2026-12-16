import { Text, View } from 'react-native';

import { Mark } from '../components/marks';
import { C } from '../theme';
import { agency, MARKS } from './directory';

/**
 * The mark beside a sender's name. The app carries a seal for the agencies it was built with. Any other integration
 * in Login.gov's directory gets its initial on a plain tile: the name comes from the directory, never from a message.
 */
export function Sender({ id, size = 40 }: { id: string; size?: number }) {
  const mark = MARKS[id];
  if (mark) return <Mark name={mark} size={size} />;
  const initial = (agency(id)?.name ?? '?').trim().charAt(0).toUpperCase();
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.22, backgroundColor: C.navy, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: 'PublicSans_700Bold', fontSize: size * 0.46 }}>{initial}</Text>
    </View>
  );
}
