import {PI, clamp, mix} from './math';
const {cos, sin, sqrt, pow, floor} = Math;
export const fixed = 1 / 60;
const omega = 0.046;
const turn = (r) => 4.85 * Math.log(r + 0.205);

export default function createDisk(count, destinations, rotation = 0) {
  const phase = 0.36 + rotation;
  let seed = 21083;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const bell = () => random() + random() + random() - 1.5;
  const rnd = Float32Array.from({length: 65536}, () => random() * 2 - 1);
  function noise(x, y) {
    const ix = floor(x),
      iy = floor(y);
    let a = x - ix,
      b = y - iy;
    a *= a * (3 - 2 * a);
    b *= b * (3 - 2 * b);
    const i = ix & 255,
      j = (ix + 1) & 255,
      k = (iy & 255) * 256,
      l = ((iy + 1) & 255) * 256;
    return mix(mix(rnd[i + k], rnd[j + k], a), mix(rnd[i + l], rnd[j + l], a), b);
  }
  // Collisionless particle model. A constant-density halo (harmonic
  // gravity) preserves the arms, with a softened central mass for the hot
  // stellar population. The thin disk has stronger vertical restoring force.
  // A small particle-mesh force adds local gravitational clustering.
  const field = () => new Float32Array(count);
  const X = field(),
    Y = field(),
    Z = field(),
    VX = field(),
    VY = field(),
    VZ = field();
  const red = field(),
    green = field(),
    blue = field(),
    mass = field(),
    power = field();
  const order = 96,
    gridSize = order * order,
    cell = new Int32Array(count);
  const density = new Float32Array(gridSize),
    gx = new Float32Array(gridSize),
    gy = new Float32Array(gridSize);

  let steps = 0;
  function seedStar(i, r, a, z, fast, brightness, tint) {
    const x = r * cos(a),
      y = r * sin(a);
    const lensMass = fast ? 0.00074 * (0.7 + 0.6 * random()) : 0;
    const rr = r * r + 0.012;
    const speed = sqrt(omega * omega + lensMass / (rr * sqrt(rr)));
    const spread = fast ? 0.09 : 0.021;
    const spin = speed * (1 + spread * bell());
    X[i] = x;
    Y[i] = y;
    Z[i] = z;
    VX[i] = -spin * y + spread * speed * r * bell();
    VY[i] = spin * x + spread * speed * r * bell();
    VZ[i] = 0.21 * z * bell();
    mass[i] = lensMass;
    red[i] = tint[0];
    green[i] = tint[1];
    blue[i] = tint[2];
    power[i] = brightness;
  }
  function seedDisk() {
    const clusters = Array.from({length: 380}, (_, j) => {
      const r = 0.052 + 0.82 * pow(random(), 1.4);
      return {
        r,
        a: phase - turn(r) + (j % 2) * PI + bell() * 0.4 + (j % 6 === 2 ? 1.44 : 0),
        s: 0.004 + 0.025 * random(),
      };
    });
    // Seed narrow star streams, diffuse dust, and self-gravitating knots.
    // These coordinates initialise the system once. They aren't replayed.
    for (let i = destinations.length; i < count; i++) {
      const q = random(),
        fast = q < 0.125;
      let r = 0.017 + pow(random(), 1.13) * 0.963;
      const side = i % 2;
      let a = phase - turn(r) + side * PI,
        spread = 0.28;
      if (fast) {
        spread = 1.88;
      } else if (q < 0.34) {
        const c = clusters[floor(random() * clusters.length)];
        r = clamp(c.r + c.s * bell(), 0.02, 0.99);
        a = c.a + (turn(c.r) - turn(r)) * 0.74;
        spread = (c.s * 1.6) / r;
      } else if (q < 0.61) {
        const strand = i % 13;
        const offset =
          sin(strand * 27) * 0.22 + 0.08 * sin(r * 17 + strand) + 0.042 * sin(r * 38 + strand * 3);
        a += offset + (strand > 9 ? 1.55 : 0);
        spread = 0.034 + strand * 0.004;
      } else if (q < 0.79) {
        a += 1.4 + 0.34 * sin(9 * r);
        spread = 0.37;
      } else if (q < 0.865) spread = 0.87;
      const turbulence = noise(r * 21, side * 42) * 0.07 + noise(r * 72, side * 66) * 0.023;
      a += bell() * spread + turbulence;
      const z = bell() * (fast ? 0.122 : q < 0.61 ? 0.016 : 0.049) * (0.63 + r * 0.68);
      const depth = clamp((r - 0.135) * 1.74 + 0.17 * noise(10 * r, a) + 0.135 * bell());
      const blueArm = clamp(2 * depth - 0.86 + 0.14 * sin(a * 2));
      const tint = [
        mix(255, 35, clamp(depth * 1.4)),
        15 + depth * 32 + blueArm * 104,
        136 + clamp(depth * 2.4) * 119 + 45 * noise(6 * r, a),
      ];
      if (random() < 0.094) {
        tint[0] = 201;
        tint[1] = 175;
        tint[2] = 255;
      }
      const bright = (0.26 + pow(random(), 4) * 1.73) * clamp((1 - r) * 2.17) * (0.33 + r * 1.6);
      seedStar(i, r, a, z, fast, bright, tint);
    }
  }
  seedDisk();
  function localGravity() {
    density.fill(0);
    for (let i = destinations.length; i < count; i++) {
      const u = (X[i] * 41 + 48) | 0,
        v = (Y[i] * 41 + 48) | 0;
      const j = u > 1 && u < 94 && v > 1 && v < 94 ? u + v * order : 0;
      cell[i] = j;
      density[j] += 1;
    }
    // Softened gradient of the local density. Limiting close encounters
    // keeps bright knots diffuse, even after many orbital periods.
    for (let j = order + 1; j < gridSize - order - 1; j++) {
      const k = 0.000038 / (density[j] + 30);
      gx[j] =
        k *
        (density[j + 1] -
          density[j - 1] +
          0.4 * (density[j + 97] - density[j + 95] + density[j - 95] - density[j - 97]));
      gy[j] =
        k *
        (density[j + 96] -
          density[j - 96] +
          0.4 * (density[j + 97] + density[j + 95] - density[j - 95] - density[j - 97]));
    }
  }
  // Fixed-step symplectic Euler. Pointer, hover, and screen-space effects
  // are deliberately absent from both force evaluation and integration.
  function step() {
    if (steps++ % 6 === 0) localGravity();
    for (let i = 0; i < count; i++) {
      const x = X[i],
        y = Y[i],
        z = Z[i],
        j = cell[i];
      let k = omega * omega;
      if (mass[i]) {
        const d = x * x + y * y + z * z + 0.012;
        k += mass[i] / (d * sqrt(d));
      }
      VX[i] += fixed * (gx[j] - x * k);
      VY[i] += fixed * (gy[j] - y * k);
      VZ[i] -= fixed * z * (k + 0.045);
      X[i] += VX[i] * fixed;
      Y[i] += VY[i] * fixed;
      Z[i] += VZ[i] * fixed;
    }
  }

  // The selectable stars are the first particles in the simulation.
  function positionStars(outer) {
    destinations.forEach((_, i) => {
      const far = i === 1 || i === 2;
      const r = outer * (far ? (i === 1 ? 1 : 0.963) : i === 0 ? 0.565 : 0.53);
      const side = i === 1 || i === 3 ? 1 : 0;
      const a =
        phase -
        turn(r) +
        PI * side +
        noise(r * 21, side * 42) * 0.07 +
        noise(r * 72, side * 66) * 0.023 +
        steps * fixed * omega;
      seedStar(i, r, a, 0, false, 1, [255, 255, 255]);
      VX[i] = -Y[i] * omega;
      VY[i] = X[i] * omega;
    });
  }

  return {
    X,
    Y,
    Z,
    red,
    green,
    blue,
    power,
    random,
    step,
    positionStars,
    get steps() {
      return steps;
    },
    get elapsed() {
      return steps * fixed;
    },
    get rotation() {
      return rotation + steps * fixed * omega;
    },
  };
}
