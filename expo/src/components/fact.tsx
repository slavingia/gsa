import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useShort } from '../frame';
import { C, type } from '../theme';
import { Txt } from './ui';

type FactProps = { label: string; value: string; detail?: string; source: string; flag?: string; action?: ReactNode };

/** One thing an agency has on record, where it came from, and a line in blue when it doesn’t agree with something else. */
export function Fact({ label, value, detail, source, flag, action }: FactProps) {
  const short = useShort();
  return (
    <View style={{ borderTopWidth: 1, borderColor: C.hair, paddingVertical: short ? 8 : 10, gap: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Txt style={[type(11, 16, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>{label}</Txt>
        {action}
      </View>
      <Txt style={type(16, 21, 600)}>{value}</Txt>
      {detail ? <Txt style={type(14, 19, 400, '#3A4354')}>{detail}</Txt> : null}
      {flag ? <Txt style={type(14, 19, 600, C.blue)}>{flag}</Txt> : null}
      <Txt style={type(13, 17, 400, C.ink2)}>{source}</Txt>
    </View>
  );
}
