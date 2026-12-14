// Scans the PDF417 barcode on the back of a license with the phone's camera. Native builds only: see camera.web.tsx
// for the browser. What the camera reads goes to the caller and nowhere else.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';

/** A native build has a camera to ask for. A simulator says yes too and shows a black preview. */
export const hasCamera = true;

/** Whether the camera may be used, and a way to ask. */
export function useCamera(): { allowed: boolean | null; ask: () => Promise<boolean> } {
  const [permission, request] = useCameraPermissions();
  return {
    allowed: permission ? permission.granted : null,
    ask: async () => (permission?.granted ? true : (await request()).granted),
  };
}

/** The camera, looking only for PDF417. It reports the first barcode it reads once, then stays quiet. */
export function Scanner({ onRead }: { onRead: (text: string) => void }) {
  const done = useRef(false);
  return (
    <CameraView
      style={{ height: 220 }}
      facing="back"
      barcodeScannerSettings={{ barcodeTypes: ['pdf417'] }}
      onBarcodeScanned={(r) => {
        if (done.current || !r.data) return;
        done.current = true;
        onRead(r.data);
      }}
    />
  );
}
