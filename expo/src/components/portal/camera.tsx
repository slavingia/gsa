import { useEffect } from 'react';

import { Selfie } from '../marks';

export type CameraProps = { capture: boolean; onReady: () => void };

export function Camera({ onReady }: CameraProps) {
  useEffect(() => onReady(), [onReady]);
  return <Selfie />;
}
