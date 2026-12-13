import { Redirect } from 'expo-router';
import { useState } from 'react';

import { RequestScreen } from '../components/request';
import { mailOrder } from '../records/routes';
import { useWallet } from '../store';

export default function ForwardMail() {
  const { address, files, log, sending } = useWallet();
  const [previous] = useState(() => {
    const before = files.usps?.fields['Mailing address'];
    if (!before || address.pending || address.current === before || sending?.delivery.plan.from === 'verified') return;
    return before;
  });
  return previous ? <RequestScreen plan={mailOrder(previous, files, log)} /> : <Redirect href="/person" />;
}
