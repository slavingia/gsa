import { useWallet } from '../../src/store';
import { IRS } from '../components/irs';
import { Types } from '../components/types';

/** The `types-irs`, `types-plan`, `types-ein` and `types-83b` starts are the other side of the agency: where its staff publish a form. */
export default function Home() {
  const { scenario } = useWallet();
  return ['types-irs', 'types-plan', 'types-ein', 'types-83b'].includes(scenario ?? '') ? <Types start={scenario!} /> : <IRS />;
}
