import { useSky } from '../components/america/sky';
import { usePersona, useWallet } from '../store';
import { greeting } from '../sun';

/**
 * Home's greeting and the sky it stands on: Hello to someone new, Welcome back to someone returning, then by the
 * hour. The opening asks too, because its words travel to Home's and turn into them.
 */
export function useGreeting() {
  const { proof, back } = useWallet();
  const { first } = usePersona();
  const { at, sky } = useSky();
  const [lead, name] = greeting(at, first, back ? 'back' : proof === 'preset' ? 'again' : 'first');
  return { lead, name, sky };
}
