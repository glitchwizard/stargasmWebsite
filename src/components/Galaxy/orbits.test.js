import {followCurrent, orbitSpeed, planet, ringFlow} from './orbits';
import {drawCurrent, makeCurrent, sampleCurrent} from './current';
import {captureTunnel, handoff, projectTunnel} from './tunnel';
import {trajectory} from './arrival';

function routes() {
  const sites = [];
  for (let row = 0; row < 3; row++) {
    for (let face = 0; face < 2; face++) {
      for (let j = 0; j < 4; j++) {
        const x = face * 200 + 112 + j;
        sites.push({face, row, x, px: x, py: 180 + row, heat: 0, red: 240, green: 70, blue: 210});
      }
    }
  }
  return makeCurrent(sites);
}

function at(path, t) {
  const result = {};
  sampleCurrent(path, (t + path.length) % path.length, result);
  return result;
}

it('matches each ring’s projected velocity on departure and re-entry', () => {
  for (const p of routes()) {
    const omega = orbitSpeed(p.radius / planet.radius);
    const speed = p.radius * Math.sin(planet.tilt) * omega;
    const dt = 0.001;
    for (const [join, sign] of [
      [0, 1],
      [p.ring, -1],
    ]) {
      const point = at(p, join);
      for (const direction of [-1, 1]) {
        const delta = direction * dt;
        const near = at(p, join + delta * p.speed);
        expect((near.x - point.x) / delta).toBeCloseTo(-sign * Math.sin(planet.angle) * speed, 2);
        expect((near.y - point.y) / delta).toBeCloseTo(sign * Math.cos(planet.angle) * speed, 2);
      }
    }
    const back = at(p, p.ring + (p.speed * Math.PI) / (2 * omega));
    expect(back.x).toBeCloseTo(
      planet.x + Math.sin(planet.angle) * p.radius * Math.sin(planet.tilt)
    );
    expect(back.y).toBeCloseTo(
      planet.y - Math.cos(planet.angle) * p.radius * Math.sin(planet.tilt)
    );
  }
});

it('carries one grain through every site on the right, across to the left and back into orbit', () => {
  const [path] = routes();
  const grain = path.grains[0];
  const after = (seconds) => at(path, grain.offset + seconds * path.speed);
  for (const [row, end] of [
    [path.right, path.bridge],
    [path.left, path.leave],
  ]) {
    row.forEach((site, i) => {
      const arrival = (end - row.length + 1 + i - grain.offset) / path.speed;
      expect(after(arrival).x).toBeCloseTo(site.px);
      expect(after(arrival).y).toBeCloseTo(site.py);
      if (i < row.length - 1) expect(after(arrival + 0.5 / path.speed).x).toBeLessThan(site.px);
    });
  }
  const reentry = after((path.ring - grain.offset) / path.speed);
  expect(reentry.x).toBeCloseTo(path.exit.x);
  expect(reentry.y).toBeCloseTo(path.exit.y);
  expect(after(path.length / path.speed).x).toBeCloseTo(after(0).x);
});

it('replaces the grain at a feature and follows the feature when hovered', () => {
  const [path] = routes();
  path.grains = [
    {offset: 0, light: 0.5, glow: 0.1},
    {offset: 1, light: 1.5, glow: 0.1},
  ];
  const site = path.right[2];
  function redAtFeature(steps) {
    const hits = [];
    drawCurrent([path], steps / path.speed, (x, y, red) => {
      if (Math.abs(x - site.px) < 1e-6 && Math.abs(y - site.py) < 1e-6) hits.push(red);
    });
    expect(hits).toHaveLength(1);
    return hits[0];
  }
  const arrival = path.bridge - 2;
  expect(redAtFeature(arrival)).toBeCloseTo(1.5 * site.red);
  expect(redAtFeature(arrival + 1)).toBeCloseTo(0.5 * site.red);
  site.px += 2;
  site.red = 120;
  site.heat = 0.75;
  expect(redAtFeature(arrival + 1)).toBeCloseTo(
    0.5 * site.red * (1 + 0.66 * site.heat) + site.heat * 22
  );
});

it('includes every feature once when the two silhouettes have different heights', () => {
  const sites = [
    {face: 0, row: 0, x: 101},
    {face: 0, row: 1, x: 102},
    {face: 0, row: 2, x: 100},
    {face: 1, row: 1, x: 320},
    {face: 1, row: 2, x: 321},
  ];
  const paths = makeCurrent(sites);
  const samples = paths.flatMap(({right, left}) => [...right, ...left]);
  expect(samples).toHaveLength(sites.length);
  expect(new Set(samples)).toEqual(new Set(sites));
  expect(makeCurrent(sites.slice(0, 3))).toEqual([]);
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
  const flight = captureTunnel(800, 640, stars);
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
