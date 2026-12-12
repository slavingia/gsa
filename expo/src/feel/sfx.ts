// The interface sounds. All of them are synthesized by scripts/make_sfx.py.
export const SFX = {
  tap: require('../../assets/sfx/tap.wav'),
  back: require('../../assets/sfx/back.wav'),
  select: require('../../assets/sfx/select.wav'),
  toggleOn: require('../../assets/sfx/toggleOn.wav'),
  toggleOff: require('../../assets/sfx/toggleOff.wav'),
  tick: require('../../assets/sfx/tick.wav'),
  cardOut: require('../../assets/sfx/cardOut.wav'),
  cardIn: require('../../assets/sfx/cardIn.wav'),
  stamp: require('../../assets/sfx/stamp.wav'),
  success: require('../../assets/sfx/success.wav'),
  send: require('../../assets/sfx/send.wav'),
  end: require('../../assets/sfx/end.wav'),
  nope: require('../../assets/sfx/nope.wav'),
} as const;

export type Sfx = keyof typeof SFX;
