// Reads a QR code with the phone's camera. Native builds; see scanner.web.tsx for the browser. What the camera
// reads goes to the caller and nowhere else, and only a code that starts the right way is reported.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';

export const canScan = true;

type Props = { starts: string; height: number; onRead: (text: string) => void; onBlocked: () => void };

export function CodeScanner({ starts, height, onRead, onBlocked }: Props) {
  const [permission, request] = useCameraPermissions();
  const [allowed, setAllowed] = useState(false);
  const done = useRef(false);
  const granted = permission?.granted;
  useEffect(() => {
    if (granted === undefined) return;
    let live = true;
    (granted ? Promise.resolve(true) : request().then((answer) => answer.granted)).then((yes) => {
      if (!live) return;
      if (yes) setAllowed(true);
      else onBlocked();
    });
    return () => {
      live = false;
    };
    // Asks once, when the phone has said whether the camera is already allowed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [granted]);
  if (!allowed) return null;
  return (
    <CameraView
      style={{ height, borderRadius: 12, overflow: 'hidden' }}
      facing="back"
      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={(read) => {
        if (done.current || !read.data?.startsWith(starts)) return;
        done.current = true;
        onRead(read.data);
      }}
    />
  );
}
