export type Pose = { count: number; yaw: number; roll: number; pitch: number; width: number; x: number; y: number };

export type Ask = 'left' | 'right' | 'straight';

export const ASKS: Record<Ask, string> = { left: 'Turn your head to the left', right: 'Turn your head to the right', straight: 'Look straight ahead' };

export const PROVIDER = 'head-turn-v1';

const TURN = 18;
const LEVEL = 8;
const PATIENCE_MS = 8000;

export function plan(random: () => number = Math.random): Ask[] {
  const turn = (): Ask => (random() < 0.5 ? 'left' : 'right');
  const first = turn();
  const second = turn();
  return random() < 0.5 ? [first, second, 'straight'] : [first, 'straight', second, 'straight'];
}

export function framed(pose: Pose): boolean {
  return pose.count === 1 && pose.width >= 0.3 && Math.abs(pose.roll) < 20 && Math.abs(pose.x - 0.5) < 0.2 && Math.abs(pose.y - 0.5) < 0.25;
}

export function meets(ask: Ask, pose: Pose): boolean {
  if (pose.count !== 1 || pose.width < 0.2) return false;
  if (ask === 'left') return pose.yaw <= -TURN;
  if (ask === 'right') return pose.yaw >= TURN;
  return framed(pose) && Math.abs(pose.yaw) < LEVEL && Math.abs(pose.pitch) < 15;
}

export type Step = { ask: Ask; shown_ms: number; met_ms: number; yaw: number };

export type Transcript = { provider: typeof PROVIDER; started: string; steps: Step[] };

export type Progress = { ask: Ask | null; done: boolean; failed: boolean };

export function challenge(asks: Ask[], startedAt: number) {
  const steps: Step[] = [];
  let shown = startedAt;
  return {
    asks,
    see(pose: Pose, at: number): Progress {
      const ask = asks[steps.length];
      if (!ask) return { ask: null, done: true, failed: false };
      if (pose.count > 1 || at - shown > PATIENCE_MS) return { ask, done: false, failed: true };
      if (!meets(ask, pose)) return { ask, done: false, failed: false };
      steps.push({ ask, shown_ms: shown - startedAt, met_ms: at - startedAt, yaw: Math.round(pose.yaw) });
      shown = at;
      const next = asks[steps.length] ?? null;
      return { ask: next, done: next === null, failed: false };
    },
    transcript: (): Transcript => ({ provider: PROVIDER, started: new Date(startedAt).toISOString(), steps: [...steps] }),
  };
}
