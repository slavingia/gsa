import { View } from 'react-native';

import { useShort } from '../frame';
import { C, type } from '../theme';
import type { Answer, Refusal } from '../zk/sealed';
import { Stamp } from './cards';
import { Txt } from './ui';

const refusals: Record<Refusal, [string, string]> = {
  invalid: ['Proof didn’t pass', 'Ask for proof of income another way.'],
  mismatch: ['Answer to another question', 'Ask the person to scan your code and show a new one.'],
  untrusted: ['Not signed by Login.gov', 'This answer can’t be relied on.'],
  expired: ['Seal expired', 'Ask the person to seal their income again.'],
};

/** A seal is dated by the day, in UTC, so its dates read the same on every phone. */
export const sealDate = (time: number) => new Date(time * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const dollars = (amount: number) => '$' + amount.toLocaleString('en-US');
export const returnType = (status: Answer['status']) => (status === 'joint' ? 'Joint return' : 'Single');
export const asked = (told: Pick<Answer, 'year' | 'limit'>) => `${told.year} AGI under ${dollars(told.limit)}?`;
/** The answer in words that cannot be read the wrong way round. */
export const inWords = (told: Pick<Answer, 'under' | 'limit'>) => (told.under ? `Yes, under ${dollars(told.limit)}` : `No, not under ${dollars(told.limit)}`);

/**
 * What a checker is told after scanning an answer. The answer leads, in words, so a glance at the mark alone cannot
 * be taken for a yes. Under it: that the proof passed, the question, the return type and the seal's dates. There is
 * no amount to show. The checker's device never receives one.
 */
export function Told({ result }: { result: Answer | Refusal | null }) {
  const short = useShort();
  if (!result || typeof result === 'string') {
    const [title, sub] = result ? refusals[result] : ['Checking the proof', 'On this device.'];
    return (
      <View accessibilityLiveRegion="polite" style={{ padding: 18, gap: 6 }}>
        <Txt style={type(20, 24, 700, result ? C.red : C.ink)}>{title}</Txt>
        <Txt style={type(15, 20, 400, C.ink2)}>{sub}</Txt>
      </View>
    );
  }
  const lines = [
    ['For', result.purpose],
    ['Asked', asked(result)],
    ['Return type', returnType(result.status)],
    ['Sealed', sealDate(result.iat)],
    ['Expires', sealDate(result.exp)],
  ];
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 18, paddingTop: short ? 10 : 18, paddingBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: short ? 10 : 16 }}>
        <Stamp size={48} fill={result.under ? C.green : C.ink2} check="#FFFFFF" delay={260} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{inWords(result)}</Txt>
          <Txt style={type(14, 19, 400, C.ink2)}>Proof confirmed · signed by Login.gov</Txt>
        </View>
      </View>
      {lines.map(([label, value]) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: short ? 34 : 44, paddingVertical: short ? 5 : 8, borderTopWidth: 1, borderColor: C.hair }}>
          <Txt style={type(14, 19, 400, C.ink2)}>{label}</Txt>
          <Txt style={[type(15.5, 20, 600), { flex: 1, textAlign: 'right' }]}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}
