import { router } from 'expo-router';

import { account } from '../account';
import { redirectSystemPath } from '../app/+native-intent';
import { parse, pathOf } from './contract';
import { push } from './index';
import { prepare, watchTaps, watchTokens } from './native';

export function listen() {
  prepare();
  const taps = watchTaps((payload) => {
    const notice = parse(payload);
    router.navigate(redirectSystemPath({ path: notice ? pathOf(notice) : '/', initial: false }));
  });
  const tokens = watchTokens((device) => {
    push?.rotate(device, account().page?.csrf ?? null);
  });
  return () => {
    taps();
    tokens();
  };
}
