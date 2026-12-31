import { router, type Href } from 'expo-router';

import { finishVerification, handBack, type Proof, sharesWithMedicaid } from './store';

/** Verified, and straight back to the app that asked. With no app waiting, the person stays in America. */
export function returnToApp(proof: Proof, inPerson = false) {
  router.dismissAll();
  finishVerification(proof, inPerson);
  onward();
}

/** Leaves a “you are verified” screen for the app that asked. */
export function leaveVerified() {
  closeFlow();
  onward();
}

/** A Medicaid application is shown what it would get before anything is sent. Every other app is answered at once. */
function onward() {
  if (sharesWithMedicaid()) router.push('/medicaid-share');
  else handBack();
}

export function closeFlow(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
