import {followCurrent, planet, ringFlow} from './orbits';
import {makeCurrent, orbitPosition} from './current';
import {bandTunnel, handoff, projectTunnel} from './tunnel';
import {trajectory} from './arrival';

it('circulates from the ring through the moving right and left samples and behind the planet', () => {
  const left = {x: 114, y: 120, dx: 1, dy: -1, red: 240, green: 70, blue: 210};
  const right = {...left, x: 332, y: 95};
  const [p] = makeCurrent([left, right]);
  const at = (t) => orbitPosition(p, t, 94);
  expect(at(0)).toEqual(p.entry);
  expect(at(0.24)).toEqual({x: 333, y: 188});
  right.dx = 5;
  expect(at(0.24).x).toBe(337);
  expect(at(0.4).x).toBeCloseTo((337 + 115) / 2);
  expect(at(0.56)).toEqual({x: 115, y: 213});
  expect(at(0.77)).toEqual(p.exit);
  for (const boundary of [0.2, 0.28, 0.52, 0.6, 0.77, 1]) {
    const prev = at(boundary - 1e-6),
      next = at(boundary % 1);
    expect(Math.hypot(prev.x - next.x, prev.y - next.y)).toBeLessThan(0.01);
  }
});

it('aligns the current with the projected ring at the right edge', () => {
  const r = 1.82 * planet.radius;
  const flow = ringFlow(
    planet.x + r * Math.cos(planet.angle),
    planet.y + r * Math.sin(planet.angle)
  );
  expect(flow.tx).toBeCloseTo(-Math.sin(planet.angle));
  expect(flow.ty).toBeCloseTo(Math.cos(planet.angle));
  expect(flow.band).toBeCloseTo(1.82);
});

it.each([1 / 120, 1 / 60, 0.07])(
  'settles a displaced grain at its feature with a %f second step',
  (dt) => {
    for (const stiffness of [64, 145]) {
      const p = {vx: 0, vy: 0, dx: 0, dy: 0, stiffness};
      const drag = Math.exp(-dt * 11);
      followCurrent(p, 6, -4, dt, drag);
      expect(p.dx).toBeGreaterThan(0);
      expect(p.dy).toBeLessThan(0);
      for (let elapsed = 0; elapsed < 3; elapsed += dt) followCurrent(p, 0, 0, dt, drag);
      expect(Math.hypot(p.dx, p.dy, p.vx, p.vy)).toBeLessThan(0.001);
    }
  }
);

it('uses identical tunnel streaks at both ends of the reversible transition', () => {
  const stars = [{x: 0.04, y: -0.06, z: 0.9, power: 0.7, color: '255,62,157'}];
  const flight = bandTunnel(800, 640, stars);
  expect(flight.streaks).toHaveLength(1);
  const ray = flight.streaks[0];
  expect(trajectory(ray.bx, ray.by, 56, 99, 0)).toEqual({x: ray.bx, y: ray.by});
  expect(trajectory(ray.bx, ray.by, 56, 99, 1)).toEqual({x: 56, y: 99});
  const draw = jest.fn();
  projectTunnel(flight.stars, 800, 640, 400, 320, handoff, draw);
  expect(draw).toHaveBeenCalledWith(
    ray.ax,
    ray.ay,
    ray.bx,
    ray.by,
    ray.w,
    ray.glow,
    ray.power,
    ray.color
  );
});
