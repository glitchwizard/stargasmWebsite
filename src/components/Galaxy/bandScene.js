import {clamp, PI, TAU} from './math';
import {backdrop, bloom, lens, surface} from './light';

const {sin, cos, sqrt, abs} = Math;
const tilt = 0.235;
const violet = '148,82,255';
const pink = '255,39,160';
const cyan = '64,191,255';
const dust = ['#ff439f', '#ff82c1', '#ffd8f0', '#9354fc', '#7789ff', '#55caff', '#defbff'];

// Cache the fine dust on the sphere. The foreground particles and the
// rings rotate independently, with the same projected equator.
function planetSurface() {
  const radius = 430;
  const disc = surface(2 * radius);
  const g = disc.getContext('2d');
  g.translate(radius, radius);
  g.scale(radius, radius);
  g.beginPath();
  g.arc(0, 0, 1, 0, TAU);
  g.clip();
  const shade = g.createLinearGradient(-0.65, -0.76, 0.65, 0.76);
  ['#ffe8fd', '#ff40a8', '#92146e', '#491272', '#160d47', '#090820', '#0c1538', '#439fea'].forEach(
    (color, i) => shade.addColorStop([0, 0.024, 0.1, 0.21, 0.39, 0.63, 0.94, 1][i], color)
  );
  g.fillStyle = shade;
  g.fillRect(-1, -1, 2, 2);
  g.globalCompositeOperation = 'lighter';
  const rim = g.createRadialGradient(0, 0, 0.8, 0, 0, 1);
  rim.addColorStop(0, '#3716aa00');
  rim.addColorStop(0.85, '#8344ff38');
  rim.addColorStop(1, '#92bfffce');
  g.fillStyle = rim;
  g.fillRect(-1, -1, 2, 2);
  // Latitude streams bend toward the viewer at the center of the disk.
  for (let i = 0; i < 120000; i++) {
    const lat = Math.random() * 2 - 1;
    const lon = (Math.random() - 0.5) * PI;
    const r = sqrt(1 - lat * lat);
    const x = sin(lon) * r,
      depth = cos(lon) * r;
    const y = lat * cos(tilt) + depth * sin(tilt);
    if (depth * cos(tilt) < lat * sin(tilt)) continue;
    const wave =
      lat +
      0.024 * sin(6 * x + lat * 13) +
      0.013 * sin(14 * x - lat * 9) +
      0.009 * sin(28 * x + lat * 34);
    const bands = 0.45 + 0.23 * sin(wave * 49) + 0.19 * sin(wave * 104) + 0.13 * cos(wave * 191);
    const side = -0.58 * x - 0.81 * y;
    const edge = (x * x + y * y) ** 4;
    const brilliance = (0.19 + 0.81 * bands) * (0.22 + 0.68 * abs(side) + 0.42 * edge);
    const size = 0.0018 + Math.random() ** 3 * 0.005;
    g.fillStyle = side > 0.47 ? dust[i % 3] : side < -0.24 ? dust[4 + (i % 3)] : dust[2 + (i % 4)];
    g.globalAlpha = brilliance * (0.2 + 0.78 * Math.random());
    g.fillRect(x, y, size, size);
  }
  return disc;
}

function makeParticles(n) {
  return Array.from({length: n}, (_, i) => {
    const band = i % 10;
    const haze = Math.random() + Math.random() + Math.random() - 1.5;
    const r =
      band < 2
        ? 1.2 + haze * 0.08
        : band < 6
          ? 1.38 + haze * 0.15
          : band < 8
            ? 1.595 + haze * 0.038
            : band === 8
              ? 1.82 + haze * 0.013
              : 1.57 + haze * 0.58;
    const height = (Math.random() - 0.5) * (band === 9 ? 0.2 : 0.035);
    const sparkle = Math.random() ** 4;
    return {
      r,
      height,
      angle: Math.random() * TAU,
      speed: 0.145 / r ** 1.5,
      size: 0.002 + sparkle * 0.007,
      alpha: 0.15 + sparkle * 0.82,
      color: Math.random() < 0.25 ? dust[6] : dust[Math.floor(Math.random() * 6)],
    };
  });
}

function drawRings(g, stars, time, front) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [r, stroke, color, alpha] of [
    [1.18, 0.001, '#cc9eff', 0.54],
    [1.38, 0.095, '#bf3cff', 0.074],
    [1.38, 0.02, '#ff8cc6', 0.16],
    [1.56, 0.003, '#becaff', 0.6],
    [1.63, 0.006, '#5bc1ff', 0.31],
    [1.82, 0.0018, '#88afff', 0.42],
    [2.06, 0.001, '#a394ff', 0.28],
  ]) {
    g.globalAlpha = alpha;
    g.beginPath();
    g.ellipse(0, 0, r, r * sin(tilt), 0, front ? 0 : PI, front ? PI : TAU);
    g.lineWidth = stroke;
    g.strokeStyle = color;
    g.stroke();
  }
  for (const star of stars) {
    const a = star.angle + time * star.speed;
    const z = sin(a);
    const inFront = z >= 0;
    if (inFront !== front) continue;
    const x = star.r * cos(a),
      y = star.r * z * sin(tilt) + star.height;
    g.globalAlpha = star.alpha;
    g.fillStyle = star.color;
    g.fillRect(x, y, star.size, star.size);
  }
  g.restore();
}

function drawPlanet(g, planet, rings, time) {
  g.save();
  g.rotate(-0.49);
  g.globalCompositeOperation = 'lighter';
  bloom(g, -0.65, -0.8, 1.52, pink, 0.41);
  bloom(g, 0.87, 0.31, 1.76, '66,72,255', 0.4);
  drawRings(g, rings, time, false);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(planet, -1, -1, 2, 2);
  g.globalCompositeOperation = 'lighter';
  // Points on the surface disappear over the horizon.
  for (let i = 0; i < 5100; i++) {
    const lat = sin(i * 32.64) * 1.34;
    const lon = i * 2.4 + time * (0.086 + 0.015 * cos(lat * 6));
    const depth = cos(lat) * cos(lon);
    if (depth * cos(tilt) < sin(lat) * sin(tilt)) continue;
    const x = cos(lat) * sin(lon),
      y = sin(lat) * cos(tilt) + depth * sin(tilt);
    const size = 0.0025 + 0.005 * (0.5 + 0.5 * sin(i * 77));
    g.fillStyle = lat < -0.4 ? dust[i % 3] : dust[3 + (i % 4)];
    g.globalAlpha = 0.45 + 0.37 * sin(1.2 * time + i * 6);
    g.fillRect(x, y, size, size);
  }
  g.globalAlpha = 1;
  bloom(g, -0.6, -0.8, 0.63, pink, 0.56);
  bloom(g, 0.86, 0.52, 0.55, cyan, 0.36);
  lens(g, -0.6, -0.8, 0.59, '255,175,227', 0.95, 0.38);
  drawRings(g, rings, time, true);
  for (const [r, angle, color] of [
    [1.58, 2.6, pink],
    [1.38, 0.56, cyan],
    [1.82, 3.35, violet],
  ]) {
    const a = angle + time * 0.062;
    const x = cos(a) * r,
      y = sin(a) * r * sin(tilt);
    if (sin(a) > 0 || x * x + y * y > 1)
      lens(g, x, y, 0.24 + 0.037 * cos(a * 7 + time), color, 1, 0.34);
  }
  g.restore();
}

// Sample the strokes once. The same particles that fly into place remain
// in the title, with a few glints and loose grains around the edges.
function makeTitle() {
  const shapes = {
    S: 'M48 6 H14 Q5 6 5 15 V19 Q5 27 14 27 H39 Q48 27 48 36 V40 Q48 49 39 49 H4',
    T: 'M1 6 H52 M26.5 6 V53',
    A: 'M2 52 L24 7 Q26.5 2 29 7 L51 52 M14 36 H39',
    R: 'M5 53 V6 H39 Q48 6 48 15 V22 Q48 31 39 31 H6 M30 31 L50 52',
    G: 'M49 6 H18 Q5 6 5 19 V36 Q5 49 18 49 H48 V29 H29',
    M: 'M5 53 V6 H8 L26 32 L45 6 H48 V53',
  };
  const mask = surface(480, 56);
  const pen = mask.getContext('2d');
  pen.lineWidth = 8;
  pen.lineJoin = 'round';
  for (const c of 'STARGASM') {
    pen.stroke(new Path2D(shapes[c]));
    pen.translate(61, 0);
  }
  const pixels = pen.getImageData(0, 0, 480, 56).data;
  const grains = [];
  for (let i = 0; i < 480 * 56; i++) {
    if (pixels[4 * i + 3] < 85) continue;
    const x = (i % 480) / 480,
      y = Math.floor(i / 480) / 56;
    grains.push({
      x,
      y,
      delay: Math.random() * 0.32 + x * 0.3,
      dx: (Math.random() - 0.35) * 0.45,
      dy: (Math.random() - 0.5) * 4,
      light: Math.random(),
      drift: Math.random() < 0.052 ? 1 : 0,
    });
  }
  return grains;
}

function drawTitle(g, box, grains, time) {
  g.save();
  g.translate(box.x, box.y);
  g.globalCompositeOperation = 'lighter';
  const size = Math.max(0.96, box.width / 450);
  for (const p of grains) {
    const t = clamp((time - p.delay) / 0.93);
    const scatter = (1 - t) ** 3 + p.drift * (0.14 + 0.11 * sin(time + p.light * 40));
    const x = (p.x + scatter * p.dx) * box.width;
    const y = (p.y + scatter * p.dy) * box.height;
    g.globalAlpha = clamp(t * 3) * (0.6 + 0.4 * p.light);
    g.fillStyle = p.drift
      ? dust[Math.floor(p.light * 7)]
      : p.y < 0.57
        ? '#ffffff'
        : p.x < 0.5
          ? '#ffd4ff'
          : '#b8e6ff';
    g.fillRect(x, y, size, size);
  }
  if (time > 1) {
    lens(
      g,
      box.width * 0.24,
      box.height * 0.13,
      box.height * 0.44,
      '255,139,222',
      0.62 + 0.26 * sin(time * 1.4),
      0
    );
    lens(
      g,
      box.width * 0.829,
      box.height * 0.8,
      box.height * 0.41,
      '102,202,255',
      0.61 + 0.28 * cos(time * 1.1),
      0
    );
  }
  g.restore();
}

export default function createBandScene(root) {
  const canvas = root.querySelector('.band-sky');
  const ctx = canvas.getContext('2d', {alpha: false});
  const planet = planetSurface();
  const rings = makeParticles(window.matchMedia('(pointer:coarse)').matches ? 6800 : 14500);
  const grains = makeTitle();
  const heading = root.querySelector('h1');
  const orb = root.querySelector('.band-planet');
  let sky,
    titleBox,
    sphere,
    width,
    height,
    frame = 0,
    previous = 0,
    time = 0,
    paused = false;

  function paint() {
    ctx.drawImage(sky, 0, 0, width, height);
    ctx.save();
    ctx.translate(sphere.x + sphere.width / 2, sphere.y + sphere.height / 2);
    const radius = sphere.width / 2;
    ctx.scale(radius, radius);
    drawPlanet(ctx, planet, rings, time);
    ctx.restore();
    drawTitle(ctx, titleBox, grains, time);
  }
  function layout() {
    const bounds = root.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const box = (el) => {
      const b = el.getBoundingClientRect();
      return {x: b.x - bounds.x, y: b.y - bounds.y, width: b.width, height: b.height};
    };
    titleBox = box(heading);
    sphere = box(orb);
    const dpr = Math.min(2, window.devicePixelRatio || 1, sqrt(3600000 / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky = backdrop(canvas.width, canvas.height, Math.random);
    paint();
  }
  function tick(now) {
    if (previous) time += Math.min(0.08, (now - previous) / 1000);
    previous = now;
    if (sky) paint();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  }
  const resize = new ResizeObserver(layout);
  resize.observe(root);
  resize.observe(heading);
  resize.observe(orb);
  layout();
  document.addEventListener('visibilitychange', sync);
  return {
    setPaused(value) {
      paused = value;
      if (paused && time < 1.6) {
        time = 1.6;
        if (sky) paint();
      }
      sync();
    },
    destroy() {
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', sync);
    },
  };
}
