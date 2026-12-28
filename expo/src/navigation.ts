import { router, type Href } from 'expo-router';

import { finishVerification, handBack, type Proof } from './store';

/** Login: verified, and straight back to the app that asked. With no app waiting, the person stays with their IDs. */
export function returnToApp(proof: Proof) {
  router.dismissAll();
  finishVerification(proof);
  handBack();
}

/** Login: leaves a “you are verified” screen for the app that asked. */
export function leaveVerified() {
  closeFlow();
  handBack();
}

export function closeFlow(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
