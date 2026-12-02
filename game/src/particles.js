// Particles and skid marks: dust kicked up behind the cars, boost flames,
// wall sparks and the dark arcs a sliding car leaves on the asphalt. One
// fixed pool, no allocation during a race; old marks fade out.
export function createParticles(random) {
  const MAX = 420;
  const parts = [];
  for (let i = 0; i < MAX; i += 1) {
    parts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 4, kind: 0, color: '#d9a05f' });
  }
  const marks = [];
  for (let i = 0; i < 240; i += 1) {
    marks.push({ active: false, x1: 0, y1: 0, x2: 0, y2: 0, life: 0 });
  }
  let markCursor = 0;

  function spawn(kind, x, y, vx, vy, life, size, color) {
    for (let i = 0; i < MAX; i += 1) {
      const p = parts[i];
      if (p.active) continue;
      p.active = true;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.max = life;
      p.size = size;
      p.color = color;
      return;
    }
  }

  /** Dust behind a car: heavier off the asphalt, heavier in a storm. */
  function dust(car, amount, storm) {
    const bx = car.x - Math.cos(car.angle) * 24;
    const by = car.y - Math.sin(car.angle) * 24;
    const n = car.offTrack ? amount * 2 : amount;
    for (let i = 0; i < n; i += 1) {
      spawn(
        0,
        bx + (random() - 0.5) * 26,
        by + (random() - 0.5) * 26,
        (random() - 0.5) * 40 - Math.cos(car.angle) * car.speed * 0.12,
        (random() - 0.5) * 40 - Math.sin(car.angle) * car.speed * 0.12,
        0.7 + random() * 0.8,
        (6 + random() * 10) * (storm ? 1.4 : 1),
        '#d9a05f',
      );
    }
  }

  function boostFlame(car) {
    const bx = car.x - Math.cos(car.angle) * 26;
    const by = car.y - Math.sin(car.angle) * 26;
    for (let i = 0; i < 3; i += 1) {
      spawn(
        1,
        bx + (random() - 0.5) * 10,
        by + (random() - 0.5) * 10,
        -Math.cos(car.angle) * 260 + (random() - 0.5) * 60,
        -Math.sin(car.angle) * 260 + (random() - 0.5) * 60,
        0.22 + random() * 0.14,
        5 + random() * 6,
        random() < 0.5 ? '#37e6a0' : '#ffd76a',
      );
    }
  }

  function sparks(car) {
    const nx = Math.cos(car.angle + Math.PI / 2);
    const ny = Math.sin(car.angle + Math.PI / 2);
    for (let i = 0; i < 4; i += 1) {
      spawn(
        2,
        car.x + nx * 14 + (random() - 0.5) * 8,
        car.y + ny * 14 + (random() - 0.5) * 8,
        nx * (60 + random() * 120),
        ny * (60 + random() * 120),
        0.3 + random() * 0.25,
        2 + random() * 2,
        '#ffd76a',
      );
    }
  }

  /** A skid mark segment between the car's rear wheels, this frame to last. */
  function skid(car, px, py) {
    const m = marks[markCursor];
    markCursor = (markCursor + 1) % marks.length;
    m.active = true;
    m.x1 = px;
    m.y1 = py;
    m.x2 = car.x;
    m.y2 = car.y;
    m.life = 5;
  }

  function step(dt) {
    for (let i = 0; i < MAX; i += 1) {
      const p = parts[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      if (p.kind === 0) p.size += 14 * dt;
    }
    for (let i = 0; i < marks.length; i += 1) {
      const m = marks[i];
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) m.active = false;
    }
  }

  return { parts, marks, dust, boostFlame, sparks, skid, step };
}
