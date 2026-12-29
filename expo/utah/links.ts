import type { AppLink, From } from '../src/apps/phone';
import { verified } from './store';

/** The one thing another app can tell this page: America's answer to who is filing. */
export function openLink({ path, params }: AppLink, from: From) {
  if (path === 'verified' && from === 'america') verified(params);
}
