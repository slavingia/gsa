export const OPEN_MS = 600;
export const PHONE_MS = 320;
export const LIFT_MS = 160;
export const CLOSE_MS = 400;
export const DISTANCE = 4.5;

export function travel(ms: number, duration: number) {
  'worklet';
  if (ms <= 0) return 0;
  if (ms >= duration) return 1;
  const t = ms / duration;
  const ramp = 0.2;
  const x = Math.min(t, 1 - t);
  const distance = (x < ramp ? (x * x) / (2 * ramp) : x - ramp / 2) / (1 - ramp);
  return t <= 0.5 ? distance : 1 - distance;
}

export function flip(ms: number, closing = false) {
  'worklet';
  const turned = closing ? 1 - travel(ms, CLOSE_MS) : travel(ms, OPEN_MS);
  const angle = 180 * turned;
  const radians = Math.PI * turned;
  const depth = turned === 1 ? 0 : Math.sin(radians);
  const reach = Math.cos(radians);
  const magnification = DISTANCE / (DISTANCE - depth);
  const edge = 0.75 * reach - 0.25;
  const offset = reach * magnification;
  return { angle, spine: edge - offset, offset, depth, magnification };
}
