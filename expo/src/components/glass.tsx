// Glass controls. On iOS 26 this is the system's Liquid Glass; everywhere else it is drawn to match.
// On America's paper the same controls are solid: navy for the one to press, white for the rest. At night they
// change places with the page: ivory for the one to press, a pale wash for the rest. On Home's sky they are frosted.
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { router } from 'expo-router';
import { use, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Haptic, Sfx } from '../feel';
import { closeFlow } from '../navigation';
import { look } from '../look';
import { onDenim, type } from '../theme';
import { beforeAmerica, ThenAmerica } from './america/mark';
import { Waiting } from './controls';
import { LinearGradient } from './gradient';
import { Tap } from './motion';
import { Icon, OnSky, Txt, useSurface, type IconName } from './ui';

const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

type GlassProps = {
  radius: number;
  tint?: boolean;
  /** Paper only: a control that cannot act yet. */
  dim?: boolean;
  /** It sits on something dark, the camera say, whatever the app's own look. */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function Glass({ radius, tint, dim, dark, style, children }: GlassProps) {
  const l = look();
  const sky = use(OnSky);
  const frosted = useSurface();
  if (l.paper && !dark) {
    const face = tint ? { backgroundColor: l.fill, boxShadow: l.night ? '0px 1px 2px rgba(0,0,0,0.30), 0px 6px 14px rgba(0,0,0,0.24)' : '0px 1px 2px rgba(0,38,100,0.20), 0px 6px 14px rgba(0,38,100,0.16)' }
      : dim ? { backgroundColor: l.night ? 'rgba(255,255,255,0.10)' : '#E9E6DE' }
        : sky ? frosted
          : l.night ? { backgroundColor: l.wash, borderWidth: 1, borderColor: l.line }
            : { backgroundColor: l.sheet, borderWidth: 1, borderColor: l.line, boxShadow: l.lift };
    return <View style={[{ borderRadius: radius }, face, style]}>{children}</View>;
  }
  if (LIQUID) {
    return (
      <GlassView glassEffectStyle="clear" colorScheme="dark" isInteractive tintColor={tint ? 'rgba(20,104,196,0.92)' : undefined} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  const colors = tint ? (['rgba(31,116,209,0.96)', 'rgba(10,88,170,0.96)'] as const) : (['rgba(188,208,250,0.30)', 'rgba(150,174,226,0.15)'] as const);
  return (
    <View style={[{ borderRadius: radius }, styles.shadow, style]}>
      <LinearGradient colors={colors} style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: 'rgba(255,255,255,0.30)' }]} />
      {children}
    </View>
  );
}

type ButtonProps = {
  label: string;
  accessibilityLabel?: string;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  primary?: boolean;
  icon?: IconName;
  /** Shows it cannot act yet. Pressing it calls onDisabledPress so the screen can say why. */
  disabled?: boolean;
  onDisabledPress?: () => void;
  /** Shows a spinner and ignores presses while work is under way. */
  busy?: boolean;
  /** The button sits on something dark, the camera say, whatever the app's own look. */
  dark?: boolean;
  sound?: Sfx | null;
  hap?: Haptic | null;
};

export function Button({ label, accessibilityLabel = label, onPress, onPressIn, onPressOut, primary, icon, disabled, onDisabledPress, busy, dark, sound = 'tap', hap = primary && sound !== 'back' && sound !== 'cardIn' ? 'medium' : 'light' }: ButtonProps) {
  const flat = look().paper && !dark;
  const ink = !flat ? '#FFFFFF' : primary && !disabled ? look().onFill : disabled ? look().quiet : look().control;
  // A button that ends in the app's name shows the name as its mark.
  const verb = beforeAmerica(label);
  const words = <Txt aria-hidden={verb !== null} style={[type(primary ? 17 : 16, 22, 600, ink), flat ? null : onDenim]}>{verb ?? label}</Txt>;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: !!busy }}
      onPress={busy ? undefined : onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled}
      onDisabledPress={onDisabledPress}
      sound={busy ? null : sound}
      hap={busy ? null : hap}>
      <Glass radius={primary ? 27 : 25} tint={primary && !disabled} dim={disabled} dark={dark} style={{ height: primary ? 54 : 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        {busy ? <Waiting color={ink} /> : disabled ? <Icon name="lock" size={18} color={ink} /> : icon ? <Icon name={icon} size={18} sw={2.4} color={ink} /> : null}
        {verb === null ? words : <ThenAmerica words={words} size={primary ? 19 : 18} ink={ink} />}
      </Glass>
    </Tap>
  );
}

/** The round control at the top left of an inner screen. */
export function NavButton({ kind, sound = 'back' }: { kind: 'back' | 'close' | 'plus'; sound?: Sfx }) {
  const add = kind === 'plus';
  const label = add ? 'Add a credential or relationship' : kind === 'back' ? 'Back' : 'Close';
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={add ? () => router.push('/add') : () => closeFlow()} hitSlop={8} scale={0.9} sound={add ? 'tap' : sound} hap="light">
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={kind} size={20} sw={2.3} color={look().control} />
      </Glass>
    </Tap>
  );
}

/** The gear at the top right of the first screen, for someone who is not signed in. It opens the prototype's settings. */
export function SettingsButton({ onPress }: { onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel="Settings" onPress={onPress} hitSlop={8} scale={0.9}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="gear" size={22} color={look().control} />
      </Glass>
    </Tap>
  );
}

/** The person at the top right of Home. It opens their profile: who they are here, what this app has done, and its settings. */
export function ProfileButton({ onPress }: { onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel="Profile" onPress={onPress} hitSlop={8} scale={0.9}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="person" size={22} sw={2} color={look().control} />
      </Glass>
    </Tap>
  );
}

/** How wide the floating button is. */
export const FLOAT = 52;

/** The one round button that floats over a screen, above the tab bar: add something. */
export function FloatButton({ label, icon = 'plus', onPress }: { label: string; icon?: IconName; onPress: () => void }) {
  const l = look();
  const face = { width: FLOAT, height: FLOAT, borderRadius: FLOAT / 2, alignItems: 'center', justifyContent: 'center' } as const;
  const mark = <Icon name={icon} size={24} sw={2.4} color={l.paper ? l.onFill : '#FFFFFF'} />;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} scale={0.92} hap="medium">
      {LIQUID ? (
        <GlassView glassEffectStyle="regular" isInteractive tintColor={l.paper ? l.fill : 'rgba(20,104,196,0.92)'} style={[face, { overflow: 'hidden' }]}>
          {mark}
        </GlassView>
      ) : (
        <View style={[face, l.paper ? [styles.floatPaper, { backgroundColor: l.fill }, l.night ? styles.floatNight : null] : styles.floatDenim]}>
          {l.night ? null : <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']} locations={[0, 0.62]} style={[StyleSheet.absoluteFill, { borderRadius: FLOAT / 2 }]} />}
          {mark}
        </View>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#030A1E', shadowOpacity: 0.3, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  floatPaper: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', boxShadow: '0px 2px 4px rgba(0,38,100,0.24), 0px 10px 22px rgba(0,38,100,0.30)' },
  floatNight: { borderColor: 'rgba(255,255,255,0.55)', boxShadow: '0px 2px 4px rgba(0,0,0,0.30), 0px 10px 22px rgba(0,0,0,0.34)' },
  floatDenim: { backgroundColor: '#1468C4', borderWidth: 1, borderColor: 'rgba(255,255,255,0.30)', boxShadow: '0px 2px 6px rgba(3,10,30,0.30), 0px 12px 24px rgba(3,10,30,0.40)' },
});
