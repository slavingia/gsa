import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { beginErrand, clearQuestions, receiveQuestions, useFeature, useWallet } from '../../src/store';
import { available } from '../../src/verifier/channel';
import { askFailure, readAsk, readPoster, Scanner, useExpiry } from '../../src/verifier/code';
import type { Request } from '../../src/verifier/questions';

/**
 * The camera that reads a code someone shows: a request to answer, or a code that says what to bring. It opens from
 * the code button at the top right of Wallet (Sahil, 2026-12-29: “QR code top right, scans, sees what they’ll send”)
 * and from the round button beside the line to ask on, on Home. Both are the same camera. A request that is already
 * waiting for an answer opens instead of the camera.
 */
export function useScan() {
  const { incoming } = useWallet();
  const asking = useFeature('verifySomeone');
  const proofs = useFeature('yourProofs');
  const pending = incoming?.request;
  const [scanning, setScanning] = useState(false);
  const accept = useCallback((request: Request) => {
    if (!receiveQuestions(request)) return false;
    setScanning(false);
    router.push('/answer');
    return true;
  }, []);
  const read = useMemo(() => readAsk(accept), [accept]);
  const poster = useMemo(() => readPoster((need) => { setScanning(false); beginErrand(need); router.push('/checklist'); }), []);
  const expire = useCallback(() => {
    if (pending) clearQuestions(pending);
  }, [pending]);
  useExpiry(pending?.expires, expire);
  const show = useCallback(() => {
    setScanning(false);
    router.push('/show');
  }, []);
  return {
    /** Whether this phone can scan at all: one of the ideas that use it is on. */
    can: available && (asking || proofs),
    pending,
    label: pending ? 'Review request' : 'Scan a code',
    open: () => pending ? router.push('/answer') : setScanning(true),
    overlay: scanning
      ? <Scanner side="request" title="Scan a code" failure={askFailure} read={read} link={poster} cancel={() => setScanning(false)} more={{ label: 'Show an ID', onPress: show }} />
      : null,
  };
}
