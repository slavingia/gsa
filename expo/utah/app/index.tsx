import { useWallet } from '../../src/store';
import { useBackup } from '../backup';
import { useDesk } from '../desk';
import { Backup } from '../components/backup';
import { Claim } from '../components/claim';
import { Desk } from '../components/desk';
import { Medicaid } from '../components/medicaid';
import { Types } from '../components/types';

/** The same department runs both. The start says which one this person is in the middle of. */
export default function Home() {
  const { scenario } = useWallet();
  const { stage } = useBackup();
  const { showing } = useDesk();
  if (scenario === 'types-utah' || scenario === 'types-snap') return <Types snap={scenario === 'types-snap'} />;
  if (showing) return <Desk />;
  if (scenario === 'medicaid') return <Medicaid />;
  return stage === 'open' ? <Claim /> : <Backup key={stage} />;
}
