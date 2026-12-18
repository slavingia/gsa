// Reads a QR code with the camera in a browser. Frames are looked at on this page and never leave it, and only a
// code that starts the right way is reported. A browser gives a page the camera only over HTTPS or on localhost.
import jsQR from 'jsqr';
import { useEffect, useEffectEvent, useRef } from 'react';

export const canScan = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

type Props = { starts: string; height: number; onRead: (text: string) => void; onBlocked: () => void };

export function CodeScanner({ starts, height, onRead, onBlocked }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const read = useEffectEvent(onRead);
  const blocked = useEffectEvent(onBlocked);
  useEffect(() => {
    let live = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const canvas = document.createElement('canvas');
    const look = () => {
      const view = video.current;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!view?.videoWidth || !context) return;
      canvas.width = view.videoWidth;
      canvas.height = view.videoHeight;
      context.drawImage(view, 0, 0);
      const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      if (!found?.data.startsWith(starts)) return;
      clearInterval(timer);
      read(found.data);
    };
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then((opened) => {
        if (!live || !video.current) return opened.getTracks().forEach((track) => track.stop());
        stream = opened;
        video.current.srcObject = opened;
        video.current.play().catch(() => {});
        timer = setInterval(look, 250);
      })
      .catch(() => live && blocked());
    return () => {
      live = false;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [starts]);
  return <video ref={video} muted playsInline aria-label="Camera" style={{ display: 'block', width: '100%', height, objectFit: 'cover', backgroundColor: '#0B1220', borderRadius: 12 }} />;
}
