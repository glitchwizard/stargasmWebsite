import {sampleMark, scatter, markScale} from './particleMark';
import {artworks} from './galleryArt';

it('keeps the original at number four and adds the particle mark at number six', () => {
  expect(artworks).toHaveLength(6);
  expect(artworks[3].name).toBe('The Mark I');
  expect(artworks[3].particleLogo).toBeFalsy();
  expect(artworks[5]).toMatchObject({name: 'The Mark II', particleLogo: true});
});

it('preserves the print pulse amplitude and halves the rate to 46 bpm', () => {
  const period = 60 / 46;
  expect(markScale(0)).toBe(1);
  expect(markScale(period / 4)).toBeCloseTo(1.035);
  expect(markScale((3 * period) / 4)).toBeCloseTo(0.965);
  expect(markScale(period)).toBeCloseTo(1);
});

it('samples the logo colors in proportion to opacity and omits transparent pixels', () => {
  const data = new Uint8ClampedArray([
    255, 0, 147, 255, 0, 255, 0, 128, 0, 0, 255, 0, 38, 136, 250, 255,
  ]);
  const mark = sampleMark({data, width: 2, height: 2}, () => 0.5);
  expect(mark.points).toHaveLength(3);
  expect(mark.points[0]).toMatchObject({x: -0.25, y: -0.25});
  expect(mark.points[2]).toMatchObject({x: 0.25, y: 0.25});
  expect(mark.red[0] / mark.blue[0]).toBeCloseTo(255 / 147);
  expect(mark.green[1] / mark.red[0]).toBeCloseTo(128 / 255);
  expect(mark.blue[2] / mark.green[2]).toBeCloseTo(250 / 136);
});

it.each([1 / 120, 1 / 60, 0.08])(
  'scatters local grains and lets trails subside after hover at %f s',
  (dt) => {
    const {
      points: [grain],
    } = sampleMark({data: [255, 0, 147, 255], width: 1, height: 1}, () => 0.5);
    const drag = Math.exp(-dt * 10);
    scatter(grain, 1, 1, dt, drag);
    expect(grain.dx).toBe(0);
    scatter(grain, 0, 0, dt, drag);
    expect(Math.hypot(grain.vx, grain.vy)).toBeGreaterThan(0.03);
    expect(Math.hypot(grain.dx, grain.dy)).toBeGreaterThan(0);
    for (let t = 0; t < 3; t += dt) scatter(grain, 1, 1, dt, drag);
    expect(Math.hypot(grain.dx, grain.dy, grain.vx, grain.vy)).toBeLessThan(0.0001);
  }
);
