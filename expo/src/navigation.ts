import { router, type Href } from 'expo-router';

import { finishVerification, handBack, type Proof } from './store';

/** Verified, and straight back to the app that asked. With no app waiting, the person stays in America. */
export function returnToApp(proof: Proof) {
  router.dismissAll();
  finishVerification(proof);
  handBack();
}

/** Leaves a “you are verified” screen for the app that asked. */
export function leaveVerified() {
  closeFlow();
  handBack();
}

export function closeFlow(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
