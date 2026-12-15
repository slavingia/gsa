import { router, type Href } from 'expo-router';

import { finishVerification, type Proof } from './store';

export function returnToIRS(proof: Proof) {
  router.dismissAll();
  finishVerification(proof);
}

export function closeFlow(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
