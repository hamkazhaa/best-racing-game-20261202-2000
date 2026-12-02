// Rival brains: each AI steers toward a point on the racing line ahead of
// it, brakes for the bend it can see coming, and races with its driver's
// personality — top speed, how late it brakes, how close it holds the line,
// how hard it fights, and how much a dust storm rattles it. A little
// rubber-banding keeps the field close for a whole race without ever
// handing the player a free win.
import { RACE, TRACK } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Target speed at a sample, from the curvature the car will meet there. */
function cornerSpeed(track, index, ahead, top) {
  let worst = 0;
  for (let k = 0; k < ahead; k += 4) {
    const i = (index + k) % track.samples;
    const c = Math.abs(track.curve[i]);
    if (c > worst) worst = c;
  }
  // Grip-limited: v = sqrt(lateral grip / curvature). A gentle bend stays
  // flat out; a hairpin needs ~340.
  if (worst <= 0.0004) return top;
  return clamp(Math.sqrt(900 / worst), 190, top);
}

export function createAi(track, random) {
  // One slowly-wandering offset per car, so rivals do not stack on the line.
  const wander = new Map();

  function drive(car, cars, dt) {
    const style = car.driver;
    if (!wander.has(car)) wander.set(car, { phase: random() * Math.PI * 2, amp: 26 });
    const w = wander.get(car);
    w.phase += dt * 0.35;

    const speed = Math.abs(car.speed);
    const look = Math.floor(clamp(14 + speed * 0.055, 14, 62));
    const targetIdx = (car.index + look) % track.samples;
    const tp = track.lineAt(targetIdx);

    // Lateral offset: personality discipline + a slow weave + a storm wobble.
    const storm = 1 - 0.3 * (1 - style.dustNerve);
    let offset = (1 - style.discipline) * Math.sin(w.phase) * w.amp;
    if (car.boost > 0) offset *= 0.5;
    const nx = Math.cos(track.headingAt(targetIdx) + Math.PI / 2);
    const ny = Math.sin(track.headingAt(targetIdx) + Math.PI / 2);
    const tx = tp[0] + nx * offset;
    const ty = tp[1] + ny * offset;

    // Steer toward the target point.
    const dx = tx - car.x;
    const dy = ty - car.y;
    const want = Math.atan2(dy, dx);
    let diff = want - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    let steer = clamp(diff * 2.4, -1, 1);

    // Avoid the car ahead: ease off the line when closing fast on a car
    // just in front on the same stretch of track.
    const ahead = nearestAhead(car, cars);
    if (ahead && ahead.gap < 70 && ahead.closing) {
      steer += ahead.side * 0.55;
      steer = clamp(steer, -1, 1);
    }

    // Speed: brake late for the corner ahead, by personality.
    const brakeLook = Math.floor(look * (0.55 + style.brakeLate * 0.6));
    let top = RACE.topSpeed * style.topSpeed;
    const target = cornerSpeed(track, (car.index + brakeLook) % track.samples, 26, top);
    // Rubber band: a rival far behind the player finds a little extra pace,
    // one far ahead loses a little — the field stays close for three laps.
    const gap = cars[0].progress - car.progress;
    const band = clamp(gap / 2600, -0.05, 0.06);
    const wantSpeed = Math.min(top * (1 + band), target) * storm;
    let throttle = 1;
    if (speed > wantSpeed + 12) throttle = speed > wantSpeed + 90 ? -1 : -0.35;
    else if (car.speed < -4) throttle = 1;
    // A wild driver sometimes brakes too late and runs wide in a storm.
    if (style.dustNerve < 0.7 && Math.abs(track.curve[car.index]) > 0.006 && random() < 0.002) {
      throttle = -1;
    }
    return { throttle, steer };
  }

  /** The nearest car ahead of `car` on the same stretch of track. */
  function nearestAhead(car, cars) {
    let best = null;
    for (const other of cars) {
      if (other === car) continue;
      const gap = other.progress - car.progress;
      if (gap > 0 && gap < 260 && (!best || gap < best.gap)) {
        const side = track.lateral(other.x, other.y, other.index) >= 0 ? 1 : -1;
        best = { gap, closing: car.speed > other.speed + 30, side };
      }
    }
    return best;
  }

  return { drive };
}

/**
 * The player's autopilot, used by the screenshot scenes and by nobody else:
 * full throttle, brake for the bend ahead, steer at the racing line. It is
 * deliberately beatable — it is a camera operator, not a racer.
 */
export function autopilot(track, car, dt) {
  const speed = Math.abs(car.speed);
  const look = Math.floor(Math.max(16, Math.min(58, 16 + speed * 0.05)));
  const targetIdx = (car.index + look) % track.samples;
  const tp = track.lineAt(targetIdx);
  const dx = tp[0] - car.x;
  const dy = tp[1] - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.6));
  let worst = 0;
  for (let k = 0; k < 30; k += 3) {
    const c = Math.abs(track.curve[(car.index + k) % track.samples]);
    if (c > worst) worst = c;
  }
  const wantSpeed = worst <= 0.0004 ? RACE.topSpeed : Math.max(190, Math.min(RACE.topSpeed, Math.sqrt(900 / worst)));
  const throttle = speed > wantSpeed + 10 ? -1 : 1;
  return { throttle, steer };
}
