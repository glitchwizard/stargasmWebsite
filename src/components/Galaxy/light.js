import {PI, mix} from './math';
const {floor, max, min, pow} = Math;
export const spectra = [
  '255,42,165',
  '255,96,211',
  '158,75,255',
  '60,132,255',
  '51,198,255',
  '222,207,255',
];
export function surface(w, h = w) {
  const cnv = document.createElement('canvas');
  cnv.width = w;
  cnv.height = h;
  return cnv;
}
export function bloom(g, x, y, r, rgb, power = 1) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [offset, k] of [
    [0, 1],
    [0.09, 0.78],
    [0.24, 0.4],
    [0.5, 0.135],
    [0.76, 0.037],
    [1, 0],
  ]) {
    grad.addColorStop(offset, 'rgba(' + rgb + ',' + power * k + ')');
  }
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
export function streak(g, ax, ay, bx, by, w, glow, power, color) {
  g.strokeStyle = 'rgb(' + color + ')';
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(bx, by);
  g.lineWidth = w * 6;
  g.globalAlpha = glow * 0.105;
  g.stroke();
  g.lineWidth = w;
  g.globalAlpha = glow * 0.92;
  g.stroke();
  if (power > 0.55) {
    g.beginPath();
    g.moveTo(mix(ax, bx, 0.42), mix(ay, by, 0.42));
    g.lineTo(bx, by);
    g.strokeStyle = '#eafaff';
    g.lineWidth = w * 0.52;
    g.globalAlpha = glow * 0.9;
    g.stroke();
  }
}
export function lens(g, x, y, size, color, alpha = 1, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.globalAlpha = alpha;
  bloom(g, 0, 0, size * 0.85, color, 0.42);
  for (const s of [1, 0.69]) {
    g.save();
    g.scale(s, 0.032);
    bloom(g, 0, 0, size, color);
    g.restore();
    g.rotate(PI / 2);
  }
  bloom(g, 0, 0, size * 0.23, color);
  bloom(g, 0, 0, size * 0.13, '255,255,255');
  g.restore();
}
// Deposit the actual projected particles into several light buffers.
// The small buffers bloom when enlarged, the full resolution one keeps
// the individual pinpoints. No image of the spiral is stored or rotated.
export function lightLayer(w, h) {
  const source = surface(w, h),
    g = source.getContext('2d');
  const im = g.createImageData(w, h),
    pixels = im.data;
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  return {w, h, source, g, im, pixels, values: new Float32Array(w * h * 3)};
}
export function splat(layer, x, y, disk, i, v) {
  const a = layer.values,
    j = (floor(y) * layer.w + floor(x)) * 3;
  const u = x - floor(x),
    f = y - floor(y),
    lo = v * (1 - f),
    hi = v * f;
  const r = disk.red[i],
    g = disk.green[i],
    b = disk.blue[i];
  let k = j,
    t = lo * (1 - u);
  a[k] += r * t;
  a[k + 1] += g * t;
  a[k + 2] += b * t;
  k += 3;
  t = lo * u;
  a[k] += r * t;
  a[k + 1] += g * t;
  a[k + 2] += b * t;
  k = j + layer.w * 3;
  t = hi * (1 - u);
  a[k] += r * t;
  a[k + 1] += g * t;
  a[k + 2] += b * t;
  k += 3;
  t = hi * u;
  a[k] += r * t;
  a[k + 1] += g * t;
  a[k + 2] += b * t;
}
export function expose(g, layer, ceiling, width, height) {
  const {values, pixels, source, im} = layer;
  for (let j = 0, i = 0; i < values.length; i += 3, j += 4) {
    const r = values[i],
      gr = values[i + 1],
      b = values[i + 2];
    const f = ceiling / (ceiling + max(r, b, gr));
    pixels[j] = r * f;
    pixels[j + 1] = gr * f;
    pixels[j + 2] = b * f;
  }
  layer.g.putImageData(im, 0, 0);
  g.drawImage(source, 0, 0, width, height);
}
export function backdrop(w, h, random) {
  const sky = surface(w, h),
    g = sky.getContext('2d');
  g.fillStyle = '#02020b';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  const light = min(w, h * 1.6);
  bloom(g, w * 0.34, h * 0.48, light * 0.63, '38,10,91', 0.49);
  bloom(g, w * 0.76, h * 0.49, light * 0.63, '12,22,84', 0.43);
  for (let i = 0; i < 34; i++) {
    const x = random() * w,
      y = random() * h;
    bloom(
      g,
      x,
      y,
      light * (0.035 + random() * 0.17),
      i % 2 ? '73,20,129' : '28,46,144',
      random() * 0.075
    );
  }
  for (let i = 0; i < (w * h) / 285; i++) {
    const x = random() * w,
      y = random() * h,
      s = pow(random(), 6),
      d = (0.66 + s * 1.87) * max(1, w / 2400);
    const tint = i % 7 === 0 ? spectra[1] : i % 3 === 0 ? '124,154,255' : '213,218,255';
    g.globalAlpha = 0.15 + 0.67 * random();
    g.fillStyle = 'rgb(' + tint + ')';
    g.fillRect(x, y, d, d);
    if (s > 0.81) bloom(g, x, y, d * 3.5, tint, 0.33);
  }
  return sky;
}
