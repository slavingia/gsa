import { on } from '../../flags';
import { pages, wire } from '../session';
import { formsClient } from './client';
import { mine } from './mine';
import { papers, secrets } from './store';

/** The Forms client for this build's server, or null with the flag off or no server set. */
export const forms = on('hostedForms') && pages && wire ? formsClient(pages.origin, wire) : null;

export const kept = mine(secrets, papers);
