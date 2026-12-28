import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { openApp } from '../../src/apps/phone';
import { Hand } from '../../src/components/agency';
import { b64u, unb64u } from '../../src/online/b64';
import { readAsk } from '../../src/verifier/handoff';

/** America asked for facts the IRS signs. What the person approves goes back to America, and nothing goes anywhere else. */
export default function Share() {
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  let asked = null;
  try {
    asked = readAsk(unb64u(ask ?? ''));
  } catch {}
  if (!asked || asked.agency !== 'irs') return <Redirect href="/" />;
  return (
    <Hand
      ask={asked}
      clip={false}
      reply={(bytes) => {
        router.replace('/');
        openApp('america', 'back', { reply: b64u(bytes) });
      }}
    />
  );
}
