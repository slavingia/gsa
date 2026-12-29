import { useWallet } from '../../src/store';
import { Claim } from '../components/claim';
import { Medicaid } from '../components/medicaid';

/** The same department runs both. The start says which one this person is in the middle of. */
export default function Home() {
  return useWallet().scenario === 'medicaid' ? <Medicaid /> : <Claim />;
}
