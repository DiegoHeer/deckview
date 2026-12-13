export type Point = { x: number; y: number };

const STEP_MS = 16;
const SETTLE_MS = 140;

const minJerk = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const range = (rng: () => number, min: number, max: number) =>
  min + rng() * (max - min);

function bezier(a: Point, c1: Point, c2: Point, b: Point, t: number): Point {
  const u = 1 - t;
  const at = (k: "x" | "y") =>
    u * u * u * a[k] +
    3 * u * u * t * c1[k] +
    3 * u * t * t * c2[k] +
    t * t * t * b[k];
  return { x: at("x"), y: at("y") };
}

function sample(ms: number, at: (t: number) => Point): Point[] {
  const steps = Math.max(1, Math.round(ms / STEP_MS));
  return Array.from({ length: steps }, (_, i) => at((i + 1) / steps));
}

/**
 * A hand-like pointer move: a gentle curve, quick start, slow landing, a small
 * overshoot that settles back, and a duration that grows with the distance.
 */
export function planMove(
  from: Point,
  to: Point,
  rng: () => number,
): { points: Point[]; stepMs: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return { points: [to], stepMs: STEP_MS };

  const ms = (260 + 150 * Math.log2(d / 30 + 1)) * range(rng, 0.9, 1.12);
  const side = rng() < 0.7 ? 1 : -1;
  const bend = d * range(rng, 0.08, 0.16) * side;
  const normal = { x: -dy / d, y: dx / d };
  const over = Math.min(10, d * 0.025);
  const past = { x: to.x + (dx / d) * over, y: to.y + (dy / d) * over };
  const control = (share: number, pull: number) => ({
    x: from.x + (past.x - from.x) * share + normal.x * bend * pull,
    y: from.y + (past.y - from.y) * share + normal.y * bend * pull,
  });
  const c1 = control(0.3, 1);
  const c2 = control(0.75, 0.5);

  const reach = sample(ms, (t) => bezier(from, c1, c2, past, minJerk(t)));
  const settle = sample(SETTLE_MS, (t) => {
    const k = easeInOut(t);
    return { x: past.x + (to.x - past.x) * k, y: past.y + (to.y - past.y) * k };
  });
  settle[settle.length - 1] = { ...to };
  return { points: [...reach, ...settle], stepMs: STEP_MS };
}
