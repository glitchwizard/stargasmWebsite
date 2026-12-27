import {clamp, mix, PI, ramp, TAU} from './math';
import {planet} from './orbits';

const {sin, cos} = Math;
const c = cos(planet.angle),
  s = sin(planet.angle),
  flat = sin(planet.tilt);

// Both ends of the stream meet the same projected ring. The far side
// passes behind the sphere and brings each grain back to the right.
function onRing(r, a) {
  const x = r * cos(a),
    y = r * flat * sin(a);
  return {x: planet.x + x * c - y * s, y: planet.y + x * s + y * c};
}

function cubic(a, b, c, d, t) {
  const v = 1 - t;
  return v * v * v * a + 3 * t * v * (v * b + t * c) + t * t * t * d;
}

// Settle into two real, moving portrait samples along the way. The short
// pauses keep the faces legible between the faster sweeps across the gap.
export function orbitPosition(p, t, top) {
  const {right, left, entry, exit, lane, radius} = p;
  const rx = right.x + right.dx,
    ry = top + right.y + right.dy;
  const lx = left.x + left.dx,
    ly = top + left.y + left.dy;
  if (t < 0.2) {
    const v = t / 0.2,
      u = v + v * v * (1 - v);
    return {
      x: cubic(entry.x, entry.x + 24, 442 + lane * 12, rx, u),
      y: cubic(entry.y, entry.y + 45, ry - 37, ry, u),
    };
  }
  if (t < 0.28) return {x: rx, y: ry};
  if (t < 0.52) {
    const u = ramp(t, 0.28, 0.52);
    const x = mix(rx, lx, u);
    const gap = clamp(1 - ((x - planet.x) / 96) ** 2);
    // A bundle of gently curving filaments narrows between the portraits.
    const y = mix(ry, ly, u);
    const bridge = 249 + lane * 15 - (x - planet.x) * 0.41 + sin(x * 0.033 + lane) * 8;
    return {x, y: mix(y, bridge, gap * gap * 4 * u * (1 - u))};
  }
  if (t < 0.6) return {x: lx, y: ly};
  if (t < 0.77) {
    const v = (t - 0.6) / 0.17,
      u = v * v * (2 - v);
    return {
      x: cubic(lx, 53 + lane * 7, exit.x - 27, exit.x, u),
      y: cubic(ly, ly + 52, exit.y + 51, exit.y, u),
    };
  }
  return onRing(radius, PI + ((t - 0.77) / 0.23) * PI);
}

export function makeCurrent(particles) {
  // Brighter sites catch more grains. Their positions track the springs
  // and hover response, so the stream actually joins the moving features.
  const sites = [[], []];
  for (const p of particles) {
    if (p.y < 223 && p.red + p.green + p.blue > 280) {
      sites[p.x < planet.x ? 0 : 1].push(p);
    }
  }
  if (sites.some((list) => !list.length)) return [];
  const sample = (list) => list[Math.floor(Math.random() * list.length)];
  return Array.from({length: 5200}, (_, i) => {
    const lane = (i % 3) - 1 + (Math.random() + Math.random() - 1) * 0.44;
    const radius = planet.radius * ([1.59, 1.82, 2.06][i % 3] + (Math.random() - 0.5) * 0.045);
    return {
      right: sample(sites[1]),
      left: sample(sites[0]),
      lane,
      radius,
      entry: onRing(radius, 0),
      exit: onRing(radius, PI),
      phase: Math.random(),
      speed: 1 / (11 + Math.random() * 6),
      power: 0.22 + Math.random() ** 4,
    };
  });
}

export function drawCurrent(current, time, top, plot) {
  for (const p of current) {
    const t = (p.phase + time * p.speed) % 1;
    const {x, y} = orbitPosition(p, t, top);
    if (t >= 0.77 && (x - planet.x) ** 2 + (y - planet.y) ** 2 < planet.radius ** 2) continue;
    const side = ramp(x, 177, 289);
    const inFace =
      ramp(t, 0.09, 0.2) * (1 - ramp(t, 0.28, 0.36)) +
      ramp(t, 0.44, 0.52) * (1 - ramp(t, 0.6, 0.7));
    const pulse = Math.max(0, cos(5 * TAU * (t - time * 0.074) + p.lane * 0.7)) ** 6;
    // Keep the transfer leg visible across the dark gap without washing
    // out the high-contrast features at either end.
    const crossing = t > 0.28 && t < 0.52 ? clamp(1 - ((x - planet.x) / 68) ** 2) : 0;
    const power =
      p.power *
      (0.76 + 1.02 * pulse) *
      (1 - 0.83 * inFace) *
      (t >= 0.77 ? 0.46 : 1 + 0.95 * crossing);
    const red = (262 - 186 * side) * power;
    const green = (74 + 121 * side) * power;
    const blue = (201 + 59 * side) * power;
    plot(x, y, red, green, blue);
    if (p.power < 0.68 || inFace > 0.92) continue;
    const prev = orbitPosition(p, (t + 1 - 0.047 * p.speed) % 1, top);
    for (let j = 1; j <= 6; j++) {
      const a = (7 - j) * 0.076;
      plot(mix(x, prev.x, j / 6), mix(y, prev.y, j / 6), a * red, a * green, a * blue);
    }
  }
}
