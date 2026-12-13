import { Redirect } from 'expo-router';
import { useState } from 'react';

import { RequestScreen } from '../components/request';
import { correction } from '../records/routes';
import { useWallet } from '../store';

export default function CorrectRecord() {
  const { copies, log, sending } = useWallet();
  const [open] = useState(!!copies.dmv && !sending?.delivery.plan.correction && !log.some((e) => e.receipt?.correction));
  return open ? <RequestScreen plan={correction} /> : <Redirect href="/records" />;
}
