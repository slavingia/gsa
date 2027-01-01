import type { AppLink, From } from '../src/apps/phone';
import { take } from '../src/hosted/office';
import { unb64u } from '../src/notify/envelope';
import { ANSWERS_KEY } from './desk-keys';
import { openDesk } from './desk';
import { applied } from './medicaid';
import { verified } from './store';

/** What another app can tell these pages: America's answer to who is filing a claim, and to who is applying for Medicaid. */
export function openLink({ path, params }: AppLink, from: From) {
  if (from !== 'america') return;
  if (path === 'verified') verified(params);
  else if (path === 'applied') applied(params);
  else if (path === 'form-sent') void take('utah', params.parcel ?? '', unb64u(ANSWERS_KEY));
  else if (path === 'desk') openDesk(params.parcels ?? '');
}
