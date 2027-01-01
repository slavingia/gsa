import { useWallet } from '../../src/store';
import { IRS } from '../components/irs';
import { Types } from '../components/types';

/** The `types-irs` start is the other side of the agency: where its staff publish a form. */
export default function Home() {
  const { scenario } = useWallet();
  return scenario === 'types-irs' ? <Types /> : <IRS />;
}
