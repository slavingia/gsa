import { Redirect, useLocalSearchParams } from 'expo-router';

import { RequestScreen } from '../components/request';
import { isRecordId } from '../records/files';
import { choices } from '../records/routes';
import { useWallet } from '../store';

export default function ReviewRecord() {
  const { id, target } = useLocalSearchParams<{ id?: string; target?: string }>();
  const { files, copies } = useWallet();
  if (!isRecordId(id) || !files[id] || files[id] !== copies[id]) return <Redirect href="/records" />;
  const plan = choices(id, files).find((item) => item.to.join('-') === target);
  return plan ? <RequestScreen plan={plan} /> : <Redirect href="/records" />;
}
