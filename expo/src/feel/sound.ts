// Sound on iOS and Android, through expo-audio. The web build uses sound.web.ts instead.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { SFX, type Sfx } from './sfx';

const players = new Map<Sfx, AudioPlayer>();

/** Loads every effect once. They stay silent when the phone is on silent, and never interrupt other audio. */
export function loadSounds() {
  if (players.size) return;
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  (Object.keys(SFX) as Sfx[]).forEach((name) => {
    try {
      players.set(name, createAudioPlayer(SFX[name]));
    } catch {
      // A sound that fails to load is skipped; the app works without it.
    }
  });
}

export function playSound(name: Sfx) {
  const player = players.get(name);
  if (!player) return;
  try {
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Never let a sound break an interaction.
  }
}
