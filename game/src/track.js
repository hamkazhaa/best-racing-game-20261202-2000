// Copperspine Circuit: one closed loop through the canyon, built from a
// Catmull-Rom spline through sixteen control points. The module samples the
// loop into a fixed table (point, heading, curvature, distance along the
// track) and derives everything the race needs from it: the twelve named
// corners (at the sharpest bends, in lap order), the four boost pads (on
// the straights), the three slick patches, and the glowing racing line.
//
// Nothing here allocates during a race: the tables are built once.
import { CORNERS, TRACK } from './config.js';

/** Control points of the loop, hand-placed for twelve distinct corners. */
const CONTROL = [
  [1780, 420], [2350, 380], [2620, 300], [2900, 520], [3220, 900], [3080, 1320],
  [3300, 1750], [2950, 2050], [2380, 1960], [2150, 2120], [1980, 2180], [1450, 2050],
  [1080, 1750], [780, 1450], [620, 1050], [900, 700], [1250, 480],
  [1560, 560],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function createTrack() {
  const n = TRACK.samples;
  const pts = [];
  const count = CONTROL.length;
  // Scale the loop about its centroid so a lap takes ~24 s at race pace.
  const cx = CONTROL.reduce((a, p) => a + p[0], 0) / count;
  const cy = CONTROL.reduce((a, p) => a + p[1], 0) / count;
  const SCALE = 1.35;
  for (let i = 0; i < n; i += 1) {
    const u = (i / n) * count;
    const seg = Math.floor(u) % count;
    const t = u - Math.floor(u);
    const p0 = CONTROL[(seg - 1 + count) % count];
    const p1 = CONTROL[seg];
    const p2 = CONTROL[(seg + 1) % count];
    const p3 = CONTROL[(seg + 2) % count];
    const p = catmullRom(p0, p1, p2, p3, t);
    pts.push([cx + (p[0] - cx) * SCALE, cy + (p[1] - cy) * SCALE]);
  }
  // Distance along the loop, heading and curvature per sample.
  const s = new Float64Array(n + 1);
  const heading = new Float64Array(n);
  const curve = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    s[i + 1] = s[i] + dist(a, b);
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  const length = s[n];
  for (let i = 0; i < n; i += 1) {
    let d = heading[(i + 1) % n] - heading[(i - 1 + n) % n];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve[i] = d / (2 * (length / n));
  }
  const total = length;

  /** Racing line: the centreline pulled toward the inside of each bend. */
  const line = [];
  for (let i = 0; i < n; i += 1) {
    const k = curve[i];
    const shift = Math.max(-34, Math.min(34, -k * 9000));
    const nx = Math.cos(heading[i] + Math.PI / 2);
    const ny = Math.sin(heading[i] + Math.PI / 2);
    line.push([pts[i][0] + nx * shift, pts[i][1] + ny * shift]);
  }

  // Twelve corners: the peak of each distinct bend cluster (samples where
  // the track bends hard, grouped into runs), in lap order. Clusters keep
  // two names from landing on the same hairpin.
  const clusters = [];
  {
    const TH = 0.002;
    // Start the pass on a straight, so no cluster wraps the 0 boundary.
    let start = 0;
    for (let i = 0; i < n; i += 1) {
      if (Math.abs(curve[i]) <= TH) { start = i; break; }
    }
    let run = [];
    const flush = () => {
      if (run.length === 0) return;
      let peak = run[0];
      for (const i of run) if (Math.abs(curve[i]) > Math.abs(curve[peak])) peak = i;
      clusters.push(peak);
      run = [];
    };
    for (let k = 0; k < n; k += 1) {
      const idx = (start + k) % n;
      if (Math.abs(curve[idx]) > TH) {
        if (run.length > 0 && idx !== (run[run.length - 1] + 1) % n) flush();
        run.push(idx);
      } else flush();
    }
    flush();
  }
  // If the track bends in fewer than twelve places, fill the rest with the
  // sharpest samples at least 40 apart from every corner already chosen.
  const chosen = [...clusters];
  if (chosen.length < 12) {
    const order = [...Array(n).keys()].sort((a, b) => Math.abs(curve[b]) - Math.abs(curve[a]));
    for (const idx of order) {
      if (chosen.length >= 12) break;
      if (chosen.every((c) => Math.min(Math.abs(c - idx), n - Math.abs(c - idx)) > 40)) chosen.push(idx);
    }
  }
  chosen.sort((a, b) => a - b);
  const corners = chosen.map((idx, i) => ({
    name: CORNERS[i],
    index: idx,
    s: s[idx],
    x: pts[idx][0],
    y: pts[idx][1],
    sharpness: Math.abs(curve[idx]),
  }));

  // Boost pads: four spots where the track is straightest (low |curvature|),
  // spread around the loop, each a short strip on the centreline.
  const straight = [...Array(n).keys()]
    .filter((i) => Math.abs(curve[i]) < 0.00012)
    .sort((a, b) => a - b);
  const boostAt = [0.16, 0.42, 0.66, 0.88].map((f) => {
    const want = Math.floor(f * n);
    let best = straight[0];
    let bestD = Infinity;
    for (const i of straight) {
      const d = Math.min(Math.abs(i - want), n - Math.abs(i - want));
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  });
  const boosts = boostAt.map((idx) => ({ index: idx, s: s[idx], x: pts[idx][0], y: pts[idx][1], heading: heading[idx] }));

  // Slick patches: three spots just after sharp corners (oil on the exit).
  const slickAt = [corners[2], corners[5], corners[8]].map((c) => (c.index + 14) % n);
  const slicks = slickAt.map((idx) => ({ index: idx, s: s[idx], x: pts[idx][0], y: pts[idx][1], heading: heading[idx] }));

  /** Nearest sample to a point, searched around a previous index (amortised O(1)). */
  function nearest(x, y, hint) {
    let best = hint;
    let bestD = Infinity;
    for (let k = -48; k <= 48; k += 1) {
      const i = (hint + k + n) % n;
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /** Signed distance from the centreline (positive = left of travel). */
  function lateral(x, y, index) {
    const dx = x - pts[index][0];
    const dy = y - pts[index][1];
    const nx = Math.cos(heading[index] + Math.PI / 2);
    const ny = Math.sin(heading[index] + Math.PI / 2);
    return dx * nx + dy * ny;
  }

  /** The corner a car is nearest to, for the HUD corner callout. */
  function cornerNear(index) {
    let best = null;
    let bestD = Infinity;
    for (const c of corners) {
      const d = Math.min(Math.abs(c.index - index), n - Math.abs(c.index - index));
      if (d < bestD) { bestD = d; best = c; }
    }
    return bestD < 26 ? best : null;
  }

  return {
    points: pts,
    line,
    s,
    heading,
    curve,
    length: total,
    samples: n,
    corners,
    boosts,
    slicks,
    startIndex: 0,
    nearest,
    lateral,
    cornerNear,
    pointAt(index) { return pts[((index % n) + n) % n]; },
    headingAt(index) { return heading[((index % n) + n) % n]; },
    lineAt(index) { return line[((index % n) + n) % n]; },
  };
}
