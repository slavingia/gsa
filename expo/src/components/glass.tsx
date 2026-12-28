// Glass controls. On iOS 26 this is the system's Liquid Glass; everywhere else it is drawn to match.
// On America's paper the same controls are solid: navy for the one to press, white for the rest.
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Haptic, Sfx } from '../feel';
import { closeFlow } from '../navigation';
import { LIFT, look, NAVY } from '../look';
import { onDenim, type } from '../theme';
import { Waiting } from './controls';
import { Tap } from './motion';
import { Icon, Txt, type IconName } from './ui';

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
  if (l.paper && !dark) {
    const face = tint ? { backgroundColor: NAVY, boxShadow: '0px 1px 2px rgba(0,38,100,0.20), 0px 6px 14px rgba(0,38,100,0.16)' } : dim ? { backgroundColor: '#E9E6DE' } : { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: l.line, boxShadow: LIFT };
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
  const ink = !flat || (primary && !disabled) ? '#FFFFFF' : disabled ? look().quiet : look().control;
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
        <Txt style={[type(primary ? 17 : 16, 22, 600, ink), flat ? null : onDenim]}>{label}</Txt>
      </Glass>
    </Tap>
  );
}

/** The round control at the top left of an inner screen. */
export function NavButton({ kind, sound = 'back' }: { kind: 'back' | 'close' | 'plus'; sound?: Sfx }) {
  const add = kind === 'plus';
  const label = add ? 'Add a credential or relationship' : kind === 'back' ? 'Back' : 'Close';
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={add ? () => router.push('/add') : closeFlow} hitSlop={8} scale={0.9} sound={add ? 'tap' : sound} hap="light">
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={kind} size={20} sw={2.3} color={look().control} />
      </Glass>
    </Tap>
  );
}

/** The account circle on the wallet, showing the sample person's initials. */
export function Avatar({ initials, onPress }: { initials: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`Account and settings, ${initials}`} onPress={onPress} hitSlop={8} scale={0.9}>
      <Glass radius={22} tint={look().paper} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt style={[type(14, 18, 700, '#FFFFFF'), look().paper ? null : onDenim]}>{initials}</Txt>
      </Glass>
    </Tap>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#030A1E', shadowOpacity: 0.3, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
});
