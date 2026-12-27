import createDisk, {fixed} from './disk';
import {PI, TAU, clamp, mix} from './math';
import mapGrid from './mapGrid';
import {markDeparture, takeReturnStar} from './navigation';
import {bloom, lens, spectra, lightLayer, splat, expose, backdrop} from './light';

const {abs, sin, cos, sqrt, hypot, exp, pow, floor, min, max} = Math;
const viewKey = 'stargasm.galaxy.view';

function previousView() {
  try {
    const view = JSON.parse(window.sessionStorage.getItem(viewKey));
    return view && Number.isFinite(view.rotation) ? view : null;
  } catch {
    // Private browsing can disable storage. Navigation still works.
    return null;
  }
}

export default function createGalaxy(root, destinations, select, visitBand) {
  const listeners = [];
  function listen(target, event, callback, options) {
    target.addEventListener(event, callback, options);
    listeners.push(() => target.removeEventListener(event, callback, options));
  }
  const $ = (s) => root.querySelector(s);
  const canvas = $('.space'),
    ctx = canvas.getContext('2d', {alpha: false});
  // These four stars have coordinates in the disk. Transparent buttons
  // only supply keyboard, mouse and touch targets over their projections.
  const buttons = root.querySelectorAll('.planet');
  const worlds = destinations.map((destination, i) => ({
    rgb: destination.rgb,
    light: destination.light,
    tone: destination.tone,
    destination,
    el: buttons[i],
    label: buttons[i].querySelector('.star-name'),
  }));
  const saved = previousView();
  const count = window.matchMedia('(pointer:coarse)').matches ? 58000 : 108000;
  const disk = createDisk(count, destinations, saved?.rotation);
  const {X, Y, Z, green, blue, power, random} = disk;
  const heat = new Float32Array(count);
  let lag = 0;
  const skySpark = Array.from({length: 61}, (_, i) => ({
    x: random(),
    y: random(),
    size: 3 + 14 * pow(random(), 2),
    f: random() * TAU,
    c: spectra[i % 6],
  }));
  let width, height, cx, cy, R, flat, tilt, scale, dpr, sky, narrow;
  let active = null,
    pinned = false,
    paused = false,
    elapsed = 0,
    previous = 0,
    frame = 0,
    inView = true;
  const motion = $('.motion'),
    panel = $('.details'),
    media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hand = {x: -1e3, y: -1e3, lastX: -1e3, lastY: -1e3, in: false};
  let fog,
    gas,
    outerBound = 0,
    atlas;
  // Orthographic camera. The projection is independent of the integrator.
  const camera = {yaw: 0, pitch: null, zoom: 1, target: 1};
  let baseRadius,
    initialPitch,
    cameraDirty = true;
  const matrix = new Float64Array(6);
  // Blend from the user's view to a star's live projection. The base
  // camera never moves during a visit, even when the star is in motion.
  const focusWeights = new Float64Array(worlds.length);
  const focusFrom = new Float64Array(worlds.length);
  let focusIndex = -1,
    focusTime = 1;
  function focusOn(w) {
    focusFrom.set(focusWeights);
    focusIndex = worlds.indexOf(w);
    focusTime = 0;
    camera.target = camera.zoom;
    hand.in = false;
    redraw();
  }
  function advanceFocus(dt) {
    if (focusTime === 1) return;
    focusTime = media.matches ? 1 : min(1, focusTime + dt / (focusIndex < 0 ? 0.8 : 1));
    const t = focusTime,
      ease = t * t * t * (10 + t * (6 * t - 15));
    for (let i = 0; i < worlds.length; i++) {
      focusWeights[i] = mix(focusFrom[i], i === focusIndex ? 1 : 0, ease);
    }
    cameraDirty = true;
  }
  // Keep the star clear of the card in both side-by-side and stacked layouts.
  function framing() {
    const stacked = width < 620;
    return {
      stacked,
      x: width * 0.5 - (stacked ? 0 : min(174, width * 0.21)),
      y: height * (stacked ? 0.32 : 0.52),
    };
  }
  function updateView() {
    const amount = focusWeights.reduce((a, b) => a + b, 0);
    const closeZoom = max(2.45, camera.zoom * 1.85);
    const zoom = mix(camera.zoom, closeZoom, amount);
    R = baseRadius * zoom;
    const pitch = camera.pitch ?? initialPitch;
    flat = sin(pitch);
    const ca = cos(camera.yaw),
      sa = sin(camera.yaw),
      ct = cos(tilt),
      st = sin(tilt);
    matrix[0] = R * (ct * ca - st * sa * flat);
    matrix[1] = R * (-ct * sa - st * ca * flat);
    matrix[2] = R * st * cos(pitch);
    matrix[3] = R * (st * ca + ct * sa * flat);
    matrix[4] = R * (-st * sa + ct * ca * flat);
    matrix[5] = -R * ct * cos(pitch);
    cx = width * 0.5;
    cy = height * 0.529;
    if (amount > 0) {
      const anchor = framing();
      let dx = 0,
        dy = 0;
      for (let i = 0; i < worlds.length; i++) {
        dx += focusWeights[i] * (screenX(X[i], Y[i], Z[i]) - cx);
        dy += focusWeights[i] * (screenY(X[i], Y[i], Z[i]) - cy);
      }
      // Interpolate the projected point and zoom together to avoid overshoot.
      cx += amount * (anchor.x - cx) - (dx * closeZoom) / zoom;
      cy += amount * (anchor.y - cy) - (dy * closeZoom) / zoom;
    }
    const deg = ((((-camera.yaw * 180) / PI) % 360) + 360) % 360;
    const az = ((Math.round(deg * 10) % 3600) / 10).toFixed(1).padStart(5, '0') + '°',
      el = ((pitch * 180) / PI).toFixed(1) + '°';
    if (azimuth.textContent !== az) azimuth.textContent = az;
    if (elevation.textContent !== el) elevation.textContent = el;
    atlas = mapGrid(atlas, canvas, {width, height, cx, cy, R, flat, tilt, dpr, yaw: camera.yaw});
    cameraDirty = false;
  }
  function screenX(x, y, z) {
    return cx + x * matrix[0] + y * matrix[1] + z * matrix[2];
  }
  function screenY(x, y, z) {
    return cy + x * matrix[3] + y * matrix[4] + z * matrix[5];
  }
  const azimuth = $('.bearing'),
    elevation = $('.pitch');
  function layout() {
    // Collapsing a browser pane can briefly report a one-pixel viewport.
    // Keep the last valid projection until there is room to draw again.
    if (root.clientWidth < 80 || root.clientHeight < 64) return;
    width = root.clientWidth;
    height = root.clientHeight;
    dpr = min(2, window.devicePixelRatio || 1, sqrt(3300000 / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    narrow = width / height < 0.88;
    scale = clamp(min(width / 1190, height / 810), 0.69, 1.6);
    baseRadius = narrow ? min(height * 0.524, width * 1.13) : min(width * 0.578, height * 1.05);
    initialPitch = Math.asin(narrow ? 0.7 : clamp((height / baseRadius) * 0.399, 0.35, 0.7));
    tilt = narrow ? -0.46 : -0.226;
    sky = backdrop(canvas.width, canvas.height, random);
    fog = lightLayer(max(12, Math.round(width / 13)), max(12, Math.round(height / 13)));
    gas = lightLayer(Math.round(width / 3.2), Math.round(height / 3.2));
    const outer = min(0.616, (width * 0.5 - 31) / baseRadius);
    if (abs(outer - outerBound) > 0.0001) {
      outerBound = outer;
      disk.positionStars(outer);
    }
    sweepCount = 0;
    cameraDirty = true;
    draw(0);
    if (active) locatePanel();
  }
  function locatePanel() {
    if (!active || panel.hidden) return;
    const pw = panel.offsetWidth,
      ph = panel.offsetHeight,
      anchor = framing();
    const x = anchor.stacked ? (width - pw) * 0.5 : width * 0.5 - 21;
    const y = anchor.stacked ? min(height * 0.49, height - ph - 16) : anchor.y - ph * 0.5;
    panel.style.left = clamp(x, 12, width - 12 - pw) + 'px';
    panel.style.top = clamp(y, 10, height - ph - 10) + 'px';
  }
  // Position history for real trails. Hover exposes older samples.
  const trails = 1900,
    depth = 30;
  // Save trails in world space so camera movement never paints false streaks.
  const historyX = new Float32Array(trails * depth),
    historyY = new Float32Array(trails * depth),
    historyZ = new Float32Array(trails * depth);
  let sampleIndex = 0,
    samples = 0,
    sampled = -10;
  // Hover trails follow the stars in world space. During a spin, also
  // keep a short exposure of the paths the brighter stars took on screen.
  const emitters = [];
  for (let i = worlds.length; i < trails; i++) if (power[i] > 0.56) emitters.push(i);
  const sweepColors = ['#58deff', '#a795ff', '#ff61cd', '#69a5ff'];
  const sweeps = Array.from({length: 64}, () => ({xy: new Float32Array(2 * emitters.length)}));
  let sweepHead = 0,
    sweepCount = 0;
  function drawSweeps(g) {
    if (
      paused ||
      media.matches ||
      jump ||
      focusIndex >= 0 ||
      focusTime < 1 ||
      camera.zoom !== camera.target
    ) {
      sweepCount = 0;
      return;
    }
    const now = performance.now(),
      last = sweeps[sweepHead];
    if (last.zoom !== camera.zoom || now - last.time > 500) sweepCount = 0;
    const yaw = camera.yaw,
      pitch = camera.pitch ?? initialPitch;
    const turn = sweepCount ? Math.atan2(sin(yaw - last.yaw), cos(yaw - last.yaw)) : 0;
    const shift = sweepCount ? hypot(turn, pitch - last.pitch) : 0;
    // Keep one point at rest. A stationary frame lets the older segments
    // fade in place instead of dragging a ghost of the whole map along.
    if (shift || sweepCount > 1) sweepHead = (sweepHead + 1) % sweeps.length;
    const head = sweeps[sweepHead];
    const speed = (shift * 1000) / max(8, now - last.time);
    head.light = 1 - exp(-speed * 1.6);
    head.bend = 1 / (cos(turn * 0.5) ** 2 + 0.0001);
    head.time = now;
    head.yaw = yaw;
    head.pitch = pitch;
    head.zoom = camera.zoom;
    const xy = head.xy;
    for (let j = 0; j < emitters.length; j++) {
      const i = emitters[j];
      xy[j * 2] = screenX(X[i], Y[i], Z[i]);
      xy[j * 2 + 1] = screenY(X[i], Y[i], Z[i]);
    }
    if (!shift && sweepCount <= 1) {
      sweepCount = 1;
      return;
    }
    sweepCount = min(sweepCount + 1, sweeps.length);
    let keep = 1;
    g.save();
    g.lineCap = 'round';
    for (let k = 0; k < sweepCount - 1; k++) {
      const index = (sweepHead - k + sweeps.length) % sweeps.length;
      const seg = sweeps[index],
        age = (now - seg.time) / 1000;
      if (age > 0.48) break;
      const alpha = seg.light * exp(-age * 9);
      if (alpha < 0.014) continue;
      keep = k + 2;
      const a = seg.xy,
        b = sweeps[(index + sweeps.length - 1) % sweeps.length].xy;
      const curve = min(seg.bend, 1.35);
      for (let c = 0; c < sweepColors.length; c++) {
        g.beginPath();
        for (let j = c * 2; j < a.length; j += 2 * sweepColors.length) {
          const x = a[j],
            y = a[j + 1],
            u = b[j],
            v = b[j + 1];
          g.moveTo(x, y);
          // Follow the projected disk even when two frames span a wide arc.
          if (curve > 1.002)
            g.quadraticCurveTo(
              cx + ((x + u) * 0.5 - cx) * curve,
              cy + ((y + v) * 0.5 - cy) * curve,
              u,
              v
            );
          else g.lineTo(u, v);
        }
        g.strokeStyle = sweepColors[c];
        g.globalAlpha = 0.72 * alpha;
        g.lineWidth = scale * (0.58 + 0.75 * alpha);
        g.stroke();
        if (alpha > 0.12) {
          g.globalAlpha = 0.115 * alpha;
          g.lineWidth = scale * 3.6;
          g.stroke();
        }
      }
    }
    g.restore();
    sweepCount = keep;
  }
  function trace(g, i, x, y, h, alpha) {
    const amount = min(floor(5 + 24 * h), samples - 1);
    if (amount < 1) return;
    const end = ((sampleIndex - amount + depth) % depth) * trails + i;
    const ex = screenX(historyX[end], historyY[end], historyZ[end]);
    const ey = screenY(historyX[end], historyY[end], historyZ[end]);
    if (abs(x - ex) + abs(y - ey) < 1) return;
    const color = h > 0.18 ? (i % 2 ? '100,234,255' : '255,89,208') : spectra[i % 5];
    const grad = g.createLinearGradient(x, y, ex, ey);
    grad.addColorStop(0, 'rgba(' + color + ',' + min(0.97, alpha * 0.56 + h) + ')');
    grad.addColorStop(1, 'rgba(' + color + ',0)');
    g.strokeStyle = grad;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 1; k <= amount; k++) {
      const j = ((sampleIndex - k + depth) % depth) * trails + i;
      const sx = historyX[j],
        sy = historyY[j],
        sz = historyZ[j];
      g.lineTo(screenX(sx, sy, sz), screenY(sx, sy, sz));
    }
    g.lineWidth = (0.7 + h * 1.15) * scale;
    g.stroke();
    if (h > 0.38) {
      g.lineWidth = 4 * scale;
      g.globalAlpha = 0.19;
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  function project(g, dt) {
    const vx = hand.x - hand.lastX,
      vy = hand.y - hand.lastY;
    const spread = clamp(R * 0.115, 50, 114),
      inv = 1 / (spread * spread);
    const length2 = vx * vx + vy * vy;
    const erase = exp(-dt * 2.4);
    const fgx = fog.w / width,
      fgy = fog.h / height,
      gsx = gas.w / width,
      gsy = gas.h / height;
    const area = (R * R * max(flat, 0.22)) / count;
    fog.values.fill(0);
    gas.values.fill(0);
    const capture = disk.steps - sampled >= 3;
    if (capture) {
      sampleIndex = (sampleIndex + 1) % depth;
      samples = min(depth, samples + 1);
      sampled = disk.steps;
    }
    const dst = sampleIndex * trails;
    const ratio = clamp(R / 680, 0.68, 1.55);
    // The full cloud deposits light into the gas and bloom buffers. A subset
    // also resolves to individual sharp stars and moving filaments.
    for (let i = 0; i < count; i++) {
      const a = X[i],
        b = Y[i],
        z = Z[i];
      const x = screenX(a, b, z),
        y = screenY(a, b, z);
      if (i < worlds.length) {
        worlds[i].tx = x;
        worlds[i].ty = y;
        continue;
      }
      if (i < trails && capture) {
        historyX[dst + i] = a;
        historyY[dst + i] = b;
        historyZ[dst + i] = z;
      }
      if (x < 0 || y < 0 || x > width - 1 || y > height - 1) continue;
      let h = heat[i] * erase;
      if (hand.in) {
        let dx = x - hand.x,
          dy = y - hand.y;
        if (length2 > 1 && length2 < width * width * 0.29) {
          const t = clamp(-(dx * vx + dy * vy) / length2);
          dx += t * vx;
          dy += t * vy;
        }
        const w = 1 - (dx * dx + dy * dy) * inv;
        if (w > 0) h = max(h, w * w);
      }
      heat[i] = h;
      const bright = power[i],
        light = bright * area * (1 + h);
      const ux = x * fgx,
        uy = y * fgy,
        ax = x * gsx,
        ay = y * gsy;
      if (ux < fog.w - 1 && uy < fog.h - 1) splat(fog, ux, uy, disk, i, light * 0.0042);
      if (ax < gas.w - 1 && ay < gas.h - 1) splat(gas, ax, ay, disk, i, light * 0.111);
      if (i >= trails && i % 5 !== 0) continue;
      const lum = clamp(bright * 0.94 + 0.42 * h);
      if (i < trails && (i % 9 === 0 || (h > 0.08 && i % 3 === 0))) trace(g, i, x, y, h, lum);
      const edge = ratio * (0.42 + bright * 0.73 + h * 0.54);
      g.globalAlpha = lum * 0.89;
      g.fillStyle =
        h > 0.12
          ? i % 3 === 0
            ? '#39edff'
            : '#fc67fb'
          : spectraColors[
              i % 9 === 0 ? 5 : clamp(floor(blue[i] / 135 + green[i] / 51 - 0.72), 0, 4)
            ];
      g.fillRect(x, y, edge, edge);
      g.globalAlpha = 1;
      if (i % 769 === 0 || (h > 0.34 && i % 67 === 0)) {
        lens(g, x, y, (4 + bright * 10 + h * 16) * ratio, spectra[i % 5], lum * 0.84, tilt);
      }
    }
    hand.lastX = hand.x;
    hand.lastY = hand.y;
    expose(g, fog, 69, width, height);
    expose(g, gas, 147, width, height);
  }
  const spectraColors = spectra.map((x) => 'rgb(' + x + ')');
  // Randomly stagger each beacon. The particle physics use a separate
  // seeded generator, so a change to these timings cannot alter an orbit.
  for (const [i, w] of worlds.entries()) {
    w.next = 0.3 + i * 1.16 + Math.random() * 0.63;
    w.start = -5;
    w.duration = 1.5;
  }
  function radiate(g, w, r, t, pulse) {
    const front = (10 + 53 * (1 - (1 - t) * (1 - t))) * r;
    const haze = g.createRadialGradient(0, 0, 0, 0, 0, front * 1.18);
    haze.addColorStop(0, 'rgba(' + w.light + ',.48)');
    haze.addColorStop(0.58, 'rgba(' + w.rgb + ',.12)');
    haze.addColorStop(0.78, 'rgba(' + w.rgb + ',.29)');
    haze.addColorStop(1, 'rgba(' + w.rgb + ',0)');
    g.save();
    g.globalAlpha = pulse * 0.65;
    g.fillStyle = haze;
    g.fillRect(-front * 1.2, -front * 1.2, 2.4 * front, 2.4 * front);
    bloom(g, 0, 0, 74 * r, w.rgb, 0.68);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(' + w.light + ',.44)';
    g.beginPath();
    g.arc(0, 0, front, 0, TAU);
    g.stroke();
    g.rotate(tilt * 0.35);
    g.scale(1, 0.036);
    bloom(g, 0, 0, 95 * r, w.light, 0.94);
    g.restore();
  }
  function points(g) {
    for (const [i, w] of worlds.entries()) {
      if (elapsed >= w.next) {
        w.start = elapsed;
        w.duration = 1.25 + 0.54 * Math.random();
        w.next = elapsed + w.duration + 2.35 + 3.2 * Math.random();
      }
      const t = clamp((elapsed - w.start) / w.duration);
      const pulse =
        t < 0.23 ? sin((t / 0.23) * PI * 0.5) ** 2 : cos(((t - 0.23) / 0.77) * PI * 0.5) ** 2;
      const x = w.tx,
        y = w.ty;
      const visible = x >= 0 && x < width && y >= 0 && y < height;
      if (w.el.hidden !== !visible) w.el.hidden = !visible;
      if (!visible) continue;
      w.el.style.transform = 'translate3d(' + (x - 23) + 'px,' + (y - 23) + 'px,0)';
      if (w === active && !pinned) {
        w.el.classList.toggle('label-left', x > width - 138);
        w.label.style.top = 23 + clamp(y, 19, height - 19) - y + 'px';
      }
      const beat = 0.95 + 0.05 * sin(elapsed * 2.3 + i * 2.5);
      const r =
        clamp(scale, 0.89, 1.35) * ((w === active ? 1.25 : 1) + focusWeights[i] * 0.5) * beat;
      g.save();
      g.translate(x, y);
      g.globalCompositeOperation = 'source-over';
      bloom(g, 0, 0, 38 * r, '4,1,29', 0.94);
      g.globalCompositeOperation = 'lighter';
      if (t > 0 && t < 1) radiate(g, w, r, t, pulse);
      bloom(g, 0, 0, (43 + pulse * 18) * r, w.rgb, 0.92);
      bloom(g, 0, 0, (17 + pulse * 7) * r, w.rgb, 0.95);
      lens(g, 0, 0, (45 + pulse * 27) * r, w.light, 0.99, tilt * 0.35);
      g.fillStyle = 'white';
      g.beginPath();
      g.arc(0, 0, (3.65 + pulse * 1.65) * r, 0, TAU);
      g.fill();
      if (w === active) {
        g.rotate(elapsed * 0.6);
        g.strokeStyle = w.tone;
        g.lineWidth = 1.3;
        for (let j = 0; j < 4; j++) {
          g.beginPath();
          g.arc(0, 0, 18 * r, 0, 0.68);
          g.stroke();
          g.rotate(PI / 2);
        }
      }
      g.restore();
    }
  }
  // Run the same tunnel in both directions. Only a completed departure
  // arms a return, so reloads and canceled flights start on the ordinary map.
  const jumpMs = 1850;
  let jump = null;
  function ramp(t, a, b) {
    const u = clamp((t - a) / (b - a));
    return u * u * (3 - 2 * u);
  }
  function endFlight() {
    jump = null;
    root.inert = false;
    root.classList.remove('jumping', 'returning');
    root.style.removeProperty('--arrival');
    cameraDirty = true;
  }

  function cancelJump() {
    endFlight();
    if (active?.destination.bio) clear();
    if (!panel.hidden) $('.watch')?.focus({preventScroll: true});
    redraw();
  }

  function fly(arrive) {
    if (!active || !pinned || media.matches) return false;
    if (!jump) startFlight(active, arrive);
    return true;
  }

  function startFlight(star, arrive) {
    const returning = !arrive;
    // Independent 3D positions, so starting a flight never changes an orbit.
    const stars = Array.from({length: width < 600 ? 1050 : 1800}, () => {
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
    hand.in = false;
    jump = {
      star,
      arrive,
      returning,
      stars,
      start: performance.now(),
      t: returning ? 1 : 0,
      x: returning ? width / 2 : star.tx,
      y: returning ? height / 2 : star.ty,
    };
    root.classList.add(returning ? 'returning' : 'jumping');
    root.inert = true;
    redraw();
  }

  function advanceJump(now) {
    if (!jump) return;
    const progress = clamp((now - jump.start) / jumpMs);
    const {star, returning, arrive} = jump;
    jump.t = returning ? 1 - progress : progress;
    jump.x = width / 2;
    jump.y = height / 2;
    if (returning) {
      if (jump.t < 0.15) root.style.setProperty('--arrival', 1 - ramp(jump.t, 0, 0.15));
      if (progress === 1) endFlight();
    } else if (progress === 1) {
      markDeparture(star.destination.name);
      jump = null;
      arrive();
      return true;
    }
  }

  function aimAtStar() {
    const i = worlds.indexOf(jump.star),
      k = 1 + 110 * jump.t ** 3;
    const sx = screenX(X[i], Y[i], Z[i]),
      sy = screenY(X[i], Y[i], Z[i]);
    // Interpolate from the live projection. At t=0 this transform is
    // the identity, even after a resize or several seconds of disk rotation.
    const aim = ramp(jump.t, 0, 0.34);
    jump.x = mix(sx, width / 2, aim);
    jump.y = mix(sy, height / 2, aim);
    cx = jump.x + (cx - sx) * k;
    cy = jump.y + (cy - sy) * k;
    R *= k;
    for (let j = 0; j < matrix.length; j++) matrix[j] *= k;
  }
  function drawJump(g) {
    const {x, y, t, stars} = jump,
      unit = hypot(width, height);
    const drive = ramp(t, 0.06, 0.48),
      arrival = ramp(t, 0.8, 1);
    const light = ramp(t, 0.035, 0.24) * (1 - arrival);
    const travel = 4.6 * t * t,
      shutter = 0.007 + 0.32 * drive;
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(2,1,15,' + ramp(t, 0.08, 0.42) + ')';
    g.fillRect(0, 0, width, height);
    g.translate(x, y);
    g.globalCompositeOperation = 'lighter';
    bloom(g, 0, 0, unit * 0.7, '39,28,188', 0.62 * light);
    bloom(g, 0, 0, unit * 0.34, '48,134,255', 0.58 * light);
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
      g.strokeStyle = 'rgb(' + s.color + ')';
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.lineWidth = w * 6;
      g.globalAlpha = glow * 0.105;
      g.stroke();
      g.lineWidth = w;
      g.globalAlpha = glow * 0.92;
      g.stroke();
      if (s.power > 0.55) {
        g.beginPath();
        g.moveTo(mix(ax, bx, 0.42), mix(ay, by, 0.42));
        g.lineTo(bx, by);
        g.strokeStyle = '#eafaff';
        g.lineWidth = w * 0.52;
        g.globalAlpha = glow * 0.9;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    const flare = ramp(t, 0.04, 0.21) * (1 - ramp(t, 0.21, 0.47)) + 0.9 * arrival;
    bloom(g, 0, 0, unit * (0.095 + 0.18 * flare), jump.star.rgb, 0.98);
    bloom(g, 0, 0, unit * (0.026 + 0.1 * flare), '212,239,255', 0.93);
    lens(g, 0, 0, unit * (0.08 + 0.65 * flare), '106,208,255', 0.76, tilt * (1 - drive) * 0.35);
    g.restore();
    if (arrival) {
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(2,1,12,' + ramp(t, 0.92, 1) + ')';
      g.fillRect(0, 0, width, height);
      g.restore();
    }
  }
  function draw(dt) {
    if (!sky || !width || !height) return;
    lag += dt;
    while (lag >= fixed) {
      disk.step();
      lag -= fixed;
    }
    elapsed = disk.elapsed;
    if (jump && jump.t >= 0.42) {
      drawJump(ctx);
      return;
    }
    if (cameraDirty || focusIndex >= 0 || jump) updateView();
    if (jump) aimAtStar();
    const g = ctx;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(sky, 0, 0, width, height);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const star of skySpark)
      lens(
        g,
        star.x * width,
        star.y * height,
        star.size * scale,
        star.c,
        0.58 + 0.3 * sin(star.f + elapsed),
        0.05
      );
    project(g, dt);
    drawSweeps(g);
    g.save();
    g.translate(cx, cy);
    const beat = 0.955 + 0.045 * sin((elapsed * TAU * 92) / 60);
    bloom(g, 0, 0, R * 0.152, '255,27,140', 0.76 * beat);
    bloom(g, 0, 0, R * 0.06, '255,119,179', 0.94);
    g.save();
    g.rotate(tilt);
    g.scale(1, 0.022);
    bloom(g, 0, 0, R * 0.35, '255,95,190', 0.9 * beat);
    g.restore();
    lens(g, 0, 0, R * 0.13 * beat, '255,206,236', 1, tilt);
    g.restore();
    g.globalAlpha = 0.6 * (jump ? 1 - ramp(jump.t, 0, 0.12) : 1);
    g.drawImage(atlas, 0, 0, width, height);
    g.globalAlpha = 1;
    if (!jump) points(g);
    g.restore();
    if (jump) drawJump(g);
  }
  function tick(now) {
    frame = 0;

    if (!inView || document.hidden) return;
    const dt = previous ? clamp((now - previous) / 1000, 0, 0.1) : 1 / 60;
    previous = now;
    if (camera.target !== camera.zoom) {
      camera.zoom = mix(camera.zoom, camera.target, media.matches ? 1 : 1 - exp(-dt * 18));
      if (abs(camera.target - camera.zoom) < 0.0008) camera.zoom = camera.target;
      cameraDirty = true;
    }
    advanceGlide(now);
    advanceFocus(dt);

    if (advanceJump(now)) return;
    draw(paused ? 0 : dt);
    if (!paused || camera.zoom !== camera.target || focusTime < 1 || jump)
      frame = requestAnimationFrame(tick);
  }
  function redraw() {
    if (!frame && inView && !document.hidden) {
      previous = 0;
      frame = requestAnimationFrame(tick);
    }
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    const resting = paused || document.hidden || !inView;
    if (resting || media.matches) stopGlide();
    root.classList.toggle('stop', resting);
    motion.setAttribute('aria-label', paused ? 'Resume motion' : 'Pause motion');
    if (!resting || camera.zoom !== camera.target || cameraDirty || focusTime < 1 || jump) redraw();
  }
  let holdHover = false;

  function unselect() {
    if (active) active.el.classList.remove('active');
  }
  function clear() {
    unselect();
    if (pinned) {
      holdHover = true;
      focusOn(null);
      select(null);
    }
    active = null;
    pinned = false;
    root.classList.remove('exploring');
    if (paused) draw(0);
  }

  function reveal(w, lock, keyboard = false) {
    if (w === active && lock === pinned) return;
    unselect();
    active = w;
    pinned = lock;
    w.el.classList.add('active');
    if (lock) {
      stopGlide();
      root.classList.add('exploring');
      focusOn(w);
      if (w.destination.bio) {
        if (!fly(visitBand)) visitBand();
      } else {
        select({destination: w.destination, keyboard});
      }
    }
    if (paused) draw(0);
  }
  function bindStar(w) {
    const b = w.el;
    const preview = (ev) => {
      if (
        ev.pointerType !== 'touch' &&
        !ev.buttons &&
        !pinned &&
        focusTime === 1 &&
        !dragging &&
        camera.target === camera.zoom
      )
        reveal(w, false);
    };
    // A returning star can pass under a stationary pointer. Wait for actual
    // pointer motion, including a first move that lands directly on a star.
    listen(b, 'pointerenter', (ev) => {
      if (!holdHover) preview(ev);
    });
    listen(b, 'pointermove', (ev) => {
      if (holdHover) preview(ev);
    });
    listen(b, 'pointerleave', (ev) => {
      if (ev.pointerType !== 'touch' && w === active && !pinned) clear();
    });
    listen(b, 'focus', () => {
      if (!pinned && focusTime === 1 && b.matches(':focus-visible')) reveal(w, false);
    });
    listen(b, 'blur', () => {
      if (active === w && !pinned) clear();
    });
    listen(b, 'click', (ev) => {
      if (ev.detail && blockClick) return;
      if (w === active && pinned) {
        clear();
        return;
      }

      reveal(w, true, !ev.detail);
    });
  }
  worlds.forEach(bindStar);

  function dismiss() {
    const focused = panel.contains(document.activeElement),
      current = active;
    if (focused && current) current.el.focus({preventScroll: true});
    clear();
  }
  // Only the camera responds to a drag. Keep a click on a moving star
  // distinct from a drag that happened to start on its hit area.
  const pointers = new Map();
  let dragging = false,
    blockClick = false;
  const limits = {near: 2.8, far: 0.6, low: PI / 18, high: PI / 2};
  function orbit(yaw, pitch) {
    camera.yaw = (camera.yaw + yaw) % TAU;
    camera.pitch = clamp((camera.pitch ?? initialPitch) + pitch, limits.low, limits.high);
    cameraDirty = true;
  }
  // Only the camera coasts. The stars keep their normal orbital velocities.
  const shortGlide = 0.27,
    restSpeed = 0.004;
  let glide = null;
  function stopGlide() {
    glide = null;
  }
  function sampleDrag(p, e) {
    // Keep roughly one frame of actual pointer travel, including samples
    // batched by the browser. A short flick needn't accelerate from zero.
    const a = p.samples,
      t = e.timeStamp,
      last = a[a.length - 1];
    if (last && t < last.t) return;
    if (last && t === last.t) a.pop();
    a.push({x: e.clientX, y: e.clientY, t});
    while (a.length > 2 && t - a[1].t >= 16) a.shift();
  }
  function dragTo(p, e) {
    for (const s of e.getCoalescedEvents?.() || []) sampleDrag(p, s);
    sampleDrag(p, e);
    orbit((e.clientX - p.x) * p.turn, (e.clientY - p.y) * p.tilt);
    p.x = e.clientX;
    p.y = e.clientY;
    redraw();
  }
  function releaseDrag(p, e) {
    if (
      e.type !== 'pointerup' ||
      p.pinched ||
      paused ||
      media.matches ||
      !inView ||
      document.hidden
    )
      return;
    const first = p.samples[0],
      last = p.samples[p.samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    if (dt <= 0 || e.timeStamp - last.t > 125) return;
    // Use the same radians per pixel as the drag, with no launch multiplier
    // or speed limit. Only the subsequent deceleration depends on speed.
    const yaw = ((last.x - first.x) * p.turn) / dt,
      pitch = ((last.y - first.y) * p.tilt) / dt;
    if (hypot(yaw, pitch) <= restSpeed) return;
    const flick = clamp((Math.abs(yaw) - 0.5) / 2.2);
    const longGlide = 5 / Math.log(max(2, Math.abs(yaw) / restSpeed));
    const spinTau = mix(shortGlide, longGlide, flick * flick * (3 - 2 * flick));
    glide = {yaw, pitch, spinTau, time: max(last.t, e.timeStamp - 16)};
  }
  function advanceGlide(now) {
    if (!glide || now <= glide.time) return;
    const dt = (now - glide.time) / 1000;
    glide.time = now;
    // Integrate the exponential decay exactly, including on slower displays.
    const spinDecay = exp(-dt / glide.spinTau),
      tiltDecay = exp(-dt / shortGlide);
    orbit(glide.yaw * glide.spinTau * (1 - spinDecay), glide.pitch * shortGlide * (1 - tiltDecay));
    glide.yaw *= spinDecay;
    glide.pitch *= tiltDecay;
    if (camera.pitch === limits.low || camera.pitch === limits.high) glide.pitch = 0;
    if (hypot(glide.yaw, glide.pitch) < restSpeed) stopGlide();
  }
  // Pick the grabbed half of the tilted disk once, so pulling across
  // the center never reverses direction in the middle of a drag.
  function dragAxes(e) {
    if (e.pointerType !== 'mouse') return {turn: 1, tilt: -1};
    const rect = root.getBoundingClientRect();
    const x = e.clientX - rect.left - cx,
      y = e.clientY - rect.top - cy;
    const near = y * cos(tilt) - x * sin(tilt) >= 0;
    return near ? {turn: -1, tilt: 1} : {turn: 1, tilt: -1};
  }
  function zoomBy(factor, smooth) {
    if (pinned || focusTime < 1) return;
    stopGlide();
    camera.target = clamp(camera.target * factor, limits.far, limits.near);
    if (!smooth) {
      camera.zoom = camera.target;
      cameraDirty = true;
    }
    hand.in = false;
    if (active) clear();
    redraw();
  }
  function beginOrbit() {
    if (dragging) return;
    dragging = true;
    blockClick = true;
    if (active) clear();
    hand.in = false;
    root.classList.add('orbiting');
    for (const id of pointers.keys()) root.setPointerCapture(id);
  }
  function gap() {
    const [p, q] = pointers.values();
    return max(1, hypot(p.x - q.x, p.y - q.y));
  }
  listen(root, 'pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.motion,.details') || pointers.size === 2) return;
    if (!pointers.size) blockClick = false;
    if (pinned || focusTime < 1) {
      if (pinned && !e.target.closest('.planet')) clear();
      return;
    }
    stopGlide();
    if (!e.target.closest('.planet') && active) clear();
    const axes = dragAxes(e);
    const p = {
      x: e.clientX,
      y: e.clientY,
      samples: [],
      turn: (axes.turn * TAU) / max(620, width * 1.18),
      tilt: (axes.tilt * PI) / max(600, height * 1.23),
    };
    sampleDrag(p, e);
    pointers.set(e.pointerId, p);
    const target = e.target.closest('.planet') || root;
    target.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      for (const p of pointers.values()) p.pinched = true;
      beginOrbit();
    } else illuminate(e);
  });
  listen(root, 'pointermove', (e) => {
    if (focusTime === 1) holdHover = false;
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (!dragging) illuminate(e);
      return;
    }
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if ((!dx && !dy) || (!dragging && hypot(dx, dy) < 5)) return;
    beginOrbit();
    if (pointers.size === 2) {
      const distance = gap();
      p.x = e.clientX;
      p.y = e.clientY;
      zoomBy(gap() / distance, false);
    } else dragTo(p, e);
  });
  function finish(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (e.pointerType === 'touch') hand.in = false;
    if (!pointers.size && dragging) {
      dragging = false;
      root.classList.remove('orbiting');
      // Pick up any final movement delivered only on pointerup. Ignore
      // subpixel rounding of the release coordinates.
      if (e.type === 'pointerup' && !p.pinched && hypot(e.clientX - p.x, e.clientY - p.y) > 1.5)
        dragTo(p, e);
      releaseDrag(p, e);
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(root, type, (e) => {
      if (type === 'lostpointercapture' && root.hasPointerCapture(e.pointerId)) return;
      finish(e);
    });
  }
  listen(
    root,
    'wheel',
    (e) => {
      if (e.target.closest('.details') || !e.deltaY) return;
      if (pinned || focusTime < 1) {
        e.preventDefault();
        return;
      }
      const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? height : 1;
      const delta = clamp(e.deltaY * unit * (e.ctrlKey ? 0.012 : 0.00165), -0.5, 0.5);
      if (camera.target === (delta > 0 ? limits.far : limits.near) && !e.ctrlKey) return;
      e.preventDefault();
      zoomBy(exp(-delta), true);
    },
    {passive: false}
  );
  listen(root, 'keydown', (e) => {
    if (
      pinned ||
      focusTime < 1 ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.target.closest('.details')
    )
      return;
    switch (e.key) {
      case 'ArrowLeft':
        orbit(-PI / 20, 0);
        break;
      case 'ArrowRight':
        orbit(PI / 20, 0);
        break;
      case 'ArrowUp':
        orbit(0, PI / 36);
        break;
      case 'ArrowDown':
        orbit(0, -PI / 36);
        break;
      case '+':
      case '=':
        zoomBy(1.18, true);
        break;
      case '-':
      case '_':
        zoomBy(1 / 1.18, true);
        break;
      case 'Home':
        camera.yaw = 0;
        camera.pitch = null;
        cameraDirty = true;
        zoomBy(1 / camera.target, true);
        break;
      default:
        return;
    }
    stopGlide();
    e.preventDefault();
    redraw();
  });
  listen(document, 'keydown', (e) => {
    if (e.key !== 'Escape') return;

    if (jump) cancelJump();
    else if (active) dismiss();
  });
  function illuminate(e) {
    if (paused || e.target.closest('.details,.motion')) {
      hand.in = false;
      return;
    }
    const rect = root.getBoundingClientRect();
    hand.x = e.clientX - rect.left;
    hand.y = e.clientY - rect.top;
    if (!hand.in) {
      hand.lastX = hand.x;
      hand.lastY = hand.y;
    }
    hand.in = true;
  }
  listen(root, 'pointerleave', () => {
    hand.in = false;
  });
  listen(motion, 'click', () => {
    paused = !paused;
    if (paused) {
      hand.in = false;
      heat.fill(0);
      draw(0);
    }
    sync();
  });

  function remember() {
    try {
      const {yaw, pitch, zoom} = camera;
      window.sessionStorage.setItem(
        viewKey,
        JSON.stringify({yaw, pitch, zoom, paused, rotation: disk.rotation % TAU})
      );
    } catch {
      // Returning with browser Back still keeps the view in cached pages.
    }
  }
  function flyBack() {
    const name = takeReturnStar();
    const star = worlds.find((w) => w.destination.name === name);
    if (!star || media.matches) return;
    holdHover = true;
    startFlight(star);
  }

  function resume() {
    // A back/forward cache hit keeps the outbound panel, focus and camera
    // alive. Reset the panel without starting a second zoom animation.
    endFlight();
    unselect();
    active = null;
    pinned = false;
    focusIndex = -1;
    focusTime = 1;
    focusWeights.fill(0);
    root.classList.remove('exploring');
    select(null);
    flyBack();
    sync();
  }

  listen(window, 'pagehide', remember);
  listen(window, 'pageshow', (event) => {
    if (event.persisted) resume();
  });
  listen(media, 'change', () => {
    paused = media.matches;
    if (media.matches && jump) cancelJump();
    sync();
  });
  listen(document, 'visibilitychange', sync);
  const visibility = new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    sync();
  });
  visibility.observe(root);
  const size = new ResizeObserver(() => {
    if (root.clientWidth !== width || root.clientHeight !== height) {
      samples = 0;
      layout();
    }
  });
  size.observe(root);
  paused = typeof saved?.paused === 'boolean' ? saved.paused : media.matches;
  if (Number.isFinite(saved?.yaw) && Number.isFinite(saved?.zoom)) {
    camera.yaw = saved.yaw % TAU;
    camera.pitch = Number.isFinite(saved.pitch)
      ? clamp(saved.pitch, limits.low, limits.high)
      : null;
    camera.zoom = camera.target = clamp(saved.zoom, limits.far, limits.near);
  }
  layout();
  flyBack();
  if (jump) draw(0);
  sync();

  function destroy() {
    cancelAnimationFrame(frame);
    visibility.disconnect();
    size.disconnect();
    for (const remove of listeners) remove();
  }

  return {destroy, locatePanel, dismiss, fly};
}
