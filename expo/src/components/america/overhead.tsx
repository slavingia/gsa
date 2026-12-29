// What crosses Home's sky once the sun is down, each behind a flag of its own (Sahil, 2026-12-29: “Add starship
// launch at dusk. Make satellites go up not down too at night they’re human made, maybe have shooting stars too every
// once in a while”). What people made goes up: a rocket at dusk and, after dark, a line of satellites that climbs.
// The one thing that comes down is a shooting star. All of it is small, faint and rare, passes behind everything on
// the screen, and is nobody's mark. `Screen` draws this on Home's night sky and nowhere else, and not at all with
// Reduce Motion.
import { FIRST as LIFTS, SHOW } from '../../launch';
import { useFeature } from '../../store';

import { Launch } from './launch';
import { Satellites } from './satellites';
import { ShootingStars } from './shooting';
import { useDark } from './sky';

/** How long after a launch's trail has gone the first line of satellites comes, in milliseconds. */
const AFTER = 4000;

/** `floor` is where the open sky ends on the screen, at the top of the line to ask on, and `top` is the top of its safe area. */
export function Overhead({ width, floor, top }: { width: number; floor: number; top: number }) {
  const passes = useFeature('satellites');
  const launch = useFeature('launch');
  const stars = useFeature('shootingStars');
  // The look is dark from sunset to sunrise. Within it there is dusk, the dark of the night and first light.
  const part = useDark();
  const dusk = part === 'dusk';
  return (
    <>
      {launch ? <Launch width={width} floor={floor} on={dusk} /> : null}
      {/* At dusk the sky is the launch's first. The satellites wait until its trail has gone. */}
      {passes ? <Satellites width={width} floor={floor} wait={launch && dusk ? LIFTS + SHOW + AFTER : undefined} /> : null}
      {stars ? <ShootingStars width={width} floor={floor} top={top} on={part === 'night'} /> : null}
    </>
  );
}
