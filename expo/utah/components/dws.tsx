import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { PrintedMark } from '../../src/components/marks';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { type } from '../../src/theme';

// The page's look is the one the Medicaid review's pages for the same department already have (portal/dws.tsx).
export const navy = '#071D49';
export const ink = '#131F48';
export const body = '#333333';
export const line = '#D9DEE7';
export const green = '#216E46';
const web = Platform.OS === 'web';
export const sans = (size: number, height: number, bold = false, color = body) => ({ ...type(size, height, bold ? 700 : 400, color), ...(web ? { fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontWeight: bold ? '700' as const : '400' as const } : {}) });

export function Header({ section }: { section: string }) {
  const short = useShort();
  return (
    <View>
      <View accessible accessibilityRole="image" accessibilityLabel="Utah Department of Workforce Services" style={{ minHeight: short ? 58 : 70, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
        <PrintedMark name="dwsWordmark" width={176} height={56} />
      </View>
      <View style={{ backgroundColor: navy, paddingHorizontal: 18, paddingVertical: short ? 9 : 12 }}>
        <Txt style={sans(16, 21, true, '#FFFFFF')}>{section}</Txt>
      </View>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={{ borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 16, gap: 12 }}>{children}</View>;
}

export function Gets({ kept, children }: { kept?: boolean; children: string }) {
  return (
    <View accessibilityRole="listitem" style={{ flexDirection: 'row', gap: 9 }}>
      <Icon name={kept ? 'close' : 'check'} size={19} sw={2.4} color={kept ? '#5B6474' : green} />
      <Txt style={[sans(15.5, 21), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}
