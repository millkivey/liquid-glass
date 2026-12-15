// The shape: for every pixel, how deep inside the glass it is and which way is "in".
// Rounded rectangles have a formula. Anything else (letters, logos) goes through a
// distance transform of its picture.

/** Distance to the rim of a rounded box, positive inside; `out` gets the inward normal. */
export function boxField(x, y, w, h, r, out) {
  const px = x - w / 2, py = y - h / 2;
  const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
  const sx = px < 0 ? 1 : -1, sy = py < 0 ? 1 : -1;
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1e-6;
    out.x = (sx * qx) / len; out.y = (sy * qy) / len;
    return r - len;
  }
  if (qx > qy) { out.x = sx; out.y = 0; return r - qx; }
  out.x = 0; out.y = sy; return r - qy;
}

const FAR = 1e12;

/** Squared distance transform of one row (Felzenszwalb & Huttenlocher, 2012). */
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -FAR; z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
}

/**
 * Distance to the nearest empty pixel for a picture's alpha channel.
 * Partly covered pixels shift the answer by their coverage, so edges stay smooth.
 */
export function maskField(alpha, w, h) {
  const n = Math.max(w, h), g = new Float64Array(w * h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2);
  for (let i = 0; i < g.length; i++) {
    const a = alpha[i] / 255;
    g[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x];
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(g[i]);
  return out;
}

/** Three box blurs, close enough to a gaussian. Rounds the ridge inside letters. */
export function smooth(src, w, h, radius) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  const r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) run(a, b, y * w, 1, w, r);
    for (let x = 0; x < w; x++) run(b, a, x, w, h, r);
  }
  return a;
}

function run(src, dst, at, step, n, r) {
  const k = 1 / (2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += src[at + Math.min(n - 1, Math.max(0, i)) * step];
  for (let i = 0; i < n; i++) {
    dst[at + i * step] = sum * k;
    sum += src[at + Math.min(n - 1, i + r + 1) * step] - src[at + Math.max(0, i - r) * step];
  }
}
