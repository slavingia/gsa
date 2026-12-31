import { useWallet } from '../../src/store';
import { useBackup } from '../backup';
import { Backup } from '../components/backup';
import { Claim } from '../components/claim';
import { Medicaid } from '../components/medicaid';

/** The same department runs both. The start says which one this person is in the middle of. */
export default function Home() {
  const { scenario } = useWallet();
  const { stage } = useBackup();
  if (scenario === 'medicaid') return <Medicaid />;
  return stage === 'open' ? <Claim /> : <Backup key={stage} />;
}
