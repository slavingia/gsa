import { DISTANCE, flip } from './marks';

export { CLOSE_MS, flip, OPEN_MS, travel } from './marks';

export function edge(ms: number) {
  const { angle, spine } = flip(ms);
  const radians = (angle * Math.PI) / 180;
  return spine + Math.cos(radians) / (1 - Math.sin(radians) / DISTANCE);
}
