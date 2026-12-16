// The shape: for every pixel, how deep inside the glass it is and which way is "in".
// Rounded rectangles have a formula. Anything else (letters, logos) goes through a
// distance transform of its picture. That takes time, so it is done in portions: see portions.js.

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

const FAR = 1e12, HALF = 127.5;

/**
 * How far it is to the outline of a soft picture (0..255, the outline is where it crosses one half): above zero
 * inside, below zero outside. First come the pixels along the outline, and the exact point where it runs past each
 * of them. Then every pixel looks for the nearest of those points (Felzenszwalb & Huttenlocher, 2012). Counting in
 * whole pixels would leave little steps in the light on the rim.
 */
export function* outlineField(a, w, h) {
  const out = new Float32Array(w * h), near = new Int32Array(w * h).fill(-1), X = [], Y = [], nx = [], ny = [];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!x && !(y & 31)) yield;
    const v = a[i] - HALF, r = x < w - 1 ? a[i + 1] - HALF : v, l = x ? a[i - 1] - HALF : v, d = y < h - 1 ? a[i + w] - HALF : v, u = y ? a[i - w] - HALF : v, up = v > 0;
    const R = r > 0 !== up, L = l > 0 !== up, D = d > 0 !== up, U = u > 0 !== up; if (!R && !L && !D && !U) continue;
    const g = Math.hypot(r - l, d - u) || 1, gx = (r - l) / g, gy = (d - u) / g;
    // between this pixel and its neighbour the picture crosses one half: that point is on the outline
    const cross = (R || L) && (Math.abs(gx) >= Math.abs(gy) || !(D || U)) ? (R ? -v / (v - r) : v / (v - l)) * gx : (D ? -v / (v - d) : v / (v - u)) * gy;
    near[i] = X.length; X.push(x - cross * gx); Y.push(y - cross * gy); nx.push(gx); ny.push(gy);
  }
  // down and up every column: the nearest of them in it
  const pass = (i, from, y) => { const o = near[from], m = near[i]; if (o >= 0 && (m < 0 || Math.abs(Y[o] - y) < Math.abs(Y[m] - y))) near[i] = o; };
  for (let y = 1, i = w; y < h; y++) for (let x = 0; x < w; x++, i++) pass(i, i - w, y);
  yield;
  for (let y = h - 2; y >= 0; y--) for (let x = 0, i = y * w; x < w; x++, i++) pass(i, i + w, y);
  // and along every row: whose turn it is, and from where on
  const f = new Float64Array(w), v = new Int32Array(w), z = new Float64Array(w + 1);
  for (let y = 0, i = 0; y < h; y++) {
    if (!(y & 15)) yield;
    let k = -1;
    for (let q = 0; q < w; q++) {
      const o = near[y * w + q]; if (o < 0) continue;
      const x = X[o], e = (Y[o] - y) ** 2; let s = -FAR, worse = false;
      while (k >= 0) {
        const p = X[v[k]], gap = x - p;
        if (gap < 1e-3) { if (e >= f[k]) { worse = true; break; } k--; continue; }
        s = (e + x * x - f[k] - p * p) / (2 * gap); if (s > z[k]) break; k--;
      }
      if (!worse) { v[++k] = o; f[k] = e; z[k] = k ? s : -FAR; z[k + 1] = FAR; }
    }
    for (let q = 0, j = 0; q < w; q++, i++) {
      const up = a[i] > HALF ? 1 : -1; if (k < 0) { out[i] = up * (w + h); continue; }
      while (z[j + 1] < q) j++;
      // close by, the outline is a straight line; further away only its nearest point counts
      const o = v[j], dx = q - X[o], dy = y - Y[o], far = Math.sqrt(dx * dx + dy * dy), t = Math.min(1, far / 2);
      out[i] = (dx * nx[o] + dy * ny[o]) * (1 - t) + up * far * t;
    }
  }
  return out;
}

/** Three box blurs, close enough to a gaussian. The radius may be a fraction: a shape must not change with the size it is drawn at. */
export function* smooth(src, w, h, radius) {
  const a = new Float32Array(src), b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) { across(a, b, w, h, radius); yield; down(b, a, w, h, radius); yield; }
  return a;
}

function across(src, dst, w, h, radius) {
  const r = Math.floor(radius), part = radius - r, k = 1 / (2 * radius + 1), end = w - 1;
  for (let at = 0; at < w * h; at += w) {
    let sum = 0; for (let i = -r; i <= r; i++) sum += src[at + Math.min(end, Math.max(0, i))];
    for (let i = 0; i < w; i++) {
      const next = src[at + Math.min(end, i + r + 1)];
      dst[at + i] = (sum + part * (next + src[at + Math.max(0, i - r - 1)])) * k;
      sum += next - src[at + Math.max(0, i - r)];
    }
  }
}

/** The same for all columns at once, a row at a time: going down one column after the other, a processor waits for its memory at every step. */
function down(src, dst, w, h, radius) {
  const r = Math.floor(radius), part = radius - r, k = 1 / (2 * radius + 1), row = (y) => Math.min(h - 1, Math.max(0, y)) * w, sum = new Float64Array(w);
  for (let i = -r; i <= r; i++) for (let x = 0, at = row(i); x < w; x++) sum[x] += src[at + x];
  for (let y = 0; y < h; y++) {
    const at = y * w, next = row(y + r + 1), before = row(y - r - 1), last = row(y - r);
    for (let x = 0; x < w; x++) { const n = src[next + x]; dst[at + x] = (sum[x] + part * (n + src[before + x])) * k; sum[x] += n - src[last + x]; }
  }
}
