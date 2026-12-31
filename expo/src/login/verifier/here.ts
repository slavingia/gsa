import { useEffect, useState } from 'react';

import { on } from '../../flags';
import { managedDevice } from '../device';
import { pages, wire } from '../session';
import { agentClient, type Standing } from './client';

/** The agent client for this build's server, or null with the flag off or no server set. */
export const agents = on('verifierAgent') && pages && wire ? agentClient(pages.origin, wire, managedDevice) : null;

const NOBODY: Standing = { agent: null, lapse: null };

/** Whether the person signed in is an active agent, or was one until something lapsed. Asked again each time the account page shows. */
export function useAgent(signedIn: boolean, turn: number): Standing {
  const [agent, setAgent] = useState<Standing>(NOBODY);
  useEffect(() => {
    if (!agents || !signedIn) return;
    let live = true;
    agents.me().then((found) => live && setAgent(found), () => live && setAgent(NOBODY));
    return () => {
      live = false;
    };
  }, [signedIn, turn]);
  return signedIn ? agent : NOBODY;
}
