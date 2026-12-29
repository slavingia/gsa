import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { openApp } from '../../src/apps/phone';
import { Hand } from '../../src/components/agency';
import { b64u, unb64u } from '../../src/online/b64';
import { readAsk, type Ask } from '../../src/verifier/handoff';
import { Header } from '../components/va';

/** America asked for facts the VA signs. What the veteran approves goes back to America, and nothing goes anywhere else. */
export default function Share() {
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  let asked: Ask | null = null;
  try {
    asked = readAsk(unb64u(ask ?? ''));
  } catch {}
  if (!asked || asked.agency !== 'va') return <Redirect href="/" />;
  return (
    <Hand
      ask={asked}
      header={<Header />}
      reply={(bytes) => {
        router.replace('/');
        openApp('america', 'back', { reply: b64u(bytes) });
      }}
    />
  );
}
