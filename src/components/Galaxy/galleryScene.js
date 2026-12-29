import {artworks, makeSculpture, createPainter} from './galleryArt';
import createParticleMark, {markScale} from './particleMark';
import {backdrop, bloom, lens} from './light';
import {captureTunnel, artworkColor} from './tunnel';
import {drawArrival, duration} from './arrival';
import {clamp, mix, ramp, TAU} from './math';

const {cos, sin, min, max, abs, exp} = Math;
const count = artworks.length;
export const indexOfSlot = (slot) => ((slot % count) + count) % count;

// Use an unbounded angle so the two ends of the collection meet without a jump.
export function nearestSlot(position, index) {
  return index + count * Math.round((position - index) / count);
}

function orbit(width, height, angle) {
  const depth = 0.5 + 0.5 * cos(angle);
  const narrow = clamp((1.12 - width / height) / 0.55);
  const radius = min(width * (0.38 - narrow * 0.053), height * 0.96);
  const span = height * (0.715 + narrow * 0.02);
  // Foreshorten the far side of the orbit without squaring off the ellipse.
  const a = angle + (0.18 + 0.4 * narrow) * sin(angle);
  return {x: radius * sin(a), y: height * 0.95 - (span * (1 - cos(a))) / 2, depth};
}

export function placement(width, height, angle, zoom) {
  const {x, y, depth} = orbit(width, height, angle);
  const mobile = clamp((1.12 - width / height) / 0.55);
  const front = min(width * (0.46 + 0.24 * mobile), height * 0.74);
  const d = front * (0.25 + 0.75 * depth ** (3.5 + 1.7 * mobile));
  const focus = zoom * ramp(depth, 0.77, 1);
  return {
    x: width / 2 + x * (1 + 0.43 * zoom) * (1 - focus),
    y: mix(y - 0.49 * d, height * 0.49, focus),
    size: mix(d, min(width * 0.99, height * 1.09), focus),
    base: y,
    depth,
    angle,
    opacity: mix(0.67 + 0.33 * depth, ramp(depth, 0.77, 1), zoom),
  };
}

// A luminous rail sits just below the sculptures. Separate fine dust
// drifts along the same perspective curve as the moving plinths.
function drawOrbit(g, w, h, time, rotation, opacity, dust) {
  if (opacity <= 0) return;
  g.save();
  g.translate(w / 2, 0);
  g.globalCompositeOperation = 'lighter';
  const tint = g.createLinearGradient(-w * 0.38, 0, w * 0.38, 0);
  tint.addColorStop(0, '#ff55bf');
  tint.addColorStop(0.44, '#9061ff');
  tint.addColorStop(1, '#49bfff');
  g.strokeStyle = tint;
  for (const [scale, alpha] of [
    [1.09, 0.12],
    [1.025, 0.24],
    [1, 0.64],
    [0.94, 0.13],
  ]) {
    g.beginPath();
    for (let i = 0; i <= 240; i++) {
      const p = orbit(w, h, (i * TAU) / 240);
      g.lineTo(p.x * scale, (p.y - h * 0.65) * scale + h * 0.65);
    }
    g.globalAlpha = alpha * opacity;
    g.lineWidth = scale === 1 ? 1.1 : 0.8;
    g.stroke();
  }
  g.fillStyle = tint;
  for (const grain of dust) {
    const p = orbit(w, h, grain.a + time * grain.speed - rotation);
    const k = 1 + grain.spread;
    const x = p.x * k,
      y = (p.y - h * 0.65) * k + h * 0.65;
    const size = (0.42 + 1.43 * grain.light) * (0.52 + p.depth * 0.6);
    g.globalAlpha = opacity * (0.12 + grain.light * 0.75);
    g.fillRect(x, y, size, size);
  }
  g.restore();
}

function drawBase(g, p, tone, alpha) {
  if (alpha <= 0) return;
  const y = p.base - p.y;
  g.save();
  g.globalAlpha = alpha;
  g.translate(0, y);
  g.scale(1, 0.18);
  bloom(g, 0, 0, p.size * 0.46, tone, 0.58);
  g.strokeStyle = 'rgb(' + tone + ')';
  for (const r of [0.18, 0.215, 0.29]) {
    g.beginPath();
    g.ellipse(0, 0, p.size * r, p.size * r, 0, 0, TAU);
    g.lineWidth = 1.5;
    g.globalAlpha = alpha * (r === 0.215 ? 0.78 : 0.34);
    g.stroke();
  }
  g.restore();
  lens(g, 0, y, p.size * 0.24, tone, alpha);
}

export default function createGalleryScene(root, flight) {
  const stage = root.querySelector('.gallery-stage');
  const canvas = root.querySelector('canvas');
  const g = canvas.getContext('2d', {alpha: false});
  const logo = root.querySelector('img');
  const buttons = [...stage.querySelectorAll('button')];
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const grains = artworks.map((piece) =>
    makeSculpture(piece, window.innerWidth < 600 ? 51000 : 89000)
  );
  const paint = createPainter();
  let particleMark;
  const dust = Array.from({length: 2700}, () => ({
    a: Math.random() * TAU,
    speed: 0.045 + Math.random() * 0.026,
    spread: (Math.random() + Math.random() - 1) * (0.02 + Math.random() ** 3 * 0.25),
    light: Math.random() ** 4,
  }));
  let width,
    height,
    top,
    h,
    sky,
    frame,
    previous,
    time = 0;
  let tunnel = flight,
    formation = flight ? 0 : duration,
    returning = null;
  let angle = 0,
    goal = 0,
    zoom = 0,
    focus = false,
    paused = false,
    dragging = false;
  let pointer = null,
    px = 0,
    py = 0;

  function draw(dt = 0) {
    if (!sky) return;
    const ease = paused ? 1 : 1 - exp(-dt * 8.5);
    if (!dragging) angle = mix(angle, goal, ease);
    const zoomTarget = focus && abs(goal - angle) < 0.35 ? 1 : 0;
    zoom = mix(zoom, zoomTarget, ease);
    if (abs(zoom - zoomTarget) < 0.001) zoom = zoomTarget;
    if (!dragging && abs(angle - goal) < 0.001) angle = goal;
    const items = artworks
      .map((_, i) => ({
        ...placement(width, h, ((i - angle) * TAU) / count, zoom),
        i,
      }))
      .sort((a, b) => a.depth - b.depth);
    const front = items[count - 1];
    px = mix(px, pointer ? clamp((2 * (pointer.x - front.x)) / front.size, -1, 1) : 0, ease);
    py = mix(py, pointer ? clamp((2 * (pointer.y - front.y)) / front.size, -1, 1) : 0, ease);
    g.drawImage(sky, 0, 0, width, height);
    g.save();
    g.translate(0, top);
    drawOrbit(g, width, h, time, (angle * TAU) / count, 1 - zoom, dust);
    for (const p of items) {
      const piece = artworks[p.i];
      const button = buttons[p.i];
      const hit = max(44, p.size * 0.9);
      button.style.width = button.style.height = hit + 'px';
      button.style.transform = 'translate3d(' + (p.x - hit / 2) + 'px,' + (p.y - hit / 2) + 'px,0)';
      button.style.zIndex = Math.round(p.depth * 100);
      if (p.opacity < 0.01) continue;
      const hot = pointer && Math.hypot(pointer.x - p.x, pointer.y - p.y) < hit * 0.5;
      g.save();
      g.translate(p.x, p.y);
      // Darken the orbital path behind each floating piece.
      const shade = g.createRadialGradient(0, 0, p.size * 0.22, 0, 0, p.size * 0.53);
      shade.addColorStop(0, '#040318eb');
      shade.addColorStop(1, '#04031800');
      g.globalAlpha = p.opacity * (1 - zoom);
      g.fillStyle = shade;
      g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'lighter';
      const tone = piece.tone;
      drawBase(g, p, tone, (1 - zoom) * p.opacity);
      const bob = sin(time * 0.85 + p.i * 3) * p.size * 0.012;
      g.translate(0, bob);
      g.globalAlpha = p.opacity;
      bloom(g, 0, 0, p.size * 0.78, tone, hot ? 0.39 : 0.22);
      if (grains[p.i]) {
        const weight = ramp(p.depth, 0.62, 1);
        paint(g, grains[p.i], piece, p.size, time, sin(p.angle), px * weight, py * weight);
      } else if (piece.particleLogo && logo.naturalWidth) {
        if (!particleMark) particleMark = createParticleMark(logo);
        const local = hot
          ? {x: (pointer.x - p.x) / p.size, y: (pointer.y - p.y - bob) / p.size}
          : null;
        particleMark(g, p.size, time, paused ? 0 : dt, local, sin(p.angle));
      } else if (logo.naturalWidth) {
        const w = p.size * markScale(time);
        const height = (w * logo.naturalHeight) / logo.naturalWidth;
        g.drawImage(logo, -w / 2, -height / 2, w, height);
      }
      g.restore();
    }
    g.restore();

    if (tunnel && formation < duration) {
      root.style.setProperty('--reveal', ramp(formation, 0.76, 1.51));
      // Bend the incoming streaks into the ring and the artwork above it.
      const target = (i) => {
        const p = items[i % count];
        const a = i * 2.4,
          r = p.size * (0.08 + (0.34 * ((i * 701) % 101)) / 101);
        return i % 4 === 0
          ? {x: p.x + r * cos(a), y: top + p.base + 0.12 * r * sin(a)}
          : {x: p.x + r * cos(a), y: top + p.y + r * sin(a)};
      };
      drawArrival(g, tunnel, {width, height, target}, formation, time);
    } else root.style.removeProperty('--reveal');
  }

  function layout() {
    width = root.clientWidth;
    height = root.clientHeight;
    if (!width || !height) {
      sky = null;
      return;
    }
    top = stage.offsetTop;
    h = max(1, stage.clientHeight);
    const dpr = min(2, window.devicePixelRatio || 1, Math.sqrt(3500000 / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky = backdrop(canvas.width, canvas.height, Math.random);
    draw();
  }
  function tick(now) {
    const dt = previous ? clamp((now - previous) / 1000, 0, 0.08) : 0;
    previous = now;
    if (!paused) time += dt;
    formation = clamp(formation + (returning ? -dt : dt), 0, duration);
    draw(dt);
    if (returning && formation === 0) {
      returning(tunnel);
      return;
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    if (!document.hidden && (!paused || returning)) frame = requestAnimationFrame(tick);
    else draw();
  }
  function point(e) {
    if (!paused && !dragging && (e.pointerType !== 'touch' || focus))
      pointer = {x: e.clientX, y: e.clientY - top};
  }
  function clear() {
    pointer = null;
  }
  function release(e) {
    if (e.pointerType === 'touch') clear();
  }
  function loaded() {
    draw();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(root);
  observer.observe(stage);
  logo.addEventListener('load', loaded);
  stage.addEventListener('pointermove', point);
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', clear);
  stage.addEventListener('pointerleave', clear);
  document.addEventListener('visibilitychange', sync);
  layout();
  return {
    setView(slot, detail) {
      dragging = false;
      goal = slot;
      focus = detail;
      if (paused) draw();
    },
    drag(value) {
      dragging = true;
      clear();
      angle = value;
      if (paused) draw();
    },
    position: () => angle,
    setPaused(value) {
      paused = value;
      clear();
      if (paused && !returning) formation = duration;
      sync();
    },
    setDeparture(done) {
      if (!done && !returning) return;
      returning = done;
      if (done) {
        if (media.matches) {
          done(null);
          return;
        }
        if (!tunnel || tunnel.width !== width || tunnel.height !== height) {
          tunnel = captureTunnel(width, height, tunnel?.stars, artworkColor);
        }
      }
      sync();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      logo.removeEventListener('load', loaded);
      stage.removeEventListener('pointermove', point);
      stage.removeEventListener('pointerup', release);
      stage.removeEventListener('pointercancel', clear);
      stage.removeEventListener('pointerleave', clear);
      document.removeEventListener('visibilitychange', sync);
    },
  };
}
