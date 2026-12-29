import {clamp, TAU} from './math';
import {expose, lightLayer, splat} from './light';

const {sin, cos, sqrt, PI} = Math;

// Each sculpture samples a three-dimensional surface or bundle of strands.
// Coordinates are in unit spheres, with brighter grains along the folds.
function bloom(i, rand) {
  const layer = i % 3;
  const petals = 9 - layer;
  const t = rand(),
    v = sin(PI * (rand() - 0.5));
  const fold = cos(v * 27 + t * 3);
  const radius = (0.055 + (0.88 - layer * 0.23) * t) * (1 - 0.21 * v * v);
  const phi =
    (TAU * Math.floor(rand() * petals)) / petals +
    layer * 0.42 +
    t * 0.74 +
    v * (0.13 + 0.38 * sin(PI * t) ** 0.6) +
    fold * 0.012;
  const z = 0.32 * (layer - 1) + 0.32 * sin(t * PI + v * v * 2.2) + 0.09 * cos(t * 8 + v * 4);
  const edge = v ** 12;
  return [
    radius * cos(phi),
    radius * sin(phi),
    z,
    0.03 + 0.64 * t + layer * 0.06 + 0.19 * sin(phi * 2) + edge * 0.14,
    (0.13 + 1.18 * t * t) * (0.48 + 1.23 * edge + 0.33 * fold),
  ];
}

function jelly(i, rand) {
  const a = TAU * rand();
  if (i % 2 === 0) {
    const t = (rand() * PI) / 2;
    const ribs = cos(a * 18);
    const r = 0.51 * sin(t) * (1 + 0.04 * ribs);
    return [
      cos(a) * r,
      -0.31 - 0.46 * cos(t) + 0.034 * sin(a * 9) * sin(t) ** 6,
      sin(a) * r,
      0.47 + 0.35 * cos(t) + 0.12 * ribs,
      0.36 + 0.31 * ribs + 0.6 * sin(t) ** 30,
    ];
  }
  const strand = Math.floor(rand() * 67);
  const angle = strand * 2.4;
  const t = rand();
  const r = 0.09 + (0.4 * (strand % 8)) / 7;
  const wave = 0.07 * sin(t * 10 + angle) + 0.032 * cos(t * 31 + angle * 2);
  return [
    r * cos(angle) * (1 - 0.48 * t) + wave + 0.09 * sin(t * 6),
    -0.34 + t * (1.28 - r + 0.14 * sin(strand)),
    r * sin(angle) + 0.12 * sin(angle + t * 9),
    0.81 - 0.69 * t + 0.12 * cos(angle),
    (0.35 + 0.42 * sin(t * 17 + angle) ** 2) * (1 - t * t),
  ];
}

function knot(i, rand) {
  const t = TAU * rand();
  const a = t * 11 + ((i % 21) * TAU) / 21;
  const r = (0.1 + 0.048 * sin(t * 9)) * sqrt(rand());
  return [
    0.248 * (sin(t) + 2 * sin(2 * t)) + r * cos(a),
    0.248 * (cos(t) - 2 * cos(2 * t)) + r * sin(a),
    -0.42 * sin(3 * t) + r * cos(a * 2),
    0.46 + 0.35 * sin(3 * t) + 0.12 * cos(a),
    0.31 + 0.58 * cos(a) ** 4,
  ];
}

function eclipse(i, rand) {
  const a = rand() * TAU;
  if (i % 3 === 0) {
    const r = 0.42 + 0.55 * rand() ** 2;
    const z = sin(a) * r;
    const y = 0.17 * z;
    const x = r * cos(a);
    // Bend the far side of the disk into an arc over the shadow.
    return [
      x,
      y - (z < 0 ? 0.42 * clamp(1 - (x / 0.57) ** 2) ** 0.55 : 0),
      z,
      0.4 + 0.32 * cos(a) + 0.2 * sin(r * 88),
      0.75 + 0.38 * sin(r * 200),
    ];
  }
  const flame = 0.28 + 0.12 * sin(9 * a) + 0.09 * cos(17 * a) + 0.06 * sin(33 * a);
  const f = rand() ** 4;
  const r = 0.398 + flame * f;
  return [
    cos(a) * r,
    sin(a) * r,
    0.03 * sin(a * 5),
    0.73 - 0.45 * f - 0.24 * sin(a - 1),
    0.16 + 0.65 * (1 - f),
  ];
}

export const artworks = [
  {
    name: 'Astral Bloom',
    shape: bloom,
    tone: '255,80,187',
    palette: ['fc208c', 'ff52bd', 'ac4aff', '4fbdff', 'ffeaff'],
  },
  {
    name: 'Moon Jelly',
    shape: jelly,
    tone: '57,209,255',
    palette: ['ff54dc', '8454ff', '288eff', '55e9ff', 'dbffff'],
  },
  {
    name: 'Infinity Knot',
    shape: knot,
    tone: '155,107,255',
    palette: ['f337f1', '9839ff', '624aff', '358eff', '81fff9'],
  },
  {name: 'The Mark I', tone: '249,100,208'},
  {
    name: 'Event Horizon',
    shape: eclipse,
    tone: '255,66,139',
    palette: ['6930f2', 'b326fb', 'ff137b', 'ff6caa', 'fff4d8'],
  },
  {name: 'The Mark II', tone: '123,211,255', particleLogo: true},
];

export function makeSculpture({shape, palette}, count) {
  if (!shape) return null;
  let seed = 7823;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const colors = palette.map((hex) => hex.match(/../g).map((n) => parseInt(n, 16)));
  const attr = () => new Float32Array(count);
  const grains = {x: attr(), y: attr(), z: attr(), red: attr(), green: attr(), blue: attr()};
  for (let i = 0; i < count; i++) {
    const [x, y, z, hue, light] = shape(i, rand);
    const spread = 0.012 + 0.18 * rand() ** 9;
    const noise = () => (rand() + rand() - 1) * spread;
    grains.x[i] = x + noise();
    grains.y[i] = y + noise();
    grains.z[i] = z + noise();
    const value = clamp(hue + noise()) * (colors.length - 1);
    const n = Math.min(colors.length - 2, Math.floor(value));
    const power = (0.25 + 1.7 * rand() ** 2) * light;
    const channel = (j) => power * (colors[n][j] + (colors[n + 1][j] - colors[n][j]) * (value - n));
    grains.red[i] = channel(0);
    grains.green[i] = channel(1);
    grains.blue[i] = channel(2);
  }
  return grains;
}

// A shared bank of light buffers keeps the cost proportional to the size
// on screen. The smaller exposure supplies the glow around each pinpoint.
export function createPainter() {
  const layers = new Map();
  function layer(size) {
    if (!layers.has(size)) layers.set(size, lightLayer(size, size));
    const buffer = layers.get(size);
    buffer.values.fill(0);
    return buffer;
  }
  return function paint(g, grains, piece, size, time, turn, px, py) {
    const res = size < 185 ? 192 : size < 325 ? 336 : size < 565 ? 576 : 800;
    const dots = layer(res),
      halo = layer(res / 4);
    const count = Math.min(grains.x.length, res * 145);
    const brightness = (res * res) / count;
    const yaw =
      (piece.shape === knot ? sin(time * 0.46) * 0.86 : sin(time * 0.57) * 0.24) +
      px * 0.32 +
      turn * 0.28;
    const roll =
      piece.shape === bloom
        ? time * 0.085
        : piece.shape === eclipse
          ? -0.28
          : piece.shape === jelly
            ? 0.26
            : -0.12;
    const tilt = sin(time * 0.67) * 0.14 - py * 0.33;
    const c = cos(yaw),
      s = sin(yaw),
      u = cos(tilt),
      v = sin(tilt);
    const ca = cos(roll),
      sa = sin(roll);
    const breath = 1 + 0.038 * sin(time * 2.2);
    const glow = sin(time * 2);
    for (let i = 0; i < count; i++) {
      let x = grains.x[i],
        y = grains.y[i],
        z = grains.z[i];
      if (piece.shape === jelly) {
        x += 0.115 * (y + 0.39) * sin(6 * y - time * 2.2 + z * 3);
        y += 0.046 * sin(time * 2.2 + x * 2);
      }
      const dx = x * c + z * s,
        dz = z * c - x * s,
        dy = y * u - dz * v;
      const depth = dz * u + y * v;
      const k = (0.46 * breath) / (1 - 0.24 * depth);
      const ax = 0.5 + k * (dx * ca - dy * sa),
        ay = 0.5 + k * (dy * ca + dx * sa);
      if (ax <= 0 || ax >= 1 - 1 / halo.w || ay <= 0 || ay >= 1 - 1 / halo.h) continue;
      const light = brightness * (1 + 0.57 * depth) * (1 + 0.25 * glow * z);
      splat(dots, ax * res, ay * res, grains, i, light * 0.68);
      splat(halo, ax * halo.w, ay * halo.h, grains, i, light * 0.023);
    }
    g.save();
    g.translate(-size / 2, -size / 2);
    expose(g, halo, 108, size, size);
    expose(g, dots, 365, size, size);
    g.restore();
  };
}
