import { Redirect, useLocalSearchParams } from 'expo-router';

import { RequestScreen } from '../components/request';
import { isRecordId } from '../records/files';
import { choices } from '../records/routes';
import { useWallet } from '../store';

export default function ReviewRecord() {
  const { id, target, match } = useLocalSearchParams<{ id?: string; target?: string; match?: string }>();
  const { files, copies } = useWallet();
  if (!isRecordId(id) || !files[id] || files[id] !== copies[id]) return <Redirect href="/records" />;
  const plan = choices(id, files).find((item) => item.to.join('-') === target);
  if (!plan) return <Redirect href="/records" />;
  if (match === 'yes' && id === 'ssa' && target === 'irs') {
    return <RequestScreen plan={{ ...plan, fields: ['Name'], optional: [], purpose: 'Update the name on your IRS account.', note: 'Only your name goes to the IRS. Your earnings stay here.' }} />;
  }
  return <RequestScreen plan={plan} />;
}
