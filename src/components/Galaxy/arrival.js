import {mix, ramp} from './math';
import {bloom, lens, streak} from './light';
import {planet} from './orbits';
import {stageWidth} from './portraits';

const {sin, cos, hypot} = Math;
const c = cos(planet.angle),
  s = sin(planet.angle);
export const duration = 1.85;

// Bend each ray from its projected head onto a moving point. The initial
// tangent is radial, the last tangent follows the target's own motion.
export function trajectory(x, y, tx, ty, t) {
  const ease = t * t * (3 - 2 * t);
  const forward = 3.6 * t * (1 - t) ** 3;
  const arc = 2.5 * t * t * (1 - t) ** 2;
  return {
    x: mix(x, tx, ease) + x * forward - (ty - y) * arc,
    y: mix(y, ty, ease) + y * forward + (tx - x) * arc,
  };
}

function destination(index, scene, time) {
  const {stage, titleBox, rings, grains, portraits} = scene;
  const scale = stage.width / stageWidth;
  const seed = index * 7919;
  if (index % 10 === 0) {
    const p = grains[seed % grains.length];
    return {x: titleBox.x + p.x * titleBox.width, y: titleBox.y + p.y * titleBox.height};
  }
  if (index % 10 < 6 && portraits) {
    const p = portraits.anchor(seed);
    return {x: stage.x + scale * p.x, y: stage.y + scale * p.y};
  }
  let u, v;
  if (index % 10 < 8) {
    const star = rings[seed % rings.length];
    const a = star.angle + time * star.speed;
    u = star.r * cos(a);
    v = star.r * sin(a) * sin(planet.tilt) + star.height;
  } else {
    // Spin the sphere in longitude as the streaks land on its visible half.
    const r = Math.sqrt((seed % 997) / 997);
    const a = seed * 2.4 + time * 0.085;
    u = r * cos(a);
    v = r * sin(a);
  }
  return {
    x: stage.x + scale * (planet.x + planet.radius * (c * u - s * v)),
    y: stage.y + scale * (planet.y + planet.radius * (s * u + c * v)),
  };
}

export function drawArrival(g, flight, scene, time, orbitTime) {
  const {width, height, target = (i) => destination(i, scene, orbitTime)} = scene;
  const cx = width / 2,
    cy = Math.min(height, window.innerHeight) / 2;
  const unit = hypot(width, cy * 2);
  const scale = unit / hypot(flight.width, flight.height);
  const tunnel = 1 - ramp(time, 0, 0.84);
  g.save();
  g.fillStyle = 'rgba(2,1,15,' + (1 - ramp(time, 0.44, 1.38)) + ')';
  g.fillRect(0, 0, width, height);
  g.translate(cx, cy);
  g.globalCompositeOperation = 'lighter';
  bloom(g, 0, 0, unit * 0.7, '39,28,188', 0.62 * tunnel);
  bloom(g, 0, 0, unit * 0.34, '48,134,255', 0.58 * tunnel);
  for (let i = 0; i < flight.streaks.length; i++) {
    const ray = flight.streaks[i];
    const t = Math.min(1, time / (1.12 + 0.48 * ray.power + (0.12 * (i % 5)) / 4));
    const {x, y} = target(i);
    const tx = x - cx,
      ty = y - cy;
    // Offscreen rays can have very distant heads. Shorten those beyond
    // the viewport without changing their angle or visible portion.
    const k = Math.min(scale, unit / hypot(ray.bx, ray.by));
    const hx = ray.bx * k,
      hy = ray.by * k;
    const head = trajectory(hx, hy, tx, ty, t);
    const tail = trajectory(hx, hy, tx, ty, Math.max(0, t - 0.045 * (1 - t)));
    const shutter = ramp(t, 0, 0.22);
    const fade = 1 - ramp(time, 1.27, duration);
    const power = ray.glow * fade;
    streak(
      g,
      mix(ray.ax * scale, tail.x, shutter),
      mix(ray.ay * scale, tail.y, shutter),
      head.x,
      head.y,
      ray.w * (1 - 0.68 * t),
      power,
      ray.power,
      ray.color
    );
    // Streaks split into grains as the shutter closes. Their spread
    // contracts to zero over the live destination.
    g.fillStyle = 'rgb(' + ray.color + ')';
    g.globalAlpha = fade * shutter * (0.25 + 0.75 * ray.glow);
    const spread = unit * 0.047 * Math.sin(Math.PI * t) ** 2;
    const size = 1 + ray.power * 1.9;
    g.fillRect(head.x, head.y, size, size);
    for (let j = 1; j <= 5 && t < 1; j++) {
      const a = i * 71 + j * 2.4 + t * 1.8;
      const r = spread * j * 0.2;
      g.fillRect(head.x + cos(a) * r, head.y + sin(a) * r, 0.72 + ray.power, 0.72 + ray.power);
    }
  }
  g.globalAlpha = 1;
  bloom(g, 0, 0, unit * 0.095, flight.color, 0.98 * tunnel);
  bloom(g, 0, 0, unit * 0.026, '212,239,255', 0.93 * tunnel);
  lens(g, 0, 0, unit * 0.08, '106,208,255', 0.76 * tunnel, 0);
  g.restore();
}
