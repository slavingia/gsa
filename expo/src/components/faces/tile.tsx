import { View } from 'react-native';

import { usePersona } from '../../store';
import { PrintedMark, StateTile } from '../marks';
import { geometry, type Design } from './geometry';
import { stock } from './stock';
import { Surface } from './surface';

export function CardTile({ id, width = 46 }: { id: Design; width?: number }) {
  const person = usePersona();
  const { height, corners, wallet } = geometry(id, width);
  const { mark, base, depth } = stock[id];
  const emblem = id === 'license' && person.id === 'casey' ? 'nc' : mark;
  const wide = emblem === 'irs';
  const size = wide ? width * 0.7 : height * 0.78;
  return (
    <View aria-hidden style={{ width, justifyContent: 'center', alignItems: 'center' }}>
      <View testID={`tile-${id}`} style={[{ width, height, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, corners]}>
        <Surface colors={[base, depth]} paper={id === 'ssn'} />
        {wallet ? <View style={{ position: 'absolute', right: width * 0.15, top: 3, bottom: 3, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: id === 'person' ? '#687C94' : '#FFFFFF88' }} /> : null}
        <View style={{ borderRadius: emblem === 'login' ? 3 : 0, overflow: 'hidden' }}>
          {id === 'calid' ? <StateTile size={size * 0.86} code="CA" color="#1D3F73" /> : <PrintedMark name={emblem} width={size} height={wide ? height * 0.8 : size} />}
        </View>
      </View>
    </View>
  );
}
