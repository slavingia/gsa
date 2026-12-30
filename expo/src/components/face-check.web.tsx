import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import type { FaceCheckProps } from '../biometric';
import { feel, timeline } from '../feel';
import { type } from '../theme';
import { UNLOCK_TITLE } from '../unlock';
import { Pop } from './motion';
import { Icon, Txt } from './ui';

const FACE = '<svg viewBox="0 0 64 64" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20v-6a8 8 0 0 1 8-8h6M44 6h6a8 8 0 0 1 8 8v6M58 44v6a8 8 0 0 1-8 8h-6M20 58h-6a8 8 0 0 1-8-8v-6"/><path d="M22 24v5M42 24v5M32 24v11c0 1.6-1 2.6-3 2.6M23 43c2.4 2.4 5.4 3.6 9 3.6s6.6-1.2 9-3.6"/></svg>';

/**
 * Browser harness: a browser has no Face ID, so the check is acted. It draws the phone's panel, passes by itself and
 * says on screen that it is acted. A phone build asks the system instead (`face-check.tsx`), and never passes by itself.
 */
export function FaceCheck({ caption, onPassed }: FaceCheckProps) {
  const [passed, setPassed] = useState(false);
  useEffect(
    () =>
      timeline([
        [1100, () => {
          setPassed(true);
          feel('success', 'success');
        }],
        [1750, onPassed],
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 65, backgroundColor: 'rgba(4,8,20,0.5)', alignItems: 'center', justifyContent: 'center' }]}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={passed ? `${UNLOCK_TITLE} passed` : UNLOCK_TITLE} style={{ width: 156, height: 156, borderRadius: 28, backgroundColor: 'rgba(36,38,46,0.94)', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
          {passed ? (
            <Pop show>
              <Icon name="check" size={58} sw={2.6} color="#FFFFFF" />
            </Pop>
          ) : (
            <SvgXml xml={FACE} width={64} height={64} />
          )}
        </View>
        <Txt style={type(17, 22, 500, '#FFFFFF')}>{UNLOCK_TITLE}</Txt>
      </View>
      {caption ? <Txt style={[type(15, 20, 600, '#FFFFFF'), { marginTop: 14, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(36,38,46,0.94)' }]}>{caption}</Txt> : null}
      <Txt style={[type(12, 18, 600, '#FFFFFF'), { marginTop: 12 }]}>Browser harness · A phone asks this itself</Txt>
    </View>
  );
}
