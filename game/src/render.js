// Drawing only: the world state and the current screen in, pixels out. The
// camera follows the player car; the HUD is drawn in screen space, broadcast
// style: big position, lap and speed, a minimap, gaps, best lap and the
// corner callout. The dust storm is drawn last so the glowing racing line
// can shine through it — that is the game's one idea, and it must read in
// a single screenshot.
import { CAR, FONT, FONT_BOLD, PALETTE, RACE, TRACK } from './config.js';
import { kmh } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

function fmtGap(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--';
  const sign = seconds >= 0 ? '+' : '-';
  return `${sign}${Math.abs(seconds).toFixed(2)}s`;
}

export function createRenderer(canvas, track, random, assets) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 0.75, cx: 0, cy: 0, w: 1280, h: 720, ratio: 1 };
  let groundPattern = null;
  if (assets.ground) {
    assets.ground.addEventListener('load', () => {
      try { groundPattern = ctx.createPattern(assets.ground, 'repeat'); } catch { groundPattern = null; }
    });
    if (assets.ground.complete && assets.ground.naturalWidth > 0) {
      try { groundPattern = ctx.createPattern(assets.ground, 'repeat'); } catch { groundPattern = null; }
    }
  }

  // Canyon dressing: mesas, rocks and cacti, placed once from the seed,
  // kept clear of the asphalt. Culled to the camera view when drawn.
  const decor = [];
  {
    for (let i = 0; i < 170; i += 1) {
      const x = 120 + random() * 3760;
      const y = 120 + random() * 2460;
      let best = Infinity;
      let bestIdx = 0;
      for (let k = 0; k < track.samples; k += 12) {
        const p = track.points[k];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < best) { best = d; bestIdx = k; }
      }
      const lat = Math.abs(track.lateral(x, y, bestIdx));
      if (lat < 240) continue;
      const roll = random();
      decor.push({
        x, y,
        kind: roll < 0.16 ? 'mesa' : roll < 0.55 ? 'rock' : roll < 0.8 ? 'cactus' : 'shrub',
        size: roll < 0.16 ? 150 + random() * 190 : 14 + random() * 42,
        rot: random() * Math.PI * 2,
      });
    }
  }

  let lastW = 0;
  let lastH = 0;
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    view.ratio = ratio;
    view.w = w;
    view.h = h;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${bold ? FONT_BOLD : FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function tracePath(points, close) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
  }

  function drawGround() {
    const x0 = view.cx - view.w / view.scale / 2 - 40;
    const y0 = view.cy - view.h / view.scale / 2 - 40;
    const w = view.w / view.scale + 80;
    const h = view.h / view.scale + 80;
    if (groundPattern) {
      ctx.fillStyle = groundPattern;
      ctx.fillRect(x0, y0, w, h);
    } else {
      ctx.fillStyle = PALETTE.canyonFloor;
      ctx.fillRect(x0, y0, w, h);
    }
    // Canyon rock tint: darker patches far from the track read as depth.
    ctx.fillStyle = 'rgba(110, 69, 38, 0.35)';
    for (const d of decor) {
      if (d.kind !== 'mesa') continue;
      if (d.x < x0 - 300 || d.x > x0 + w + 300 || d.y < y0 - 300 || d.y > y0 + h + 300) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, d.size, d.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTrack(storm) {
    // Shoulder of loose sand, then the asphalt ribbon, then its edges.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.canyonSand;
    ctx.lineWidth = TRACK.width + TRACK.shoulder * 2;
    tracePath(track.points, true);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width;
    tracePath(track.points, true);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 5;
    tracePath(track.points, true);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width - 10;
    tracePath(track.points, true);
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = PALETTE.asphaltCentre;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    ctx.setLineDash([30, 34]);
    tracePath(track.points, true);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Slick patches: dark oil ellipses on the exits of three corners.
    for (const z of track.slicks) {
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(z.heading);
      ctx.fillStyle = PALETTE.slickOil;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#3d2f6e';
      ctx.beginPath();
      ctx.ellipse(-14, -8, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Boost pads: green chevrons across the asphalt.
    for (const b of track.boosts) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.heading);
      ctx.fillStyle = PALETTE.boostPad;
      for (let k = -1; k <= 1; k += 1) {
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(-34 + k * 0, -58);
        ctx.lineTo(-14, -58);
        ctx.lineTo(6, 0);
        ctx.lineTo(-14, 58);
        ctx.lineTo(-34, 58);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.translate(26, 0);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Racing line: faint always, blazing when the storm blows.
    ctx.strokeStyle = PALETTE.racingLine;
    ctx.globalAlpha = storm > 0.05 ? 0.35 + storm * 0.6 : 0.16;
    ctx.lineWidth = storm > 0.05 ? 7 : 4;
    ctx.shadowColor = PALETTE.racingLine;
    ctx.shadowBlur = storm > 0.05 ? 16 : 0;
    ctx.setLineDash([44, 26]);
    tracePath(track.line, true);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    drawGantry();
    drawCornerBadges();
  }

  function drawGantry() {
    const p = track.points[0];
    const h = track.heading[0];
    const half = TRACK.width / 2 + 26;
    ctx.save();
    // Checkered finish strip across the asphalt.
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    const sq = 11;
    for (let i = -8; i < 8; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#f4f1ea' : '#14101c';
        ctx.fillRect(i * sq, -88 + j * sq, sq, sq);
      }
    }
    // Gantry posts and banner.
    ctx.fillStyle = '#241a33';
    ctx.fillRect(-8, -half - 26, 16, 22);
    ctx.fillRect(-8, half + 4, 16, 22);
    ctx.fillStyle = '#ff7a2f';
    ctx.fillRect(-10, -half - 30, 20, 34);
    ctx.fillRect(-10, half, 20, 34);
    ctx.fillStyle = '#f4f1ea';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(0, -half - 8);
    ctx.rotate(Math.PI / 2);
    ctx.fillText('COPPERSPINE GP', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function drawCornerBadges() {
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    for (let i = 0; i < track.corners.length; i += 1) {
      const c = track.corners[i];
      ctx.fillStyle = 'rgba(20, 12, 30, 0.8)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(String(i + 1), c.x, c.y + 5);
    }
  }

  function drawDecor() {
    const x0 = view.cx - view.w / view.scale / 2 - 60;
    const y0 = view.cy - view.h / view.scale / 2 - 60;
    const x1 = x0 + view.w / view.scale + 120;
    const y1 = y0 + view.h / view.scale + 120;
    for (const d of decor) {
      if (d.x < x0 || d.x > x1 || d.y < y0 || d.y > y1) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.kind === 'mesa') {
        ctx.rotate(d.rot);
        ctx.fillStyle = '#7c4a28';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.size, d.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5d3419';
        ctx.beginPath();
        ctx.ellipse(0, -d.size * 0.08, d.size * 0.72, d.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2703a';
        ctx.beginPath();
        ctx.ellipse(0, -d.size * 0.16, d.size * 0.5, d.size * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'rock') {
        ctx.rotate(d.rot);
        ctx.fillStyle = '#6e4526';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.size, d.size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a5a34';
        ctx.beginPath();
        ctx.ellipse(-d.size * 0.2, -d.size * 0.2, d.size * 0.55, d.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'cactus') {
        ctx.strokeStyle = '#4d7a3a';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, d.size);
        ctx.lineTo(0, -d.size);
        ctx.moveTo(0, -d.size * 0.2);
        ctx.lineTo(-d.size * 0.55, -d.size * 0.1);
        ctx.lineTo(-d.size * 0.55, -d.size * 0.55);
        ctx.moveTo(0, -d.size * 0.45);
        ctx.lineTo(d.size * 0.55, -d.size * 0.35);
        ctx.lineTo(d.size * 0.55, -d.size * 0.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#7a5c2e';
        ctx.beginPath();
        ctx.arc(0, 0, d.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#96702f';
        ctx.beginPath();
        ctx.arc(-d.size * 0.2, -d.size * 0.15, d.size * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawCarShape(car) {
    const shape = car.driver.shape;
    const L = CAR.length;
    const W = CAR.width;
    ctx.fillStyle = car.driver.dark;
    ctx.beginPath();
    ctx.ellipse(2, 3, L * 0.55, W * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    if (shape === 'wedge') {
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L * 0.1, -W / 2);
      ctx.lineTo(-L / 2, -W * 0.42);
      ctx.lineTo(-L / 2, W * 0.42);
      ctx.lineTo(L * 0.1, W / 2);
      ctx.closePath();
    } else if (shape === 'dart') {
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L * 0.22, -W * 0.32);
      ctx.lineTo(-L * 0.3, -W * 0.3);
      ctx.lineTo(-L / 2, 0);
      ctx.lineTo(-L * 0.3, W * 0.3);
      ctx.lineTo(L * 0.22, W * 0.32);
      ctx.closePath();
    } else if (shape === 'boxy') {
      ctx.moveTo(L / 2 - 4, -W / 2);
      ctx.lineTo(L / 2, -W * 0.3);
      ctx.lineTo(L / 2, W * 0.3);
      ctx.lineTo(L / 2 - 4, W / 2);
      ctx.lineTo(-L / 2, W / 2);
      ctx.lineTo(-L / 2, -W / 2);
      ctx.closePath();
    } else {
      ctx.moveTo(L / 2 - 6, -W * 0.42);
      ctx.quadraticCurveTo(L / 2, 0, L / 2 - 6, W * 0.42);
      ctx.lineTo(-L / 2 + 4, W / 2);
      ctx.quadraticCurveTo(-L / 2 - 4, 0, -L / 2 + 4, -W / 2);
      ctx.closePath();
    }
    ctx.fill();
    // Cabin, stripe and rear wing.
    ctx.fillStyle = '#14101c';
    ctx.beginPath();
    ctx.ellipse(-L * 0.05, 0, L * 0.2, W * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.short === 'YOU') {
      ctx.fillStyle = PALETTE.playerStripe;
      ctx.fillRect(-L * 0.28, -3, L * 0.56, 6);
    } else {
      ctx.fillStyle = car.driver.dark;
      ctx.fillRect(-L * 0.3, -2, L * 0.4, 4);
    }
    ctx.fillStyle = car.driver.dark;
    ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath();
    ctx.arc(L / 2 - 3, -W * 0.26, 2.4, 0, Math.PI * 2);
    ctx.arc(L / 2 - 3, W * 0.26, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCars(state, particles) {
    // Skid marks under the cars.
    ctx.strokeStyle = 'rgba(20, 16, 28, 0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of particles.marks) {
      if (!m.active) continue;
      ctx.globalAlpha = Math.min(1, m.life / 5) * 0.55;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const order = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of order) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      drawCarShape(car);
      ctx.restore();
      // Name tag for rivals, a copper marker for the player.
      ctx.save();
      ctx.translate(car.x, car.y);
      if (car.driver.short === 'YOU') {
        ctx.fillStyle = PALETTE.playerStripe;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(-7, -46);
        ctx.lineTo(7, -46);
        ctx.closePath();
        ctx.fill();
        ctx.font = `bold 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('YOU', 0, -50);
      } else {
        ctx.font = `bold 11px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(244, 241, 234, 0.92)';
        ctx.fillText(car.driver.short, 0, -32);
      }
      ctx.restore();
    }
  }

  function drawParticles(particles) {
    for (const p of particles.parts) {
      if (!p.active) continue;
      const a = (p.life / p.max) * (p.kind === 0 ? 0.4 : 0.9);
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStormOverlay(storm, motes, focusX, focusY) {
    if (storm <= 0.02) return;
    // A warm haze over everything, thickest at the screen edges.
    const g = ctx.createRadialGradient(
      view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.28,
      view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.72,
    );
    g.addColorStop(0, `rgba(217, 160, 95, ${0.1 * storm})`);
    g.addColorStop(1, `rgba(217, 160, 95, ${0.42 * storm})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);
    // Drifting dust in screen space.
    ctx.fillStyle = '#e8c491';
    for (let i = 0; i < motes.length; i += 1) {
      const m = motes[i];
      const sx = ((m.x - focusX) * view.scale + view.w / 2 + i * 97) % (view.w + 160) - 80;
      const sy = ((m.y - focusY) * view.scale + view.h / 2 + i * 61) % (view.h + 120) - 60;
      ctx.globalAlpha = m.a * storm * 0.6;
      ctx.beginPath();
      ctx.arc(sx, sy, m.r * view.scale * 0.35 + 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The storm warning sits at the bottom, clear of the lap clock.
    text('DUST STORM — FOLLOW THE GLOWING LINE', view.w / 2, view.h - 48, 18, '#ffe1b0', 'center', true);
  }

  function drawMinimap(state, x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 241, 234, 0.25)';
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.points) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const pad = 12;
    const sc = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
    const ox = x + pad + (w - pad * 2 - (maxX - minX) * sc) / 2;
    const oy = y + pad + (h - pad * 2 - (maxY - minY) * sc) / 2;
    const mapX = (wx) => ox + (wx - minX) * sc;
    const mapY = (wy) => oy + (wy - minY) * sc;
    ctx.strokeStyle = '#c9c9d2';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const x = mapX(p[0]);
      const y = mapY(p[1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#f4f1ea';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mapX(track.points[0][0]), mapY(track.points[0][1]) - 7);
    ctx.lineTo(mapX(track.points[0][0]), mapY(track.points[0][1]) + 7);
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.driver.short === 'YOU' ? '#ffffff' : car.driver.color;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car.driver.short === 'YOU' ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.driver.short === 'YOU') {
        ctx.strokeStyle = PALETTE.playerStripe;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mapX(car.x), mapY(car.y), 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    text('COPPERSPINE CIRCUIT', x + 10, y + 16, 11, PALETTE.hudMuted, 'left');
  }

  function drawHud(ui) {
    const player = ui.player;
    const gapAhead = ui.gapAhead;
    const gapBehind = ui.gapBehind;
    // Position, top-left.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(16, 14, 208, 108, 12);
    ctx.fill();
    text(`P${player.position}`, 30, 60, 46, PALETTE.hudText, 'left', true);
    text(`/ ${RACE.cars}`, 100, 60, 24, PALETTE.hudMuted, 'left', true);
    text(`GAP ${fmtGap(gapAhead)}`, 30, 88, 16, gapAhead === null ? PALETTE.hudMuted : '#7fe3ff', 'left');
    text(`LEAD ${fmtGap(gapBehind)}`, 30, 110, 16, gapBehind === null ? PALETTE.hudMuted : '#7fe3ff', 'left');
    // Lap and clock, top-centre.
    const lapText = `LAP ${Math.min(RACE.laps, player.lap + 1)} / ${RACE.laps}`;
    text(lapText, view.w / 2, 44, 34, PALETTE.hudText, 'center', true);
    text(fmtTime(ui.time), view.w / 2, 68, 19, PALETTE.hudMuted, 'center');
    text('COPPERSPINE GP', view.w / 2, 20, 13, PALETTE.hudAccent, 'center', true);
    // Speed, top-right.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(view.w - 184, 14, 168, 108, 12);
    ctx.fill();
    const speed = kmh(player.speed);
    text(String(speed), view.w - 30, 60, 46, player.boost > 0 ? '#37e6a0' : PALETTE.hudText, 'right', true);
    text('km/h', view.w - 30, 86, 16, PALETTE.hudMuted, 'right');
    const ratio = Math.min(1, Math.abs(player.speed) / RACE.topSpeed);
    ctx.fillStyle = 'rgba(244, 241, 234, 0.2)';
    ctx.fillRect(view.w - 168, 100, 136, 6);
    ctx.fillStyle = player.boost > 0 ? '#37e6a0' : PALETTE.hudAccent;
    ctx.fillRect(view.w - 168, 100, 136 * ratio, 6);
    if (player.offTrack) text('OFF TRACK — SAND', view.w - 100, 140, 14, '#ffb066', 'center', true);
    if (player.boost > 0) text('BOOST!', view.w - 100, 140, 15, '#37e6a0', 'center', true);
    // Best / last lap and top speed, bottom-left.
    text(`BEST  ${fmtTime(player.bestLap)}`, 18, view.h - 66, 16, PALETTE.hudText, 'left');
    text(`LAST  ${fmtTime(player.lastLap)}`, 18, view.h - 44, 16, PALETTE.hudMuted, 'left');
    text(`TOP  ${kmh(player.topSpeed)} km/h`, 18, view.h - 22, 16, PALETTE.hudMuted, 'left');
    // Corner callout, bottom-centre.
    if (ui.cornerName) {
      text(`▸ ${ui.cornerName}`, view.w / 2, view.h - 22, 17, PALETTE.gold, 'center', true);
    }
    // Countdown.
    if (ui.countdownText) {
      ctx.fillStyle = 'rgba(16, 10, 26, 0.45)';
      ctx.fillRect(0, 0, view.w, view.h);
      text(ui.countdownText, view.w / 2, view.h / 2 + 40, ui.countdownText === 'GO!' ? 110 : 130, ui.countdownText === 'GO!' ? '#37e6a0' : PALETTE.hudText, 'center', true);
    }
    // Centre message.
    if (ui.message) {
      ctx.fillStyle = PALETTE.hudPanel;
      const mw = ctx.measureText(ui.message).width + 44;
      roundRect(view.w / 2 - mw / 2, 84, mw, 36, 10);
      ctx.fill();
      text(ui.message, view.w / 2, 109, 19, '#ffe1b0', 'center', true);
    }
    drawMinimap(ui.race, view.w - 256, view.h - 176, 240, 160);
  }

  function drawTitle(ui) {
    // Dusk sky: the generated sky texture when it loaded, else a gradient.
    if (assets.sky && assets.sky.complete && assets.sky.naturalWidth > 0) {
      ctx.drawImage(assets.sky, 0, 0, view.w, view.h);
      ctx.fillStyle = 'rgba(20, 12, 30, 0.35)';
      ctx.fillRect(0, 0, view.w, view.h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, view.h);
      g.addColorStop(0, PALETTE.duskSky);
      g.addColorStop(0.62, '#7a3a52');
      g.addColorStop(1, PALETTE.duskHorizon);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, view.w, view.h);
    }
    // Compact layout: the title screen is designed for the 1280x480
    // screenshot frame and stretches for taller windows.
    const k = Math.min(1.5, view.h / 480);
    text('COPPERSPINE GP', view.w / 2, 58 * k, 52 * k, '#ffffff', 'center', true);
    text('DESERT CANYON GRAND PRIX', view.w / 2, 88 * k, 18 * k, PALETTE.gold, 'center', true);
    text('3 LAPS  ·  6 CARS  ·  12 CORNERS  ·  4 BOOST PADS  ·  DUST STORMS', view.w / 2, 112 * k, 15 * k, PALETTE.hudText, 'center');
    text('The storm hides the track. The glowing line is the fast line.', view.w / 2, 134 * k, 14 * k, PALETTE.hudMuted, 'center');
    // Track map, left.
    const mapW = 520;
    const mapH = 210 * k;
    const mapX = 48;
    const mapY = 150 * k;
    ctx.fillStyle = 'rgba(16, 10, 26, 0.66)';
    roundRect(mapX - 12, mapY - 12, mapW + 24, mapH + 40, 14);
    ctx.fill();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.points) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const sc = Math.min((mapW - 40) / (maxX - minX), (mapH - 40) / (maxY - minY));
    const ox = mapX + (mapW - (maxX - minX) * sc) / 2;
    const oy = mapY + (mapH - (maxY - minY) * sc) / 2;
    ctx.strokeStyle = '#8a8a92';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const x = ox + (p[0] - minX) * sc;
      const y = oy + (p[1] - minY) * sc;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.racingLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    track.line.forEach((p, i) => {
      const x = ox + (p[0] - minX) * sc;
      const y = oy + (p[1] - minY) * sc;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `bold ${12 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    track.corners.forEach((c, i) => {
      const x = ox + (c.x - minX) * sc;
      const y = oy + (c.y - minY) * sc;
      ctx.fillStyle = 'rgba(20, 12, 30, 0.85)';
      ctx.beginPath();
      ctx.arc(x, y, 10 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(String(i + 1), x, y + 4 * k);
    });
    text('COPPERSPINE CIRCUIT — 12 NAMED CORNERS', mapX + mapW / 2, mapY + mapH + 24, 13 * k, PALETTE.hudMuted, 'center');
    // Rival roster, right.
    const rx = 640;
    const ry = 150 * k;
    text('THE FIELD', rx, ry + 4, 18 * k, PALETTE.hudText, 'left', true);
    ui.drivers.forEach((d, i) => {
      const y = ry + 28 * k + i * 30 * k;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(rx + 8, y - 6 * k, 8 * k, 0, Math.PI * 2);
      ctx.fill();
      text(i === 0 ? 'YOU' : `P${i + 1}  ${d.name}`, rx + 26, y, 16 * k, i === 0 ? '#ffffff' : PALETTE.hudText, 'left', true);
      text(d.style, rx + 26, y + 14 * k, 12 * k, PALETTE.hudMuted, 'left');
    });
    // Controls and start prompt.
    text('↑ / W THROTTLE      ↓ / S BRAKE      ← → / A D STEER      P PAUSE      R RESTART      M MUTE', view.w / 2, view.h - 50 * k, 14 * k, PALETTE.hudMuted, 'center');
    const pulse = 0.65 + 0.35 * Math.sin(ui.now * 4);
    ctx.globalAlpha = pulse;
    text('CLICK OR PRESS SPACE TO START', view.w / 2, view.h - 22 * k, 20 * k, '#ffffff', 'center', true);
    ctx.globalAlpha = 1;
    if (ui.bestLap) text(`YOUR BEST LAP HERE: ${fmtTime(ui.bestLap)}`, view.w / 2, view.h - 76 * k, 13 * k, PALETTE.gold, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(16, 10, 26, 0.6)';
    ctx.fillRect(0, 0, view.w, view.h);
    text('PAUSED', view.w / 2, view.h / 2 - 10, 64, '#ffffff', 'center', true);
    text('P TO RESUME  ·  R TO RESTART  ·  M TO MUTE', view.w / 2, view.h / 2 + 34, 18, PALETTE.hudMuted, 'center');
  }

  function drawResults(ui) {
    if (assets.sky && assets.sky.complete && assets.sky.naturalWidth > 0) {
      ctx.drawImage(assets.sky, 0, 0, view.w, view.h);
      ctx.fillStyle = 'rgba(20, 12, 30, 0.55)';
      ctx.fillRect(0, 0, view.w, view.h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, view.h);
      g.addColorStop(0, PALETTE.duskSky);
      g.addColorStop(1, PALETTE.duskHorizon);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, view.w, view.h);
    }
    const res = ui.results;
    text(res.headline, view.w / 2, 76, 46, '#ffffff', 'center', true);
    text(`YOU FINISHED P${res.position} OF ${RACE.cars} — ${fmtTime(res.totalTime)}`, view.w / 2, 110, 20, PALETTE.gold, 'center');
    // Podium table.
    const tx = view.w / 2 - 330;
    const ty = 140;
    ctx.fillStyle = 'rgba(16, 10, 26, 0.72)';
    roundRect(tx, ty, 660, 42 + res.rows.length * 36, 14);
    ctx.fill();
    text('POS', tx + 24, ty + 28, 14, PALETTE.hudMuted, 'left', true);
    text('DRIVER', tx + 90, ty + 28, 14, PALETTE.hudMuted, 'left', true);
    text('BEST LAP', tx + 380, ty + 28, 14, PALETTE.hudMuted, 'left', true);
    text('TIME / GAP', tx + 510, ty + 28, 14, PALETTE.hudMuted, 'left', true);
    res.rows.forEach((row, i) => {
      const y = ty + 28 + (i + 1) * 36;
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(tx + 30, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      text(`P${row.position}`, tx + 48, y, 17, row.isPlayer ? '#ffffff' : PALETTE.hudText, 'left', true);
      text(row.name, tx + 90, y, 17, row.isPlayer ? '#ffffff' : PALETTE.hudText, 'left', true);
      text(fmtTime(row.bestLap), tx + 380, y, 17, PALETTE.hudText, 'left');
      text(row.gap, tx + 510, y, 17, PALETTE.hudMuted, 'left');
    });
    text(`YOUR BEST LAP ${fmtTime(res.bestLap)}  ·  TOP SPEED ${kmh(res.topSpeed)} km/h`, view.w / 2, ty + 66 + res.rows.length * 36, 16, PALETTE.hudText, 'center');
    const pulse = 0.65 + 0.35 * Math.sin(ui.now * 4);
    ctx.globalAlpha = pulse;
    text('PRESS R TO RACE AGAIN — THE DUST IS WAITING', view.w / 2, view.h - 30, 20, '#ffffff', 'center', true);
    ctx.globalAlpha = 1;
  }

  /** Paint one frame. `ui` carries the screen, the race and every HUD value. */
  function draw(ui) {
    resize();
    const focus = ui.focusCar;
    if (ui.screen === SCREEN_TITLE || ui.screen === SCREEN_OVER) {
      if (ui.screen === SCREEN_TITLE) drawTitle(ui);
      else drawResults(ui);
      return;
    }
    view.scale = Math.max(0.5, Math.min(1.05, view.w / 1650));
    view.cx = focus.x;
    view.cy = focus.y;
    const r = view.ratio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#241a33';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(
      view.scale * r, 0, 0, view.scale * r,
      (view.w / 2 - focus.x * view.scale) * r,
      (view.h / 2 - focus.y * view.scale) * r,
    );
    drawGround();
    drawDecor();
    drawTrack(ui.storm);
    drawParticles(ui.particles);
    drawCars(ui.race, ui.particles);
    // Back to screen space for the storm haze and the HUD.
    ctx.setTransform(r, 0, 0, r, 0, 0);
    drawStormOverlay(ui.storm, ui.motes, focus.x, focus.y);
    drawHud(ui);
    if (ui.screen === SCREEN_PAUSED) drawPaused();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
