import { View } from 'react-native';

import { look } from '../../look';
import { usePersona } from '../../store';
import { PrintedMark } from '../marks';
import { geometry, type Design } from './geometry';
import { IVORY } from './certificate';
import { statements, stock } from './stock';
import { Surface } from './surface';

export function CardTile({ id, width = 46 }: { id: Design; width?: number }) {
  const person = usePersona();
  const { height, corners, wallet } = geometry(id, width);
  const { mark, base, depth } = stock[id];
  const emblem = id === 'license' && person.id === 'casey' ? 'nc' : mark;
  const wide = emblem === 'irs';
  const size = wide ? width * 0.7 : height * 0.78;
  // In America a statement card is a certificate, so its thumbnail is one too: the frame in its ink and the mark on ivory.
  if (look().paper && wallet && id !== 'person' && id in statements) {
    const rim = Math.max(2.5, width * 0.06);
    const inside = (height - 2 * rim) * 0.84;
    return (
      <View aria-hidden style={{ width, justifyContent: 'center', alignItems: 'center' }}>
        <View testID={`tile-${id}`} style={[{ width, height, backgroundColor: statements[id as keyof typeof statements].ink, padding: rim }, corners]}>
          <View style={{ flex: 1, borderRadius: 1.5, backgroundColor: IVORY, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <View style={{ borderRadius: 2, overflow: 'hidden' }}>
              <PrintedMark name={emblem === 'irs' ? 'irsBlue' : emblem} width={wide ? width * 0.62 : inside} height={inside} />
            </View>
          </View>
        </View>
      </View>
    );
  }
  return (
    <View aria-hidden style={{ width, justifyContent: 'center', alignItems: 'center' }}>
      <View testID={`tile-${id}`} style={[{ width, height, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, corners]}>
        <Surface colors={[base, depth]} paper={id === 'ssn'} />
        {wallet ? <View style={{ position: 'absolute', right: width * 0.15, top: 3, bottom: 3, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: id === 'person' ? '#687C94' : '#FFFFFF88' }} /> : null}
        <View style={{ borderRadius: emblem === 'login' ? 3 : 0, overflow: 'hidden' }}>
          <PrintedMark name={emblem} width={size} height={wide ? height * 0.8 : size} />
        </View>
      </View>
    </View>
  );
}
