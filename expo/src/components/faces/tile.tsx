import { View } from 'react-native';

import { look } from '../../look';
import { usePersona } from '../../store';
import { IRS_BLUE, PrintedMark, StateTile } from '../marks';
import { geometry, type Design } from './geometry';
import { IVORY } from './certificate';
import { statements, stock } from './stock';
import { Surface } from './surface';

export function CardTile({ id, width = 46 }: { id: Design; width?: number }) {
  const person = usePersona();
  const { height, corners, wallet } = geometry(id, width);
  const { mark, base, depth } = stock[id];
  const emblem = id === 'license' && person.id === 'casey' ? 'nc' : mark;
  // The DMV’s mark is not in this repository, so a California license is the state’s two letters.
  const california = id === 'license' && person.license.state === 'California';
  // The IRS prints its seal alone: white on a card’s colour, and in its own blue on a certificate’s ivory.
  const irs = emblem === 'irs';
  const size = height * 0.78;
  // In America a statement card is a certificate, so its thumbnail is one too: the frame in its ink and the mark on ivory.
  if (look().paper && wallet && id !== 'person' && id in statements) {
    const rim = Math.max(2.5, width * 0.06);
    const inside = (height - 2 * rim) * 0.84;
    return (
      <View aria-hidden style={{ width, justifyContent: 'center', alignItems: 'center' }}>
        <View testID={`tile-${id}`} style={[{ width, height, backgroundColor: statements[id as keyof typeof statements].ink, padding: rim }, corners]}>
          <View style={{ flex: 1, borderRadius: 1.5, backgroundColor: IVORY, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <View style={{ borderRadius: 2, overflow: 'hidden' }}>
              <PrintedMark name={irs ? 'irsSeal' : emblem} width={inside} height={inside} tint={irs ? IRS_BLUE : undefined} />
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
        <View style={{ borderRadius: emblem === 'america' ? 3 : 0, overflow: 'hidden' }}>
          {california ? <StateTile size={size} code="CA" /> : <PrintedMark name={irs ? 'irsSeal' : emblem} width={size} height={size} />}
        </View>
      </View>
    </View>
  );
}
