// Generates the game's two texture assets with nothing but the Node
// standard library (seeded value noise + a hand-rolled PNG encoder):
//   game/assets/ground.png — a 512x512 tiling canyon-floor texture
//   game/assets/sky.png    — a 1280x480 dusk sky with mesa silhouettes
// Run: node tools/gen-assets.mjs   (deterministic: same bytes every run)
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'game', 'assets');
mkdirSync(outDir, { recursive: true });

function mulberry32(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

/** Minimal true-colour PNG encoder (colour type 2, 8 bit, no interlace). */
function writePng(path, width, height, rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 3)] = 0;
    rgb.copy(raw, y * (1 + width * 3) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
  return png.length;
}

// --- Value noise on a grid, with smooth interpolation and tiling. ---
function makeNoise(seed, grid) {
  const rand = mulberry32(seed);
  const g = new Float32Array((grid + 1) * (grid + 1));
  for (let i = 0; i < g.length; i += 1) g[i] = rand();
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, y) {
    const gx = ((x % 1) + 1) % 1 * grid;
    const gy = ((y % 1) + 1) % 1 * grid;
    const x0 = Math.floor(gx) % grid;
    const y0 = Math.floor(gy) % grid;
    const x1 = (x0 + 1) % grid;
    const y1 = (y0 + 1) % grid;
    const fx = smooth(gx - Math.floor(gx));
    const fy = smooth(gy - Math.floor(gy));
    const a = g[y0 * (grid + 1) + x0];
    const b = g[y0 * (grid + 1) + x1];
    const c = g[y1 * (grid + 1) + x0];
    const d = g[y1 * (grid + 1) + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

function fbm(noise, x, y, octaves) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let o = 0; o < octaves; o += 1) {
    value += amp * noise(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2.03;
  }
  return value;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

// --- ground.png: canyon floor, 1024x1024, tiles seamlessly. ---
{
  const W = 1024;
  const H = 1024;
  const n1 = makeNoise(1337, 8);
  const n2 = makeNoise(777, 32);
  const n3 = makeNoise(4242, 128);
  const rgb = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const u = x / W;
      const v = y / H;
      const rock = fbm(n1, u, v, 4); // broad patches of rock and sand
      const grain = fbm(n2, u, v, 3); // medium grain
      const speckle = n3(u, v); // fine speckle
      const t = rock * 0.62 + grain * 0.28 + speckle * 0.1;
      const r = 122 + t * 62 + (speckle - 0.5) * 26;
      const g = 82 + t * 42 + (speckle - 0.5) * 18;
      const b = 48 + t * 26 + (speckle - 0.5) * 12;
      const i = (y * W + x) * 3;
      rgb[i] = clamp255(r);
      rgb[i + 1] = clamp255(g);
      rgb[i + 2] = clamp255(b);
    }
  }
  const bytes = writePng(join(outDir, 'ground.png'), W, H, rgb);
  console.log(`ground.png ${W}x${H} ${bytes} bytes`);
}

// --- sky.png: dusk sky with a low sun and mesa silhouettes, 1280x480. ---
{
  const W = 1280;
  const H = 480;
  const n1 = makeNoise(2026, 6);
  const rgb = Buffer.alloc(W * H * 3);
  // Mesa skyline: three depth layers, each a wobbly horizon line.
  const layers = [
    { base: 300, amp: 46, color: [64, 38, 74] },
    { base: 340, amp: 34, color: [92, 48, 66] },
    { base: 380, amp: 24, color: [122, 62, 58] },
  ];
  const horizons = layers.map((layer) => {
    const pts = [];
    for (let x = 0; x <= W; x += 8) {
      const wob = (fbm(n1, x / W, layer.base / 480, 3) - 0.5) * layer.amp * 2;
      const mesa = Math.sin(x / 170 + layer.base) > 0.55 ? -26 : 0;
      pts.push(layer.base + wob + mesa);
    }
    return pts;
  });
  // Smoothly interpolated horizon height at pixel x.
  function horizonAt(li, x) {
    const pts = horizons[li];
    const f = Math.max(0, Math.min(pts.length - 1.001, x / 8));
    const i = Math.floor(f);
    const t = f - i;
    return pts[i] * (1 - t) + pts[i + 1] * t;
  }
  for (let y = 0; y < H; y += 1) {
    const t = y / H;
    // Dusk gradient: violet zenith, ember band, copper horizon.
    const sr = 43 + 178 * Math.pow(t, 1.6);
    const sg = 29 + 84 * Math.pow(t, 2.2);
    const sb = 78 + 20 * Math.sin(t * Math.PI);
    for (let x = 0; x < W; x += 1) {
      let r = sr;
      let g = sg;
      let b = sb;
      // Low sun, left of centre.
      const dx = (x - 430) / 150;
      const dy = (y - 330) / 90;
      const sun = Math.exp(-(dx * dx + dy * dy));
      r += sun * 130;
      g += sun * 80;
      b += sun * 20;
      // Mesa silhouettes, near to far.
      for (let li = 0; li < layers.length; li += 1) {
        const hy = horizonAt(li, x);
        if (y > hy) {
          const c = layers[li].color;
          const shade = 0.92 + 0.08 * Math.sin(x / 47 + li * 3);
          r = c[0] * shade;
          g = c[1] * shade;
          b = c[2] * shade;
        }
      }
      const i = (y * W + x) * 3;
      rgb[i] = clamp255(r);
      rgb[i + 1] = clamp255(g);
      rgb[i + 2] = clamp255(b);
    }
  }
  const bytes = writePng(join(outDir, 'sky.png'), W, H, rgb);
  console.log(`sky.png ${W}x${H} ${bytes} bytes`);
}
