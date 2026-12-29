import {clamp, mix, PI, ramp} from './math';
import {planet, orbitSpeed} from './orbits';

const {sin, cos} = Math;
const c = cos(planet.angle),
  s = sin(planet.angle),
  flat = sin(planet.tilt);

// A step is the spacing between successive grains. The back half of the
// ellipse covers exactly PI radians, so it sets the clock for the whole path.
const halfRing = 64;
// Allow the longer paths around the shoulders and across the gap enough
// steps to stay within the ring's speed range away from the joins.
const approach = 64,
  crossing = 80,
  departure = 88;

function cubic(a, b, c, d, t) {
  const v = 1 - t;
  return v * v * v * a + 3 * t * v * (v * b + t * c) + t * t * t * d;
}

function onRing(radius, angle) {
  const x = radius * cos(angle),
    y = radius * flat * sin(angle);
  return {x: planet.x + x * c - y * s, y: planet.y + x * s + y * c};
}

// Both faces have the same sampling grid but different silhouettes. Group
// neighbouring scan lines when needed so each sample belongs to one path.
function tracks(rows, count) {
  const lines = Array.from({length: count}, () => []);
  const keys = [...rows.keys()].sort((a, b) => a - b);
  keys.forEach((key, i) => lines[Math.floor((i * count) / keys.length)].push(...rows.get(key)));
  for (const line of lines) line.sort((a, b) => b.x - a.x);
  return lines;
}

export function makeCurrent(sites) {
  const faces = [new Map(), new Map()];
  for (const site of sites) {
    const rows = faces[site.face];
    if (!rows.has(site.row)) rows.set(site.row, []);
    rows.get(site.row).push(site);
  }
  const count = Math.min(faces[0].size, faces[1].size);
  if (!count) return [];
  const [left, right] = faces.map((rows) => tracks(rows, count));
  return right.map((row, i) => {
    const lane = (i % 3) - 1 + (Math.random() + Math.random() - 1) * 0.44;
    const r = [1.595, 1.82, 2.06][i % 3] + (Math.random() - 0.5) * 0.045;
    const radius = planet.radius * r;
    const bridge = approach + row.length - 1;
    const across = bridge + crossing;
    const leave = across + left[i].length - 1;
    const ring = leave + departure;
    const length = ring + halfRing;
    // A cubic's endpoint derivative is three times its handle. Match
    // the projected tangent in both magnitude and direction at each join.
    const handle = (radius * flat * PI) / (3 * halfRing);
    const grains = Array.from({length}, (_, j) => {
      // Keep a grain's relative brightness as it moves into a face.
      // Only the brightest grains remain visible in the open stream.
      const energy = Math.random();
      return {
        offset: j + 0.1 + Math.random() * 0.8,
        light: 0.45 + energy ** 2 * 1.65,
        glow: energy ** 38,
      };
    });
    return {
      right: row,
      left: left[i],
      lane,
      radius,
      bridge,
      across,
      leave,
      ring,
      length,
      grains,
      entry: onRing(radius, 0),
      exit: onRing(radius, PI),
      hx: -s * handle,
      hy: c * handle,
      speed: (orbitSpeed(r) * halfRing) / PI,
    };
  });
}

// Samples describe the light field, not permanent particles. Each grain
// moves through adjacent sites and inherits their color and hover displacement.
function throughFace(row, offset, out) {
  const i = Math.floor(offset),
    f = offset - i;
  const a = row[i],
    b = row[i + 1];
  out.x = mix(a.px, b.px, f);
  out.y = mix(a.py, b.py, f);
  out.red = mix(a.red, b.red, f);
  out.green = mix(a.green, b.green, f);
  out.blue = mix(a.blue, b.blue, f);
  out.heat = mix(a.heat, b.heat, f);
  out.bound = 1;
}

export function sampleCurrent(path, t, out) {
  const {right, left, bridge, across, leave, ring, radius, entry, exit, hx, hy, lane} = path;
  let site, distance;
  if (t < approach) {
    const u = t / approach;
    site = right[0];
    out.x = cubic(entry.x, entry.x + hx * approach, 442 + lane * 12, site.px, u);
    out.y = cubic(entry.y, entry.y + hy * approach, site.py - 37, site.py, u);
    distance = approach - t;
  } else if (t < bridge) {
    throughFace(right, t - approach, out);
    return;
  } else if (t < across) {
    const u = (t - bridge) / crossing;
    const a = right[right.length - 1],
      b = left[0];
    const x = mix(a.px, b.px, u);
    const gap = clamp(1 - ((x - planet.x) / 96) ** 2);
    const y = 249 + lane * 15 - (x - planet.x) * 0.41 + sin(x * 0.033 + lane) * 8;
    out.x = x;
    out.y = mix(mix(a.py, b.py, u), y, gap * gap * 4 * u * (1 - u));
    site = u < 0.5 ? a : b;
    distance = Math.min(t - bridge, across - t);
  } else if (t < leave) {
    throughFace(left, t - across, out);
    return;
  } else if (t < ring) {
    const u = (t - leave) / departure;
    site = left[left.length - 1];
    out.x = cubic(site.px, 53 + lane * 7, exit.x + hx * departure, exit.x, u);
    out.y = cubic(site.py, site.py + 52, exit.y + hy * departure, exit.y, u);
    distance = t - leave;
  } else {
    const point = onRing(radius, PI + ((t - ring) * PI) / halfRing);
    out.x = point.x;
    out.y = point.y;
    out.bound = 0;
    return;
  }
  out.bound = 1 - ramp(distance, 0, 1);
  if (out.bound > 0) {
    out.red = site.red;
    out.green = site.green;
    out.blue = site.blue;
    out.heat = site.heat;
  }
}

export function drawCurrent(paths, time, plot) {
  const point = {},
    prev = {};
  for (const path of paths) {
    const travel = time * path.speed;
    for (const grain of path.grains) {
      const t = (grain.offset + travel) % path.length;
      if (
        grain.glow < 0.01 &&
        (t < approach - 1 || (t > path.bridge + 1 && t < path.across - 1) || t > path.leave + 1)
      )
        continue;
      sampleCurrent(path, t, point);
      const {x, y, bound} = point;
      if (bound > 0) {
        const light = grain.light * (1 + 0.66 * point.heat);
        plot(
          x,
          y,
          bound * (point.red * light + point.heat * 22),
          bound * (point.green * light + point.heat * 34),
          bound * (point.blue * light + point.heat * 38)
        );
        if (bound === 1) continue;
      }
      const behind = t >= path.ring;
      if (behind && (x - planet.x) ** 2 + (y - planet.y) ** 2 < planet.radius ** 2) continue;
      const side = ramp(x, 177, 289);
      const gap = t > path.bridge && t < path.across ? clamp(1 - ((x - planet.x) / 68) ** 2) : 0;
      const power = (1 - bound) * grain.glow * (behind ? 0.44 : 1 + gap);
      const red = (262 - 186 * side) * power,
        green = (74 + 121 * side) * power,
        blue = (201 + 59 * side) * power;
      plot(x, y, red, green, blue);
      if (grain.glow < 0.45) continue;
      sampleCurrent(path, (t + path.length - 0.42 * path.speed) % path.length, prev);
      for (let j = 1; j <= 6; j++) {
        const a = (7 - j) * 0.066;
        plot(mix(x, prev.x, j / 6), mix(y, prev.y, j / 6), a * red, a * green, a * blue);
      }
    }
  }
}
