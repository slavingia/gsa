import { useEffect, useState } from 'react';

import { on } from '../../flags';
import { pages, wire } from '../session';
import { agentClient, type Agent } from './client';

/** The agent client for this build's server, or null with the flag off or no server set. */
export const agents = on('verifierAgent') && pages && wire ? agentClient(pages.origin, wire) : null;

/** Whether the person signed in is an active agent. Asked again each time the account page shows. */
export function useAgent(signedIn: boolean, turn: number): Agent | null {
  const [agent, setAgent] = useState<Agent | null>(null);
  useEffect(() => {
    if (!agents || !signedIn) return;
    let live = true;
    agents.me().then((found) => live && setAgent(found), () => live && setAgent(null));
    return () => {
      live = false;
    };
  }, [signedIn, turn]);
  return signedIn ? agent : null;
}
