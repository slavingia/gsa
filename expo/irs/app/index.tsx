import { useWallet } from '../../src/store';
import { IRS } from '../components/irs';
import { Types } from '../components/types';

/** The `types-irs` and `types-plan` starts are the other side of the agency: where its staff publish a form. */
export default function Home() {
  const { scenario } = useWallet();
  return scenario === 'types-irs' || scenario === 'types-plan' ? <Types plan={scenario === 'types-plan'} /> : <IRS />;
}
