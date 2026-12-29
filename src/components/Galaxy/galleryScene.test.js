import {artworks, makeSculpture} from './galleryArt';
import {indexOfSlot, nearestSlot, placement} from './galleryScene';
import {TAU} from './math';

it('rotates by the shortest path across either end of the ring', () => {
  const n = artworks.length;
  for (const slot of [-2 * n, -0.2, 0, 1.6, n, 4 * n]) {
    artworks.forEach((_, i) => {
      const next = nearestSlot(slot, i);
      expect(indexOfSlot(next)).toBe(i);
      expect(Math.abs(next - slot)).toBeLessThanOrEqual(n / 2);
    });
  }
});

it.each([
  [390, 616],
  [812, 224],
  [820, 705],
  [1280, 516],
  [1536, 728],
  [1024, 560],
  [540, 660],
])('fits the ring in a %i x %i stage', (w, h) => {
  const positions = artworks.map((_, i) => placement(w, h, (TAU * i) / artworks.length, 0));
  positions.forEach(({x, y, size}, i) => {
    expect(x - size / 2).toBeGreaterThan(0);
    expect(x + size / 2).toBeLessThan(w);
    expect(y - size / 2).toBeGreaterThan(0);
    expect(y + size / 2).toBeLessThan(h);
    for (const other of positions.slice(i + 1)) {
      expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan((size + other.size) * 0.45);
    }
  });
  const close = placement(w, h, 0, 1);
  expect(close.size).toBeGreaterThan(positions[0].size);
  expect(close.x).toBe(w / 2);
  expect(placement(w, h, TAU / artworks.length, 1).opacity).toBe(0);
});

it('generates finite positions and colors for all four sculptures', () => {
  const art = artworks.filter((a) => a.shape);
  expect(art).toHaveLength(4);
  for (const piece of art) {
    const points = makeSculpture(piece, 1024);
    for (const values of Object.values(points)) {
      expect(values.every(Number.isFinite)).toBe(true);
    }
    expect(Math.max(...points.z) - Math.min(...points.z)).toBeGreaterThan(0.5);
  }
});
