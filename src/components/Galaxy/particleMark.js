import {TAU, ramp} from './math';
import {followCurrent} from './orbits';
import {surface, lightLayer, splat, expose} from './light';

const {sin, cos, exp, sqrt, min} = Math;

export function markScale(time) {
  // The gallery print breathes at half the homepage logo's 92 bpm.
  return 1 + 0.035 * sin((time * TAU * 46) / 60);
}

// A grain starts at a visible pixel. Store coordinates in logo-width units
// so changing the viewing distance doesn't reset the simulation.
export function sampleMark({data, width, height}, random = Math.random) {
  const points = [],
    red = [],
    green = [],
    blue = [];
  for (let k = 0; k < data.length; k += 4) {
    const alpha = data[k + 3] / 255;
    if (alpha < 0.05) continue;
    const bright = Math.max(data[k], data[k + 1], data[k + 2]) / 255;
    if (!bright) continue;
    const i = k / 4;
    const row = Math.floor(i / width);
    // Keep the neon outline in the central lettering band in focus as
    // the mark turns. Let the outer brushstrokes drift deeper in space.
    const spread = 0.23 + 0.77 * ramp(Math.abs((row + 0.5) / height - 0.385), 0.1, 0.19);
    const loose = random() ** 8;
    const strength = alpha * (0.5 + random() ** 2 * 1.6);
    red.push(data[k] * strength);
    green.push(data[k + 1] * strength);
    blue.push(data[k + 2] * strength);
    points.push({
      x: ((i % width) + random()) / width - 0.5,
      y: (row + random() - height / 2) / width,
      z: spread * ((bright - 0.5) * 0.04 + (random() - 0.5) * (0.035 + loose * 0.14)),
      phase: random() * TAU,
      drift: spread * (0.0012 + loose * 0.013),
      stiffness: 80 + random() * 80,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
    });
  }
  return {points, red, green, blue, width};
}

// Deflect nearby grains both outward and around the pointer. Each spring
// pulls back to its own sample even if the pointer exits mid-gesture.
export function scatter(p, x, y, dt, drag) {
  const d2 = x * x + y * y;
  let tx = 0,
    ty = 0;
  const radius = 0.14;
  if (d2 < radius * radius) {
    const power = (1 - d2 / (radius * radius)) ** 2;
    const push = (power * (0.05 + 1.1 * p.drift)) / (sqrt(d2) + 0.009);
    tx = (x - y * 0.82) * push + cos(p.phase) * power * 0.048;
    ty = (y + x * 0.82) * push + sin(p.phase) * power * 0.048;
  }
  followCurrent(p, tx, ty, dt, drag);
}

export default function createParticleMark(logo) {
  // Read the same transparent asset as the print, once after it decodes.
  const width = 416,
    height = Math.round((width * logo.naturalHeight) / logo.naturalWidth);
  const surfaceCtx = surface(width, height).getContext('2d');
  surfaceCtx.drawImage(logo, 0, 0, width, height);
  const mark = sampleMark(surfaceCtx.getImageData(0, 0, width, height));
  const glow = lightLayer(128, 96);
  let dots;
  return function paint(g, size, time, dt, pointer, turn) {
    const res = size < 220 ? 288 : size < 445 ? 576 : 864;
    if (dots?.w !== res) dots = lightLayer(res, res * 0.75);
    dots.values.fill(0);
    glow.values.fill(0);
    const gain = (res / width) ** 2;
    const drag = exp(-dt * 10);
    const yaw = 0.21 * sin(time * 0.76) + turn * 0.28 + (pointer ? pointer.x * 0.5 : 0);
    const tilt = 0.11 * cos(time * 0.85) + (pointer ? pointer.y * 0.6 : 0);
    const c = cos(yaw),
      s = sin(yaw),
      u = cos(tilt),
      v = sin(tilt);
    const mx = pointer?.x ?? 2,
      my = pointer?.y ?? 2;
    for (let i = 0; i < mark.points.length; i++) {
      const p = mark.points[i];
      const phase = p.phase + time * (0.85 + 18 * p.drift);
      const z = p.z * c - p.x * s;
      const depth = z * u + p.y * v;
      const scale = 0.93 / (1 - depth * 0.38);
      const x = (p.x * c + p.z * s + p.drift * cos(phase)) * scale;
      const y = (p.y * u - z * v + p.drift * sin(phase)) * scale;
      if (dt > 0) scatter(p, x - mx, y - my, dt, drag);
      const ax = 0.5 + x + p.dx,
        ay = 0.375 + y + p.dy;
      if (ax <= 0 || ax >= 1 - 1 / glow.w || ay <= 0 || ay >= 0.75 - 1 / glow.w) continue;
      const intensity = 1 + 0.34 * sin(phase * 2) + 0.56 * depth;
      const speed = p.vx * p.vx + p.vy * p.vy;
      const energy = intensity * (1 + min(1.5, speed * 14));
      splat(dots, ax * res, ay * res, mark, i, energy * gain * 1.4);
      splat(glow, ax * glow.w, ay * glow.w, mark, i, energy * 0.03);
      // A tapered trail along the current velocity fades as the grain settles.
      if (speed < 0.0009) continue;
      for (let j = 1; j <= 7; j++) {
        const tx = ax - p.vx * j * 0.009,
          ty = ay - p.vy * j * 0.009;
        if (tx <= 0 || tx >= 1 - 1 / res || ty <= 0 || ty >= 0.75 - 1 / res) break;
        splat(dots, tx * res, ty * res, mark, i, energy * gain * 0.055 * (8 - j));
      }
    }
    g.save();
    g.translate(-size / 2, -size * 0.375);
    expose(g, glow, 110, size, size * 0.75);
    expose(g, dots, 475, size, size * 0.75);
    g.restore();
  };
}
