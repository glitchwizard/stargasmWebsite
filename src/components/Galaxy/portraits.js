import {makeCurrent, drawCurrent} from './current';
import {clamp, TAU} from './math';
import {ringFlow, followCurrent, planet, orbitSpeed} from './orbits';
import {surface, lens, bloom} from './light';
import weightsURL from '../../assets/stargasm-faces.points';

// Warm the data during the flight. Only keep the small weight map between visits.
let pending;
export function loadPortraits() {
  if (!pending) {
    pending = fetch(weightsURL)
      .then((response) => {
        if (!response.ok) throw new Error('Missing portrait data');
        return response.arrayBuffer();
      })
      .then((buffer) => new Uint8Array(buffer))
      .catch(() => {
        pending = null;
        return null;
      });
  }
  return pending;
}

// Two 216 x 256 lattices of particle weights sampled from the band photo.
// A zero cell is outside the silhouette. Each occupied cell gets an
// independent position, shimmer phase and spring, in scene coordinates.
const cols = 216,
  rows = 256;
export const stageWidth = 460;
const step = 2;
const flat = Math.sin(planet.tilt);
const radiusSquared = 49 ** 2;
const rasterWidth = stageWidth * step;
const top = 94;
const rasterHeight = (top + rows + 24) * step;
const left = [25, 219];
const colors = ['255,75,195', '61,194,255'];

function populate(weights) {
  if (weights.length !== cols * rows * 2 || !weights.some(Boolean))
    throw new Error('Invalid portrait data');
  const particles = [];
  const shade = surface(stageWidth, rows + 24);
  const g = shade.getContext('2d');
  g.fillStyle = '#040318';
  for (let i = 0; i < weights.length; i++) {
    if (!weights[i]) continue;
    const face = i >= cols * rows ? 1 : 0;
    const col = i % cols,
      row = Math.floor(i / cols) % rows;
    const x = col + left[face],
      y = row + 12;
    const v = (weights[i] - 1) / 254;
    const fringe = clamp((row - 181) / 75) ** 3 + clamp((Math.abs(col - cols / 2) - 69) / 39) ** 2;
    g.globalAlpha = 0.96 * clamp(1 - fringe);
    g.fillRect(x, y, 1, 1);
    // High local contrast marks defining lines (eyes, lips, hair).
    // Keep them anchored while lighter, loosely bound grains stream across.
    const contrast =
      Math.max(
        Math.abs(weights[i] - (weights[i + 1] || weights[i])),
        Math.abs(weights[i] - (weights[i + cols] || weights[i]))
      ) / 255;
    const detail = clamp(contrast * 3.3);
    const loose = Math.random() < 0.085 + fringe * 0.33;
    const scatter = loose ? Math.random() ** 2 * (4 + fringe * 14) : 0.34;
    const level = (0.032 + v ** 1.12) * (0.78 + Math.random() * 0.54) * (loose ? 0.92 : 1);
    const ice = clamp(0.05 + 0.92 * v ** 2);
    const phase = Math.random() * TAU;
    const flow = ringFlow(x, y + top);
    const freedom =
      (1 - 0.69 * detail) * (loose ? 13 + Math.random() * 24 : 0.4 + Math.random() ** 4 * 4.3);
    const rate = orbitSpeed(1 + Math.min(flow.band, 6) * 0.08);
    particles.push({
      x: x + Math.cos(phase) * scatter,
      y: y + Math.sin(phase) * scatter,
      tx: flow.tx,
      ty: flow.ty,
      band: flow.band,
      rate: rate * (loose ? 10 : 16) * (1 + Math.random() * 0.32),
      freedom,
      stiffness: loose ? 64 : 145,
      vx: 0,
      vy: 0,
      red: level * (face ? 84 + 210 * ice : 320),
      green: level * (face ? 174 + 123 * ice : 54 + 227 * ice),
      blue: level * (face ? 350 : 217 + 86 * ice),
      phase,
      heat: 0,
      dx: 0,
      dy: 0,
    });
  }
  return {particles, shade};
}

// Deposit a point into its nearest pixels with a bright core. Accumulation
// is additive, so overlapping grains flare as they flow past the pointer.
function deposit(pixels, x, y, r, g, b) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  if (ix < 1 || ix >= rasterWidth - 1 || iy < 1 || iy >= rasterHeight - 1) return;
  const u = x - ix,
    v = y - iy;
  let k = (iy * rasterWidth + ix) * 4;
  for (let j = 0; j < 2; j++) {
    const a = (j ? v : 1 - v) * 1.94;
    const l = a * (1 - u),
      h = a * u;
    pixels[k] += r * l;
    pixels[k + 1] += g * l;
    pixels[k + 2] += b * l;
    pixels[k + 4] += r * h;
    pixels[k + 5] += g * h;
    pixels[k + 6] += b * h;
    k += rasterWidth * 4;
  }
}

export default function createPortraits(weights) {
  const {particles, shade} = populate(weights);
  const layer = surface(rasterWidth, rasterHeight);
  const ctx = layer.getContext('2d', {alpha: false});
  const image = ctx.createImageData(rasterWidth, rasterHeight);
  const pixels = image.data;
  const clear = new Uint32Array(pixels.buffer);
  let last = 0;
  const current = makeCurrent(particles);
  const plot = (x, y, r, g, b) => deposit(pixels, x * step, y * step, r, g, b);
  function draw(g, time, pointer, formation) {
    const dt = clamp(time - last, 0, 0.07);
    last = time;
    const cool = Math.exp(-dt * 4.8),
      drag = Math.exp(-dt * 11);
    const settling = 1 - clamp(formation / 1.15);
    clear.fill(0xff000000);
    for (const p of particles) {
      const dx = p.x - pointer.x,
        dy = p.y + top - pointer.y;
      const dist2 = dx * dx + dy * dy;
      const intensity = dist2 < radiusSquared ? (1 - dist2 / radiusSquared) ** 2 : 0;
      p.heat = Math.max(intensity, p.heat * cool);
      // A slow compression wave moves through adjacent orbits. The
      // short axis follows the foreshortening of the rings behind them.
      const angle = p.phase + time * p.rate;
      const gather = 0.57 + 0.43 * Math.cos(p.band * 3.6 - time * 1.64 + p.phase * 0.21);
      const orbit = gather * p.freedom;
      const along = orbit * Math.sin(angle);
      const across = -orbit * flat * Math.cos(angle);
      let sx = p.tx * along - p.ty * across,
        sy = p.ty * along + p.tx * across;
      if (intensity > 0) {
        const distance = Math.sqrt(dist2);
        const wave = Math.sin(distance * 0.31 - time * 6.4 + p.phase * 0.23);
        const push = ((2.4 + wave * 3.4) * intensity) / (distance + 6);
        sx += (dx - dy * 0.62) * push;
        sy += (dy + dx * 0.62) * push;
      }
      followCurrent(p, sx, sy, dt, drag);
      const drift = settling ** 3 * (8 + 9 * p.phase);
      const x = p.x + p.dx + (drift ? drift * Math.cos(p.phase) : 0);
      const y = top + p.y + p.dy + (drift ? drift * Math.sin(p.phase) : 0);
      const glint = 1 + 0.13 * Math.sin(p.phase * 11 + time * 2.5);
      if (p.freedom > 8 && Math.abs(p.vx) + Math.abs(p.vy) > 8) {
        for (let t = 1; t <= 5; t++) {
          const a = (6 - t) * 0.055;
          deposit(
            pixels,
            (x - t * p.vx * 0.022) * step,
            (y - t * p.vy * 0.022) * step,
            p.red * a,
            p.green * a,
            p.blue * a
          );
        }
      }
      const light = glint * (1 + 0.66 * p.heat);
      deposit(
        pixels,
        x * step,
        y * step,
        p.red * light + p.heat * 22,
        p.green * light + p.heat * 34,
        p.blue * light + p.heat * 38
      );
    }
    drawCurrent(current, time, top, plot);
    ctx.putImageData(image, 0, 0);
    g.save();
    g.globalAlpha = clamp(formation * 3);
    g.drawImage(shade, 0, top);
    g.globalCompositeOperation = 'lighter';
    g.drawImage(layer, 0, 0, stageWidth, rasterHeight / step);
    g.translate(0, top);
    if (pointer.y > top) {
      const color = colors[pointer.x < stageWidth / 2 ? 0 : 1];
      bloom(g, pointer.x, pointer.y - top, 48, color, 0.19);
    }
    for (let i = 0; i < particles.length; i += 83) {
      const p = particles[i];
      const sparkle = Math.max(0, Math.sin(time * 1.7 + p.phase * 19)) ** 16;
      if (sparkle < 0.07 || (p.freedom < 8 && p.heat < 0.15)) continue;
      const color = colors[p.x < stageWidth / 2 ? 0 : 1];
      lens(g, p.x + p.dx, p.y + p.dy, 2 + 6 * sparkle, color, sparkle * 0.8, 0);
    }
    g.restore();
  }
  return {
    draw,
    anchor(i) {
      const p = particles[i % particles.length];
      return {x: p.x + p.dx, y: p.y + p.dy + top};
    },
  };
}
