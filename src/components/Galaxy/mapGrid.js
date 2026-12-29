import {surface} from './light';
import {PI, TAU, clamp} from './math';

const {abs, sin, cos, max, sqrt} = Math;

// The map is a separate layer that only changes with the camera.
export default function mapGrid(atlas, canvas, {width, height, cx, cy, R, flat, tilt, dpr, yaw}) {
  const grid = atlas || surface(canvas.width, canvas.height),
    g = grid.getContext('2d');
  if (grid.width !== canvas.width || grid.height !== canvas.height) {
    grid.width = canvas.width;
    grid.height = canvas.height;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, grid.width, grid.height);
  g.save();
  g.scale(dpr, dpr);
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  g.scale(R, R * flat);
  const line = (ink, weight, dash = []) => {
    g.lineWidth = weight / R;
    g.setLineDash(dash.map((q) => q / R));
    g.strokeStyle = ink;
    g.stroke();
  };
  // Orthographic polar plane with a second rim and vertical bridging ribs.
  const edge = 0.85;
  for (let i = 1; i <= 8; i++) {
    const r = (edge * i) / 8;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    line(
      i === 8 ? '#8bcaff99' : i % 2 ? '#9895ff61' : '#8aaafc71',
      i === 8 ? 1.5 : 1,
      i % 2 ? [2, 6] : []
    );
  }
  for (let i = 0; i < 24; i++) {
    const t = (i * PI) / 12 + yaw,
      u = cos(t),
      v = sin(t);
    g.beginPath();
    g.moveTo(0.025 * u, 0.025 * v);
    g.lineTo(u * edge, v * edge);
    line(
      i % 3 === 0 ? '#ada7ff70' : '#929aff48',
      i % 3 === 0 ? 1.1 : 0.95,
      i % 3 === 0 ? [] : [3, 5]
    );
    g.beginPath();
    g.moveTo(edge * u, edge * v);
    g.lineTo(edge * u, edge * v + 0.029);
    line('#688be35f', 1);
    if (i % 3 === 0) {
      g.beginPath();
      g.arc(0, 0, edge + 0.017, t + 0.016, t + 0.23);
      line('#9feaff99', 1.45);
    }
    if (i % 2 === 0 && width > 580 && height > 450) {
      const x = 0.923 * u,
        y = 0.923 * v;
      const sx = cx + R * (x * cos(tilt) - y * flat * sin(tilt)),
        sy = cy + R * (x * sin(tilt) + y * flat * cos(tilt));
      if (sx < 42 || sx > width - 42 || sy < height * 0.105 || sy > height * 0.89) continue;
      if (sy < height * 0.21 && abs(sx - width * 0.5) < width * 0.15) continue;
      g.save();
      g.translate(x, y);
      g.scale(1 / R, 1 / (R * flat));
      g.rotate(-tilt);
      g.fillStyle = '#93acd7cf';
      g.font = '10px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String((i * 15 + 90) % 360).padStart(3, '0') + '°', 0, 0);
      g.restore();
    }
  }
  g.beginPath();
  g.arc(0, 0.029, edge, 0, TAU);
  line('#6e9eff66', 1, [6, 3]);
  for (let i = 0; i < 360; i++) {
    const u = cos((i * PI) / 180 + yaw),
      v = sin((i * PI) / 180 + yaw);
    const t = edge + (i % 15 === 0 ? 0.037 : i % 5 === 0 ? 0.021 : 0.009);
    g.beginPath();
    g.moveTo(u * edge, v * edge);
    g.lineTo(u * t, v * t);
    line(i % 5 === 0 ? '#afdfffab' : '#91c6ff73', i % 5 === 0 ? 1.3 : 1);
  }
  g.restore();
  const xpad = clamp(width * 0.033, 19, 55);
  g.strokeStyle = '#a9c8ff6b';
  g.lineWidth = 1;
  if (width > 630 && height > 480) {
    g.beginPath();
    const mid = height * 0.529;
    for (const x of [xpad, width - xpad]) {
      const dir = x < width * 0.5 ? 1 : -1;
      for (let j = -12; j <= 12; j++) {
        const y = mid + j * 8;
        g.moveTo(x, y);
        g.lineTo(x + dir * (j % 4 === 0 ? 8 : 3), y);
      }
      g.moveTo(x + dir * 17, mid - 3);
      g.lineTo(x + dir * 12, mid);
      g.lineTo(x + dir * 17, mid + 3);
    }
    g.stroke();
    g.translate(width - xpad - 25, height - clamp(height * 0.071, 34, 80));
    g.rotate(tilt);
    g.beginPath();
    g.ellipse(0, 0, 25, 25 * flat, 0, 0, TAU);
    g.stroke();
    const u = cos(yaw),
      v = sin(yaw);
    for (const [x, y, color] of [
      [32 * u, 32 * v * flat, '#9acfff'],
      [-32 * v, 32 * u * flat, '#c9b4fc'],
      [0, -32 * sqrt(1 - flat * flat), '#fa8ed9'],
    ]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(x, y);
      g.strokeStyle = color;
      g.stroke();
      g.beginPath();
      g.arc(x, y, 2.1, 0, TAU);
      g.fillStyle = color;
      g.fill();
    }
  }
  // Leave room for the wordmark and the lower map legend.
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  for (const [y, w, h] of [
    [0.093, 0.164, 0.111],
    [0.94, 0.265, 0.054],
  ]) {
    g.save();
    g.translate(width * 0.5, height * y);
    g.scale(max(width * w, 118), max(height * h, 34));
    const mask = g.createRadialGradient(0, 0, 0.4, 0, 0, 1);
    mask.addColorStop(0, '#000');
    mask.addColorStop(1, '#0000');
    g.fillStyle = mask;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  g.restore();
  return grid;
}
