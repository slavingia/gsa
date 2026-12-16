import { Redirect, useLocalSearchParams } from 'expo-router';

import { useNotices } from '../notify/inbox';

export default function NotificationScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const notice = useNotices().find((n) => n.id === id);
  return <Redirect href={notice ? { pathname: '/conversation', params: { with: notice.agency } } : '/chat'} />;
}
