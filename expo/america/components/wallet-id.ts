import type { End } from '../../src/components/connect';
import { usePersona } from '../../src/store';

/** The ID a phone’s wallet holds, in the words its screens use: Utah’s digital identity, a state’s mobile license, or one made from a passport. */
export function useWalletId() {
  const { walletId, license } = usePersona();
  const { state } = license;
  if (walletId === 'state') return {
    kind: 'state' as const, end: 'utahId' as End, code: 'UT', from: state, yours: 'your Utah ID', name: 'Utah ID', about: 'Utah’s state-endorsed digital identity', signer: 'Utah’s',
  };
  // A DMV’s license is drawn as the state’s letters, not the DMV’s mark. California is the one state a sample person has one from.
  if (walletId === 'license') return {
    kind: 'license' as const, end: { letters: 'CA' } as End, code: 'CA', from: 'the DMV', yours: `your ${state} license`, name: `${state} license`, about: `Mobile driver’s license from the ${state} DMV`, signer: 'the DMV’s',
  };
  return { kind: 'passport' as const, end: 'walletId' as End, code: '', from: 'your wallet', yours: 'the ID from your wallet', name: 'Digital ID', about: 'Made from your U.S. passport', signer: 'the wallet’s' };
}
