import { Redirect } from 'expo-router';
import { useState } from 'react';

import { RequestScreen } from '../components/request';
import { serviceRequest } from '../records/routes';
import { useAnswer, useWallet } from '../store';

export default function RecordRequest() {
  const { files, sending } = useWallet();
  const answer = useAnswer('record-request');
  const [open] = useState(!answer && !sending?.delivery.plan.requested);
  return open ? <RequestScreen plan={serviceRequest(files)} /> : <Redirect href="/share" />;
}
