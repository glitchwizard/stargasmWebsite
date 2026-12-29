import {clamp, ramp, TAU} from './math';
const {sin, cos, floor, min, hypot} = Math;

// The middle of the fully illuminated, centered part of the flight.
export const handoff = 0.72;
export const bandColor = '255,24,166';
export const artworkColor = '176,46,255';

export function tunnelStars(width) {
  // Independent 3D positions, so starting a flight never changes an orbit.
  return Array.from({length: width < 600 ? 1050 : 1800}, () => {
    const a = Math.random() * TAU,
      r = 0.028 + 0.58 * Math.random() ** 1.7;
    const blue = sin(3 * a + 2.2 * r) + 0.85 * Math.random() > 0.15;
    const tint = blue
      ? ['61,98,255', '39,188,255', '145,242,255']
      : ['106,55,255', '195,67,251', '255,72,197'];
    return {
      x: cos(a) * r,
      y: sin(a) * r,
      z: Math.random(),
      power: Math.random() ** 3,
      color: tint[floor(Math.random() * 3)],
    };
  });
}

export function projectTunnel(stars, width, height, x, y, t, emit) {
  const unit = hypot(width, height);
  const scale = clamp(min(width / 1190, height / 810), 0.69, 1.6);
  const drive = ramp(t, 0.06, 0.48);
  const light = ramp(t, 0.035, 0.24) * (1 - ramp(t, 0.8, 1));
  const travel = 4.6 * t * t,
    shutter = 0.007 + 0.32 * drive;
  // Project each star at the front and back of a virtual shutter
  // interval. Nearby particles form longer streaks and overtake us.
  for (const s of stars) {
    const z = 0.018 + ((s.z + 6 - travel) % 1);
    const head = unit / z,
      tail = unit / (z + shutter);
    const ax = s.x * tail,
      ay = s.y * tail;
    if (ax + x < 0 || ax + x > width || ay + y < 0 || ay + y > height) continue;
    const bx = s.x * head,
      by = s.y * head;
    const glow = light * (1 - ramp(z, 0.75, 1)) * (0.18 + 0.82 * s.power);
    if (glow < 0.01) continue;
    const w = scale * (0.4 + s.power * 1.65) * min(2, 0.65 + 0.2 / z);
    emit(ax, ay, bx, by, w, glow, s.power, s.color);
  }
}

export function captureTunnel(width, height, stars = tunnelStars(width), color = bandColor) {
  const streaks = [];
  projectTunnel(
    stars,
    width,
    height,
    width / 2,
    height / 2,
    handoff,
    (ax, ay, bx, by, w, glow, power, color) => {
      streaks.push({ax, ay, bx, by, w, glow, power, color});
    }
  );
  return {width, height, stars, streaks, color};
}
