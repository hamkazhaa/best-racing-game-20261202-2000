// Dust storms: the weather of Copperspine GP. A storm rolls in on a fixed
// cycle, ramps up over two seconds, and while it blows the track outside
// the glowing racing line is buried in dust. The module owns the storm
// clock and the drifting dust motes the renderer draws over the world.
import { RACE } from './config.js';

export function createWeather(random) {
  const MOTES = 130;
  const motes = [];
  for (let i = 0; i < MOTES; i += 1) {
    motes.push({
      x: random() * 4000,
      y: random() * 2700,
      r: 30 + random() * 90,
      vx: 60 + random() * 120,
      vy: (random() - 0.5) * 40,
      a: 0.05 + random() * 0.1,
    });
  }

  /** Storm strength 0..1 at race time `t` (same cycle the race uses). */
  function strengthAt(t) {
    const cycle = RACE.stormCalm + RACE.stormLength;
    const phase = t % cycle;
    if (phase < RACE.stormCalm) return 0;
    return Math.min(1, (phase - RACE.stormCalm) / RACE.stormRamp, (cycle - phase) / RACE.stormRamp);
  }

  function step(dt, strength) {
    const wind = 1 + strength * 2.2;
    for (const m of motes) {
      m.x += m.vx * wind * dt;
      m.y += m.vy * wind * dt;
      if (m.x > 4100) { m.x = -100; m.y = random() * 2700; }
      if (m.y < -100) m.y = 2800;
      if (m.y > 2800) m.y = -100;
    }
  }

  return { motes, strengthAt, step };
}
