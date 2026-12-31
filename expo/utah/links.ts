import type { AppLink, From } from '../src/apps/phone';
import { openDesk } from './desk';
import { applied } from './medicaid';
import { verified } from './store';

/** What another app can tell these pages: America's answer to who is filing a claim, and to who is applying for Medicaid. */
export function openLink({ path, params }: AppLink, from: From) {
  if (from !== 'america') return;
  if (path === 'verified') verified(params);
  else if (path === 'applied') applied(params);
  else if (path === 'desk') openDesk(params.parcels ?? '');
}
