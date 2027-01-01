import { useWallet } from '../../src/store';
import { Types } from '../components/types';
import { VA } from '../components/va';

/** The `types` starts are the other side of the agency: where its staff publish a form. */
export default function Home() {
  const { scenario } = useWallet();
  return ['types', 'types-long', 'types-caregiver'].includes(scenario ?? '') ? <Types start={scenario!} /> : <VA />;
}
