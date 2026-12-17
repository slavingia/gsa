import { Mark } from '../components/marks';
import { IconTile } from '../components/ui';

const MARKS = { 'Social Security Administration': 'ssa', 'U.S. Department of Veteran Affairs': 'va', 'Internal Revenue Service': 'irs' } as const;

/** The seal of an agency the app already carries, or a plain tile. The agency's name is always beside it. */
export function AgencyTile({ agency, size = 40 }: { agency: string; size?: number }) {
  const mark = MARKS[agency as keyof typeof MARKS];
  return mark ? <Mark name={mark} size={size} /> : <IconTile name="building" size={size} />;
}
