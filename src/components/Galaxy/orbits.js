// The portraits sit in front of the same tilted plane as the planet's rings.
export const planet = {x: 230, y: 108, radius: 94, angle: -0.49, tilt: 0.235};
export const orbitSpeed = (radius) => 0.145 / radius ** 1.5;
const c = Math.cos(planet.angle),
  s = Math.sin(planet.angle),
  flat = Math.sin(planet.tilt);

// Undo the ring projection at an anchor, then project the tangent back
// into screen space. Grains follow the nearby ring instead of drifting at random.
export function ringFlow(x, y) {
  const dx = x - planet.x,
    dy = y - planet.y;
  const u = dx * c + dy * s,
    v = (dy * c - dx * s) / flat;
  const vx = -v * c - u * flat * s,
    vy = -v * s + u * flat * c;
  const length = Math.max(1, Math.hypot(vx, vy));
  return {tx: vx / length, ty: vy / length, band: Math.hypot(u, v) / planet.radius};
}

// A damped spring keeps its momentum as the current eases and the
// attraction to the original feature becomes dominant again.
export function followCurrent(p, x, y, dt, drag) {
  p.vx = (p.vx + (x - p.dx) * p.stiffness * dt) * drag;
  p.vy = (p.vy + (y - p.dy) * p.stiffness * dt) * drag;
  p.dx += p.vx * dt;
  p.dy += p.vy * dt;
}
