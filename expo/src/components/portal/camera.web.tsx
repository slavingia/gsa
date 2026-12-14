import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { Selfie } from '../marks';
import type { CameraProps } from './camera';

const frame: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' };

function stop(video: HTMLVideoElement) {
  const stream = video.srcObject as MediaStream | null;
  video.srcObject = null;
  stream?.getTracks().forEach((track) => track.stop());
}

export function Camera({ capture, onReady }: CameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const preview = video.current;
    const still = canvas.current;
    if (!preview || !still) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const release = () => {
      active = false;
      clearTimeout(timeout);
      stop(preview);
      still.width = still.height = 0;
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', unavailable);
    };
    function unavailable() {
      if (!active) return;
      release();
      setFallback(true);
      onReady();
    }
    function hide() {
      if (document.hidden) unavailable();
    }
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia || document.hidden) return unavailable();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'user' }, width: { ideal: 480 }, height: { ideal: 640 } },
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        preview.srcObject = stream;
        stream.getVideoTracks()[0]?.addEventListener('ended', unavailable, { once: true });
        timeout = setTimeout(unavailable, 3000);
        await preview.play();
        if (active && preview.videoWidth && preview.videoHeight) {
          clearTimeout(timeout);
          onReady();
        }
      } catch {
        unavailable();
      }
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', unavailable);
    open();
    return release;
  }, [onReady]);

  useEffect(() => {
    if (!capture || fallback) return;
    const preview = video.current;
    const still = canvas.current;
    if (!preview || !still) return;
    try {
      const context = still.getContext('2d');
      if (!context || !preview.videoWidth) throw new Error();
      still.width = Math.min(preview.videoWidth, 360);
      still.height = Math.round(still.width * preview.videoHeight / preview.videoWidth);
      context.drawImage(preview, 0, 0, still.width, still.height);
    } catch {
      setFallback(true);
    } finally {
      stop(preview);
    }
  }, [capture, fallback]);

  if (fallback) return <Selfie />;
  return (
    <>
      <video aria-hidden ref={video} style={{ ...frame, visibility: capture ? 'hidden' : 'visible' }} autoPlay playsInline muted />
      <canvas aria-hidden ref={canvas} style={{ ...frame, visibility: capture ? 'visible' : 'hidden' }} />
    </>
  );
}
