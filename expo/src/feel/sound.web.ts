// Sound in the browser, through the Web Audio API.
// Browsers only allow audio after a tap or key press, so the output is opened on the first one.
// The files are decoded ahead of time so that first tap already has its sound.
import { Asset } from 'expo-asset';

import { SFX, type Sfx } from './sfx';

const buffers = new Map<Sfx, AudioBuffer>();
let out: AudioContext | null = null;
let loading = false;

function open() {
  const Ctx: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!out) out = new Ctx();
    if (out.state !== 'running') out.resume().catch(() => {});
  } catch {
    // No audio output available: stay silent.
  }
}

export function loadSounds() {
  if (loading || typeof window === 'undefined') return;
  loading = true;
  const Offline: typeof OfflineAudioContext | undefined = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (Offline) {
    const decoder = new Offline(1, 1, 44100);
    (Object.keys(SFX) as Sfx[]).forEach((name) => {
      fetch(Asset.fromModule(SFX[name]).uri)
        .then((r) => r.arrayBuffer())
        .then((data) => decoder.decodeAudioData(data))
        .then((buffer) => buffers.set(name, buffer))
        .catch(() => {});
    });
  }
  // A mouse button going down counts as well, so the sound of picking a card up is there on the first drag.
  // A finger going down does not: on a touch screen the output opens when the first touch ends.
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) {
    window.addEventListener(event, open, { capture: true, passive: true });
  }
}

export function playSound(name: Sfx) {
  const buffer = buffers.get(name);
  if (!out || out.state !== 'running' || !buffer) return;
  try {
    const source = out.createBufferSource();
    source.buffer = buffer;
    source.connect(out.destination);
    source.start();
  } catch {
    // Never let a sound break an interaction.
  }
}
