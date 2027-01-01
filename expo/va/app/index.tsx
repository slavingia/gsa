import { useWallet } from '../../src/store';
import { Types } from '../components/types';
import { VA } from '../components/va';

/** The `types` start is the other side of the agency: where its staff publish a form. */
export default function Home() {
  return useWallet().scenario === 'types' ? <Types /> : <VA />;
}
