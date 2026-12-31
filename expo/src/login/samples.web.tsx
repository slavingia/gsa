// The browser harness's sample people for the welcome, opened by a hold on one of its buttons (see hold.ts). Each one
// sets only what the acted phone and its wallet answer: which phone it is, and whether its wallet holds an ID, holds
// none or declines to share it. A phone build has neither: it resolves `samples.tsx`, which draws nothing, and its `switchable` is false.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { look, type } from '../theme';
import { CHOOSE } from './hold';
import type { HintProps, Props, Sample } from './samples';

export const SAMPLES: Sample[] = [
  { id: 'iphone-id', name: 'Jamie', platform: 'ios', acting: 'id', line: 'iPhone. Her ID is in Apple Wallet and she shares it.' },
  { id: 'iphone-none', name: 'Priya', platform: 'ios', acting: 'none', line: 'iPhone. No ID in Apple Wallet yet.' },
  { id: 'iphone-declines', name: 'Lena', platform: 'ios', acting: 'declines', line: 'iPhone. Her ID is in Apple Wallet, and she says no when asked to share it.' },
  { id: 'android-id', name: 'Marcus', platform: 'android', acting: 'id', line: 'Android. His ID is in Google Wallet and he shares it.' },
  { id: 'android-none', name: 'Omar', platform: 'android', acting: 'none', line: 'Android. No ID in Google Wallet yet.' },
  { id: 'android-declines', name: 'Taylor', platform: 'android', acting: 'declines', line: 'Android. Their ID is in Google Wallet, and they say no when asked to share it.' },
];

export function Samples({ platform, acting, onChoose, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  const l = look();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <View testID="samples" accessibilityViewIsModal aria-modal role="dialog" aria-label={CHOOSE} style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: l.page }]}>
      <ScrollView contentContainerStyle={{ paddingTop: Math.max(insets.top, 10) + 18, paddingBottom: Math.max(insets.bottom, 14) + 18, paddingHorizontal: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined} style={{ flex: 1 }}>
            <Txt style={type(26, 32, 700, l.title)}>{CHOOSE}</Txt>
          </View>
          <Tap accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Txt style={type(16, 22, 600, l.link)}>Close</Txt>
          </Tap>
        </View>
        <Txt style={type(15, 21, 500, l.text)}>Browser harness. Each one sets only what the acted phone and its wallet answer.</Txt>
        <View style={{ borderRadius: 18, backgroundColor: l.sheet, boxShadow: `0px 0px 0px 1px ${l.rim}, ${l.lift}`, overflow: 'hidden' }}>
          {SAMPLES.map((s, i) => {
            const now = s.platform === platform && s.acting === acting;
            return (
              <Tap key={s.id} testID={`sample-${s.id}`} accessibilityRole="button" accessibilityLabel={`${s.name}. ${s.line}${now ? ' Showing now.' : ''}`} onPress={() => onChoose(s)} scale={1} highlight={l.down} sound="select" hap="select">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth, borderColor: l.line }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt style={type(16, 21, 600, l.title)}>{s.name}</Txt>
                    <Txt style={type(13.5, 18, 500, l.text)}>{s.line}</Txt>
                  </View>
                  <Txt style={type(13.5, 18, 600, now ? l.link : l.quiet)}>{now ? 'Now' : '›'}</Txt>
                </View>
              </Tap>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * The footer's small link in the browser harness, as the IRS app's tester builds keep one under the welcome: it names
 * the sample person acted now and opens the chooser, for anyone who does not know to hold a button.
 */
export function SampleHint({ platform, acting, onPress }: HintProps) {
  const l = look();
  const now = SAMPLES.find((s) => s.platform === platform && s.acting === acting);
  const label = `Browser harness: ${now?.name ?? 'sample'}. ${CHOOSE}`;
  return (
    <Tap testID="sample-hint" accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={{ minHeight: 28, justifyContent: 'center' }}>
      <Txt numberOfLines={1} style={[type(12, 16, 500, l.quiet), { textAlign: 'center' }]}>{`Browser harness · ${now?.name ?? 'Sample'} · hold a button to change`}</Txt>
    </Tap>
  );
}
