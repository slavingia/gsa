import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { childCount, listNames } from '../../data';
import { look, PRINT } from '../../look';
import { returnStatus } from '../../proof/income';
import { usePersona, useWallet } from '../../store';
import { C, type } from '../../theme';
import { Mark, PrintedMark, StateTile } from '../marks';
import { Stamp } from '../stamp';
import { Icon, Seal, Txt } from '../ui';
import type { Print } from './geometry';
import { statements } from './stock';
import { Surface } from './surface';

export const wave = Array.from({ length: 23 }, (_, i) => `M167 ${156 + i}Q${258 + i} ${92 - i * 5} 293 ${75 - 2 * i}T372 ${35 + i}`).join('');

export type Statement = keyof typeof statements;

/** What a statement card says: whose it is, one line about it, and the short fact printed beside the seal. */
export function useRecord({ design, child, delegate, pocket: propsPocket }: Print) {
  const { children, deposit, renewal, income, sealed, log } = useWallet();
  const person = usePersona();
  const amount = person.refund.amount;
  switch (design) {
    case 'family':
      return { subject: person.name, detail: 'Parent · Social Security', tag: childCount(children.length) };
    case 'refund': {
      const status = !deposit ? 'Claim' : deposit.step === 'deposited' ? 'Deposited' : 'Sending';
      return { subject: person.name, detail: 'Verified payee · 2025 tax year', tag: `${amount} · ${status}` };
    }
    case 'income':
      // A sealed amount prints no answer: there is none until someone asks, and the amount is never printed.
      if (sealed) return { subject: 'Sealed amount', detail: `${sealed.year} AGI · ${sealed.status === 'joint' ? 'Joint return' : 'Single'}`, tag: propsPocket ? `${sealed.year} AGI` : 'Sealed' };
      return {
        subject: income?.attribute.agi_under ? 'Yes, under $55,000' : 'No, $55,000 or more',
        detail: income ? '2025 AGI · ' + returnStatus(income.attribute) : '',
        tag: propsPocket ? '2025 AGI' : 'Signed',
      };
    case 'medicaid': {
      const names = (renewal?.covered ?? []).map((name) => name.split(' ')[0]);
      return { subject: person.name, detail: `For ${listNames(names)} · case ${person.review?.caseNumber}`, tag: renewal?.status === 'renewed' ? 'Thru 12/2027' : 'In review' };
    }
    case 'itin':
      return { subject: person.name, detail: 'ITIN · Internal Revenue Service', tag: 'Valid' };
    case 'marriage':
      return { subject: person.name, detail: `Married to ${person.marriage?.spouse} · ${person.marriage?.clerk.replace(' Clerk', '')}`, tag: 'Utah' };
    case 'payee':
      return { subject: person.name, detail: 'Verified by Login with America', tag: amount };
    case 'account': {
      // Tucked in the wallet only its head shows, so the head says whose account it is, and whether it is still to claim.
      const first = child?.split(' ')[0];
      const toClaim = children.find((c) => c.name === child)?.trump === 'claim' && !log.some((e) => e.request === 'claim' && e.status === 'Shared');
      return { subject: child, detail: toClaim ? 'Treasury · $1,000 seed' : `Managed by ${person.name}`, tag: toClaim ? (propsPocket ? `${first} · Claim` : 'Claim') : propsPocket ? first : 'Treasury' };
    }
    case 'delegate':
      return { subject: person.name, detail: `Held by ${delegate?.holder} · ${person.delegation.agency}`, tag: delegate?.ends };
    case 'traveler':
      return { subject: person.name, detail: 'DoD ID number · hidden', tag: 'CAC' };
    default:
      return { subject: person.name, detail: 'GSA · Valid through Dec 2031', tag: 'IAL2' };
  }
}

export function StatementFace(props: Print & { design: Statement }) {
  const { design, frame, pocket, stamp, quiet, delay = 0 } = props;
  const { title, base, depth, accent, mark } = statements[design];
  const { subject, detail, tag } = useRecord(props);
  const verified = design === 'person';
  const { width, height, unit } = frame;
  const small = unit < 300;
  const slim = unit < 244;
  // The Verified person card is light stock, so after dark it keeps the day's ink while the page around it changes.
  const night = look().night;
  const text = verified ? (night ? PRINT.ink : C.ink) : '#FFFFFF';
  const size = Math.round(unit * 0.143);
  const rail = Math.round(width * 0.225);
  const gap = Math.round(unit * 0.046);
  const badge = { size, fill: verified ? (night ? PRINT.blue : C.blue) : '#FFFFFF', check: verified ? '#FFFFFF' : depth };
  return (
    <View style={{ flex: 1 }}>
      <Surface colors={[base, depth]}>
        <Svg width="100%" height="100%" viewBox="0 0 350 148" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          <Path d={wave} fill="none" stroke={accent} strokeWidth={0.8} opacity={verified ? 0.13 : 0.09} />
          <Path d={`M271 ${pocket ? Math.max(54, (pocket + 14) * 148 / height) : 8}V134`} stroke={accent} opacity={0.55} strokeDasharray="3 4" />
          <Path d="M0 141H350" stroke={verified ? '#B32338' : accent} strokeWidth={2} />
          <Path d="M0 146H350" stroke={verified ? C.navy : accent} opacity={verified ? 1 : 0.4} strokeWidth={4} />
        </Svg>
      </Surface>
      <View style={{ height: pocket ?? height * 0.36, paddingHorizontal: pocket ? 16 : gap, flexDirection: 'row', gap: small ? 6 : 9, alignItems: 'center' }}>
        {design === 'marriage' ? <StateTile size={Math.round(Math.min(30, height * 0.218))} /> : <Mark name={mark} size={Math.round(Math.min(30, height * 0.218))} />}
        <Txt style={type(design === 'traveler' ? (small ? 12 : 14) : small ? 14 : 16, 20, 700, text)}>{title}</Txt>
        {pocket ? <Txt style={[type(13, 18, 600, accent), { flex: 1, textAlign: 'right' }]}>{tag}</Txt> : null}
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingBottom: height * 0.09 }}>
        <View style={{ flex: 1, paddingLeft: gap, paddingRight: rail + 4, gap: height * 0.031 }}>
          <Txt numberOfLines={1} adjustsFontSizeToFit style={[type(slim ? 18 : small ? 21 : 25, slim ? 22 : small ? 26 : 31, 700, text), { letterSpacing: -0.6 }]}>{subject}</Txt>
          {unit < 209 ? null : <Txt style={type(slim ? 11 : small ? 11.5 : 13.5, small ? 15 : 18, 500, verified ? '#304761' : accent)}>{slim && verified ? 'Valid through Dec 2031' : detail}</Txt>}
        </View>
      </View>
      <View style={{ position: 'absolute', right: 0, width: rail, top: pocket || 0, bottom: 4, justifyContent: 'center', alignItems: 'center', gap: 5 }}>
        {design === 'medicaid' && tag === 'In review'
          ? <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="clock" size={size * 0.6} color={accent} sw={2.1} /></View>
          : stamp
            ? <Stamp {...badge} quiet={quiet} delay={delay + 430} />
            : design === 'family' || design === 'payee' || design === 'medicaid' || design === 'marriage' || design === 'income'
              ? <Seal {...badge} />
              : <PrintedMark name={design === 'account' || design === 'refund' ? 'treasury' : design === 'traveler' ? 'army' : 'gsa'} width={size} />}
        {!pocket ? <Txt style={[type(design === 'delegate' ? 12 : small ? 11.5 : 13, 17, 700, text), { textAlign: 'center' }]}>{tag}</Txt> : null}
      </View>
    </View>
  );
}
