export const {PI} = Math,
  TAU = PI * 2;
const {min, max} = Math;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
