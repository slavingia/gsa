import { createContext, use, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '../components/motion';
import { Txt } from '../components/ui';
import { look, type, type Look } from '../theme';
import { DARK, slip } from './appearance';
import type { Held } from './hold';
import { W as words } from './words';

/**
 * The look a part draws in. It is the phone's, except on a screen that sets its own dark scene behind its content (the
 * passport scan's woven ground), where the dark look is used in either mode so words stay readable on it.
 */
const Scene = createContext<Look | null>(null);
export const useScene = (): Look => use(Scene) ?? look();

/** What is behind every screen: the page, in the phone's light or dark look (see appearance.ts). */
export function Ground({ children }: { children?: ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: useScene().page }}>{children}</View>;
}

type ScreenProps = { title: string; line?: string; alert?: string | null; action?: ReactNode; harness?: boolean; ground?: ReactNode; art?: ReactNode; children?: ReactNode };

export function Screen({ title, line, alert, action, harness, ground, art, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS === 'web' && heading.current instanceof HTMLElement) heading.current.focus({ preventScroll: true });
  }, [title]);
  const l = ground ? DARK : look();
  return (
    <Scene value={ground ? DARK : null}>
    <Ground>
      {ground}
      {art ? <View style={{ paddingTop: Math.max(insets.top, 10) + 12 }}>{art}</View> : null}
      <View style={{ flex: 1, paddingTop: art ? 4 : Math.max(insets.top, 10) + 34, paddingHorizontal: 28 }}>
        <View ref={heading} accessible accessibilityRole="header" aria-level={1} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
          <Txt style={[type(28, 34, 700, l.title), { textAlign: 'center' }]}>{title}</Txt>
        </View>
        {alert ? <Alert>{alert}</Alert> : line ? <Txt accessibilityLiveRegion="polite" style={[type(16, 22, 500, l.text), { textAlign: 'center', marginTop: 8 }]}>{line}</Txt> : null}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      </View>
      <View style={{ paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 14, minHeight: (harness ? 86 : 60) + Math.max(insets.bottom, 14) + 14 }}>
        {harness ? <Txt style={[type(13, 18, 600, l.text), { textAlign: 'center', marginBottom: 8 }]}>{words.done.harness}</Txt> : null}
        {action}
      </View>
    </Ground>
    </Scene>
  );
}

export function Alert({ title, children }: { title?: string; children: string }) {
  const s = slip(useScene().night);
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 10, borderRadius: 18, backgroundColor: s.bg, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: s.edge, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        <Txt style={[type(14, 18, 800, s.bg), { textAlign: 'center' }]}>!</Txt>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Txt accessibilityRole="header" aria-level={2} style={type(16, 22, 700, s.title)}>{title}</Txt> : null}
        <Txt style={type(15, 20, 500, s.text)}>{children}</Txt>
      </View>
    </View>
  );
}

type ButtonProps = { label: string; description?: { id: string; text: string }; onPress: () => void; outline?: boolean; disabled?: boolean; held?: Held };

export function Button({ label, description, onPress, outline, disabled, held }: ButtonProps) {
  const l = useScene();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description?.text} aria-describedby={description?.id} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} {...held} style={{ opacity: disabled ? 0.55 : 1 }}>
      <View style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: outline ? 'transparent' : l.fill, borderWidth: outline ? 1.5 : 0, borderColor: l.fill }}>
        <Txt style={[type(20, 26, 700, outline ? l.title : l.onFill), { textAlign: 'center' }]}>{label}</Txt>
      </View>
    </Tap>
  );
}

export function Pick({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  const l = useScene();
  return (
    <Tap accessibilityRole="radio" accessibilityLabel={`Browser harness: ${label}`} accessibilityState={{ checked }} tabIndex={checked ? 0 : -1} onPress={onPress} style={{ minHeight: 28, paddingHorizontal: 6, justifyContent: 'center' }}>
      <Txt style={[type(12, 16, 700, checked ? l.title : l.quiet), { textDecorationLine: checked ? 'underline' : 'none' }]}>{label}</Txt>
    </Tap>
  );
}
