// A picture may wear a CSS filter: it is darkened under the keys of a player, or turned grey. Glass in front of it has to
// show the same. A shader cannot ask CSS for that, but what those filters do to a colour is one multiplication.
const weigh = (r, g, b, k) => [r + (1 - r) * k, g - g * k, b - b * k, r - r * k, g + (1 - g) * k, b - b * k, r - r * k, g - g * k, b + (1 - b) * k];
const even = (k, add = 0) => [[k, 0, 0, 0, k, 0, 0, 0, k], add];

// What each of them makes of red, green and blue, row by row, and what it adds to all three. From the Filter Effects spec.
const KINDS = {
  brightness: (v) => even(v),
  contrast: (v) => even(v, (1 - v) / 2),
  invert: (v) => even(1 - 2 * v, v),
  saturate: (v) => [weigh(0.213, 0.715, 0.072, v), 0],
  grayscale: (v) => [weigh(0.2126, 0.7152, 0.0722, 1 - v), 0],
  sepia: (v) => [[0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131].map((m, i) => m * v + (i % 4 ? 0 : 1 - v)), 0],
  'hue-rotate': (v) => {
    const c = Math.cos(v), s = Math.sin(v);
    return [[0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072], 0];
  },
};
const UNITS = { '%': 0.01, deg: Math.PI / 180, turn: Math.PI * 2, grad: Math.PI / 200 };
export const PLAIN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** 'brightness(.6) blur(4px)' -> { matrix: 16 numbers the way WebGL wants them, blur: 4 }. What it does not know is left out. */
export function dyeOf(css) {
  let m = PLAIN, blur = 0;
  for (const [, name, value] of (css || '').matchAll(/([a-z-]+)\(([^()]*)\)/g)) {
    const n = parseFloat(value); if (Number.isNaN(n)) continue;
    if (name === 'blur') { blur = Math.hypot(blur, n); continue; }
    if (!KINDS[name]) continue;
    const [k, add] = KINDS[name](n * (UNITS[/[a-z%]+$/.exec(value.trim())?.[0]] || 1)), was = m; m = PLAIN.slice();
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] = k[r * 3] * was[c * 4] + k[r * 3 + 1] * was[c * 4 + 1] + k[r * 3 + 2] * was[c * 4 + 2] + (c === 3 ? add : 0);
  }
  return { matrix: m, blur };
}
