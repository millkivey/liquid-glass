/*! liquid-glass 1.1.0 | MIT | github.com/millkivey/liquid-glass */

// src/optics.js
var profiles = {
  /** A quarter of a circle. Crisp, reads as a solid bead of glass. */
  round: (t) => Math.sqrt(1 - (1 - t) ** 2),
  /** A quarter of a squircle. Melts into the flat top with no visible seam. */
  soft: (t) => (1 - (1 - t) ** 4) ** 0.25,
  /** A drop of water: steep at the rim, then a long gentle dome. */
  drop: (t) => 0.55 * Math.sqrt(1 - (1 - t) ** 2) + 0.45 * Math.sin(t * Math.PI / 2),
  /**
   * A saucer: the rim stands a little higher than the middle. It slopes the other way, so it
   * bends light the other way. At the edge you see a strip of what lies around, stretched out.
   * The slope starts from nothing, is steepest between p and q, and dies away towards the middle.
   */
  lip: (t) => {
    const a = 0.05, p = 0.25, q = 0.42, tail = (1 - q) / 2.5, u = Math.max(0, (t - a) / (p - a));
    if (t > q) return 1 + 0.3 * tail * ((1 - t) / (1 - q)) ** 2.5;
    return 1 + 0.3 * (tail + (t > p ? q - t : q - p + (p - a) * (0.5 - u ** 3 + u ** 4 / 2)));
  }
};
function slopeAt(d, { bezel, depth, profile }) {
  if (d >= bezel) return 0;
  const h = profiles[profile] || profiles.soft;
  const e = 1e-3;
  const t = Math.min(1 - e, Math.max(e, d / bezel));
  return (h(t + e) - h(t - e)) / (2 * e) * (depth / bezel);
}
function bendAt(d, o) {
  if (d >= o.bezel) return 0;
  const h = profiles[o.profile] || profiles.soft;
  const a = Math.atan(slopeAt(d, o));
  const b = Math.asin(Math.sin(a) / o.ior);
  return (h(Math.max(0, d) / o.bezel) * o.depth + o.gap) * Math.tan(a - b);
}
function bendTable(o) {
  const n = Math.max(2, Math.ceil(o.bezel * 2) + 1);
  const table = new Float32Array(n);
  let max = 0, out = 0;
  for (let i = 0; i < n; i++) {
    table[i] = bendAt(i / 2, o);
    max = Math.max(max, Math.abs(table[i]));
    out = Math.max(out, -table[i] - i / 2);
  }
  return { table, max, out, at: (d) => lerpTable(table, d * 2) };
}
function lerpTable(table, x) {
  if (x <= 0) return table[0];
  const i = Math.floor(x);
  if (i >= table.length - 1) return 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

// src/field.js
function boxField(x, y, w, h, r, out) {
  const px = x - w / 2, py = y - h / 2;
  const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
  const sx = px < 0 ? 1 : -1, sy = py < 0 ? 1 : -1;
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1e-6;
    out.x = sx * qx / len;
    out.y = sy * qy / len;
    return r - len;
  }
  if (qx > qy) {
    out.x = sx;
    out.y = 0;
    return r - qx;
  }
  out.x = 0;
  out.y = sy;
  return r - qy;
}
var FAR = 1e12;
var HALF = 127.5;
function outlineField(a, w, h) {
  const out = new Float32Array(w * h), near = new Int32Array(w * h).fill(-1), X = [], Y = [], nx = [], ny = [];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const v2 = a[i] - HALF, r = x < w - 1 ? a[i + 1] - HALF : v2, l = x ? a[i - 1] - HALF : v2, d = y < h - 1 ? a[i + w] - HALF : v2, u = y ? a[i - w] - HALF : v2, up = v2 > 0;
    const R = r > 0 !== up, L = l > 0 !== up, D = d > 0 !== up, U = u > 0 !== up;
    if (!R && !L && !D && !U) continue;
    const g = Math.hypot(r - l, d - u) || 1, gx = (r - l) / g, gy = (d - u) / g;
    const cross = (R || L) && (Math.abs(gx) >= Math.abs(gy) || !(D || U)) ? (R ? -v2 / (v2 - r) : v2 / (v2 - l)) * gx : (D ? -v2 / (v2 - d) : v2 / (v2 - u)) * gy;
    near[i] = X.length;
    X.push(x - cross * gx);
    Y.push(y - cross * gy);
    nx.push(gx);
    ny.push(gy);
  }
  const pass = (i, from, y) => {
    const o = near[from], m = near[i];
    if (o >= 0 && (m < 0 || Math.abs(Y[o] - y) < Math.abs(Y[m] - y))) near[i] = o;
  };
  for (let y = 1, i = w; y < h; y++) for (let x = 0; x < w; x++, i++) pass(i, i - w, y);
  for (let y = h - 2; y >= 0; y--) for (let x = 0, i = y * w; x < w; x++, i++) pass(i, i + w, y);
  const f = new Float64Array(w), v = new Int32Array(w), z = new Float64Array(w + 1);
  for (let y = 0, i = 0; y < h; y++) {
    let k = -1;
    for (let q = 0; q < w; q++) {
      const o = near[y * w + q];
      if (o < 0) continue;
      const x = X[o], e = (Y[o] - y) ** 2;
      let s = -FAR, worse = false;
      while (k >= 0) {
        const p = X[v[k]], gap = x - p;
        if (gap < 1e-3) {
          if (e >= f[k]) {
            worse = true;
            break;
          }
          k--;
          continue;
        }
        s = (e + x * x - f[k] - p * p) / (2 * gap);
        if (s > z[k]) break;
        k--;
      }
      if (!worse) {
        v[++k] = o;
        f[k] = e;
        z[k] = k ? s : -FAR;
        z[k + 1] = FAR;
      }
    }
    for (let q = 0, j = 0; q < w; q++, i++) {
      const up = a[i] > HALF ? 1 : -1;
      if (k < 0) {
        out[i] = up * (w + h);
        continue;
      }
      while (z[j + 1] < q) j++;
      const o = v[j], dx = q - X[o], dy = y - Y[o], far = Math.sqrt(dx * dx + dy * dy), t = Math.min(1, far / 2);
      out[i] = (dx * nx[o] + dy * ny[o]) * (1 - t) + up * far * t;
    }
  }
  return out;
}
function smooth(src, w, h, radius) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) run(a, b, y * w, 1, w, radius);
    for (let x = 0; x < w; x++) run(b, a, x, w, h, radius);
  }
  return a;
}
function run(src, dst, at, step, n, radius) {
  const r = Math.floor(radius), part2 = radius - r, k = 1 / (2 * radius + 1), end = n - 1;
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += src[at + Math.min(end, Math.max(0, i)) * step];
  for (let i = 0; i < n; i++) {
    const next = src[at + Math.min(end, i + r + 1) * step];
    dst[at + i * step] = (sum + part2 * (next + src[at + Math.max(0, i - r - 1) * step])) * k;
    sum += next - src[at + Math.max(0, i - r) * step];
  }
}

// src/paint.js
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}
var pen = (c) => c.getContext("2d", { willReadFrequently: true });
function tileOf(w, h, r, edge) {
  const c = Math.ceil(Math.max(r, edge)) + 1;
  const cx = Math.min(c, Math.floor(w / 2)), cy = Math.min(c, Math.floor(h / 2));
  return { cx, cy, w: w > 2 * cx ? 2 * cx + 1 : w, h: h > 2 * cy ? 2 * cy + 1 : h };
}
function walkBox(w, h, r, bezel, k, fn, m = 0) {
  const n = { x: 0, y: 0 }, q = { x: 0, y: 0 }, W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k);
  const r2 = Math.min(Math.max(r, bezel), w / 2, h / 2);
  const c = Math.max(r, bezel);
  for (let j = 0; j < H; j++) {
    const py = (j + 0.5) / k - m, flat = py > bezel && py < h - bezel;
    for (let x = 0; x < W; x++) {
      const px = (x + 0.5) / k - m;
      if (flat && px > c && px < w - c) {
        x = Math.max(x, Math.floor((w - c + m) * k) - 1);
        continue;
      }
      const d = boxField(px, py, w, h, r, n);
      if (d >= bezel) continue;
      if (r2 > r) boxField(px, py, w, h, r2, q);
      else {
        q.x = n.x;
        q.y = n.y;
      }
      fn(j * W + x, d, q.x, q.y);
    }
  }
}
var grain = (x, y) => {
  const v = 52.9829189 * ((0.06711056 * x + 583715e-8 * y) % 1);
  return v - Math.floor(v);
};
function bendImage(W, H, max, walk) {
  const c = canvas(W, H), x = pen(c);
  x.fillStyle = "rgb(128,128,128)";
  x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H), p = img.data;
  walk((i, bx, by, cover = 1) => {
    const g = grain(i % W, i / W | 0), q = grain(i % W + 47, (i / W | 0) + 17);
    p[i * 4] = Math.floor(127.5 + 127.5 * bx / max + g);
    p[i * 4 + 1] = Math.floor(127.5 + 127.5 * by / max + q);
    if (cover < 1) p[i * 4 + 3] = Math.round(255 * cover);
  });
  x.putImageData(img, 0, 0);
  return { c, parts: [{ x: ALL, y: ALL, url: c.toDataURL() }], scale: 2 * max, max };
}
var ALL = 0;
var START = 1;
var MID = 2;
var END = 3;
var MIDDLE = { x: MID, y: MID };
var spanOf = (part2, size, c, m) => part2 === START ? [-m, c + m] : part2 === MID ? [c - 1, Math.max(0, size - 2 * c + 2)] : part2 === END ? [size - c, c + m] : [-m, size + m * 2];
function cutBend(w, h, r, edge, k, m, max, at, cover = () => 1) {
  const c = Math.ceil(Math.max(r, edge)) + 1, long = [w, h].map((v2) => v2 > 2 * c + 8);
  if (!long[0] && !long[1]) return null;
  const r2 = Math.min(Math.max(r, edge), w / 2, h / 2), n = { x: 0, y: 0 }, q = { x: 0, y: 0 }, v = { x: 0, y: 0 };
  const draw = (x, y) => {
    const [x0, X] = spanOf(x, w, c, m), [y0, Y] = spanOf(y, h, c, m), W = x === MID ? 1 : Math.ceil(X * k), H = y === MID ? 1 : Math.ceil(Y * k);
    return bendImage(W, H, max, (put) => {
      for (let i = 0; i < W * H; i++) {
        const px = x0 + (i % W + 0.5) * X / W, py = y0 + ((i / W | 0) + 0.5) * Y / H, d = boxField(px, py, w, h, r, n);
        if (d >= edge) continue;
        if (r2 > r) boxField(px, py, w, h, r2, q);
        else {
          q.x = n.x;
          q.y = n.y;
        }
        at(d, q.x, q.y, v);
        put(i, v.x, v.y, cover(d));
      }
    }).parts[0].url;
  };
  const cols = long[0] ? [MID, START, END] : [ALL], rows = long[1] ? [MID, START, END] : [ALL], parts = [];
  for (const y of rows) for (const x of cols) if (x !== MID || y !== MID) parts.push({ x, y, url: draw(x, y) });
  parts.sort((a, b) => (b.x === MID || b.y === MID) - (a.x === MID || a.y === MID));
  return { parts, c, flat: long[0] && long[1], scale: 2 * max, max };
}
var fine = (w, h, dpr2) => w * h * dpr2 * dpr2 < 4e5 ? dpr2 : 1;
var ZOOMED = 0.5;
function boxBend(w, h, r, o, dpr2 = 1, m = 0, light = false) {
  const bend = bendTable(o), pull = 1 - 1 / (o.zoom || 1), k = light && pull ? ZOOMED : fine(w, h, dpr2);
  const max = bend.max + Math.abs(pull) * (Math.max(w, h) / 2 + m) || 1, W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k);
  const shaped = !!(light && m), cover = shaped ? (d) => Math.max(0, Math.min(1, d * k + 0.5)) : void 0;
  const cut2 = light && !pull && cutBend(w, h, r, o.bezel, k, m, max, (d, nx, ny, v) => {
    const s = bend.at(d);
    v.x = nx * s;
    v.y = ny * s;
  }, cover);
  if (cut2) return { m, shaped, out: bend.out, ...cut2 };
  const px = (i) => w / 2 + m - (i % W + 0.5) / k, py = (i) => h / 2 + m - ((i / W | 0) + 0.5) / k;
  return { m, shaped, out: bend.out, ...bendImage(W, H, max, (put) => {
    if (pull) for (let i = 0; i < W * H; i++) put(i, px(i) * pull, py(i) * pull);
    walkBox(w, h, r, o.bezel, k, (i, d, nx, ny) => {
      const v = bend.at(d);
      put(i, nx * v + px(i) * pull, ny * v + py(i) * pull, cover == null ? void 0 : cover(d));
    }, m);
  }) };
}
var fade = (d, band) => {
  const t = Math.max(0, Math.min(1, (d / band - 0.68) / 0.32));
  return 1 - t * t * (3 - 2 * t);
};
function boxTurn(w, h, r, band, dpr2 = 1, m = 0, light = false) {
  const k = light ? 1 : fine(w, h, dpr2), W = Math.round((w + m * 2) * k), H = Math.round((h + m * 2) * k), b = Math.min(band, w / 2, h / 2);
  const cut2 = light && cutBend(w, h, r, b, k, m, 1, (d, nx, ny, v) => {
    const s = fade(d, b);
    v.x = ny * s;
    v.y = -nx * s;
  });
  if (cut2) return { m, ...cut2 };
  return { m, ...bendImage(W, H, 1, (put) => walkBox(w, h, r, b, k, (i, d, nx, ny) => {
    const v = fade(d, b);
    put(i, ny * v, -nx * v);
  }, m)) };
}
function slopeOf(f, W, H, i, n) {
  const x = i % W, y = i / W | 0;
  const gx = f[x < W - 1 ? i + 1 : i] - f[x ? i - 1 : i], gy = f[y < H - 1 ? i + W : i] - f[y ? i - W : i], len = Math.hypot(gx, gy);
  n.x = len > 1e-4 ? gx / len : 0;
  n.y = len > 1e-4 ? gy / len : 0;
  return len;
}
function fieldBend(d, soft2, W, H, k, o) {
  const bend = bendTable(o), n = { x: 0, y: 0 }, full = 2 / k;
  return { m: 0, ...bendImage(W, H, bend.max || 1, (put) => {
    for (let i = 0; i < d.length; i++) {
      if (d[i] <= 0) continue;
      const flat = Math.min(1, slopeOf(soft2, W, H, i, n) / full), v = bend.at(d[i]) * flat;
      put(i, n.x * v, n.y * v);
    }
  }) };
}
function fieldTurn(d, soft2, W, H, k, band) {
  const n = { x: 0, y: 0 };
  return { m: 0, ...bendImage(W, H, 1, (put) => {
    for (let i = 0; i < d.length; i++) {
      if (d[i] <= 0 || d[i] >= band) continue;
      slopeOf(soft2, W, H, i, n);
      const v = fade(d[i], band);
      put(i, n.y * v, -n.x * v);
    }
  }) };
}
function fieldLight(x, d, soft2, alpha, W, H, k, o) {
  const img = x.createImageData(W, H), p = img.data, n = { x: 0, y: 0 }, full = 2 / k;
  for (let i = 0; i < d.length; i++) {
    if (!alpha[i]) continue;
    const flat = Math.min(1, slopeOf(soft2, W, H, i, n) / full), at = Math.max(0.4, d[i]);
    putLight(p, i, beadAt(d[i], n.x, n.y, slopeAt(at, o) * flat, o), 0.5 * o.shade * Math.exp(-((d[i] / 0.8) ** 2)) + 0.32 * o.shade * Math.exp(-d[i] / (o.bezel * 0.3)));
    p[i * 4 + 3] = p[i * 4 + 3] * alpha[i] / 255;
  }
  x.putImageData(img, 0, 0);
}
function beadAt(d, nx, ny, slope, o) {
  if (d < -0.5) return 0;
  const a = o.light * Math.PI / 180, facing = ny * Math.cos(a) - nx * Math.sin(a);
  const lit = Math.max(0, facing), far = Math.max(0, -facing), cover = Math.min(1, d + 0.5);
  const line = Math.exp(-(((d / o.rim - 0.6) / 0.62) ** 2)) * (0.1 + 0.9 * lit ** 2.4 + 0.66 * far ** 2.6);
  const hx = 0.8192, hz = 1.5736, hl = Math.hypot(hx, hz), len = Math.hypot(slope, 1);
  const shine = (f, p) => Math.max(0, (slope * f * hx + hz) / (len * hl)) ** p - (hz / hl) ** p;
  const soft2 = d < o.bezel ? 0.4 * Math.max(0, shine(facing, 26)) + 0.22 * Math.max(0, shine(-facing, 34)) : 0;
  return Math.min(1, (line + soft2) * o.shine * cover);
}
function lightAt(d, nx, ny, o) {
  if (d < -0.5) return 0;
  const a = o.light * Math.PI / 180, f = ny * Math.cos(a) - nx * Math.sin(a), e = d / (o.scale || 1);
  const lit = (f > 0 ? 1 : o.back) * Math.abs(f) ** 1.6, cover = Math.min(1, d + 0.5);
  const line = Math.min(1, o.shine) * Math.exp(-(((e / o.rim - 0.75) / 0.62) ** 2)) * (o.side + (1 - o.side) * lit);
  const glow2 = Math.min(1, o.glow) * Math.exp(-((Math.max(0, e - 0.8) / 2.8) ** 2)) * lit;
  return (line + glow2 - line * glow2) * cover;
}
var shadeAt = (d, o) => o.shade * Math.exp(-(((d + 0.2) / 0.55) ** 2));
function putLight(p, i, white, black) {
  const a = white + black * (1 - white), v = a > 1e-4 ? Math.round(255 * white / a) : 255;
  p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
  p[i * 4 + 3] = Math.round(a * 255);
}
var HAIR = 1;
var EDGE = 9;
function boxLight(w, h, r, o, dpr2, whole = false) {
  const edge = EDGE * Math.max(1, o.scale || 1), t = whole ? { w, h, cx: 0, cy: 0 } : tileOf(w, h, r, edge), c = canvas(Math.round((t.w + HAIR * 2) * dpr2), Math.round((t.h + HAIR * 2) * dpr2));
  const x = pen(c), img = x.createImageData(c.width, c.height);
  walkBox(t.w, t.h, r, edge, dpr2, (i, d, nx, ny) => putLight(img.data, i, lightAt(d, nx, ny, o), shadeAt(d, o)), HAIR);
  x.putImageData(img, 0, 0);
  return { url: c.toDataURL(), cx: t.cx + HAIR, cy: t.cy + HAIR, out: HAIR, dpr: dpr2, whole };
}

// src/base.js
function engineOf() {
  if (typeof navigator === "undefined" || typeof CSS === "undefined") return "none";
  return /Chrom(e|ium)\//.test(navigator.userAgent) && CSS.supports("backdrop-filter", "url(#a)") ? "live" : "copy";
}
var config = { engine: engineOf(), source: null, speed: 1 };
var numeric = ["bezel", "depth", "gap", "ior", "blur", "saturate", "rainbow", "light", "shine", "glow", "rim", "scale", "shade", "back", "side", "radius", "amount", "zoom", "bright", "round", "grow", "wide", "rush", "glint", "speed", "stretch", "bar"];
function cssOptions(el, prefix = "--glass-") {
  const cs = getComputedStyle(el), out = {};
  for (const k of numeric) {
    const v = parseFloat(cs.getPropertyValue(prefix + k));
    if (!Number.isNaN(v)) out[k] = v;
  }
  const p = cs.getPropertyValue(prefix + "profile").trim();
  if (p) out.profile = p;
  return out;
}
var make = (cls, parent, tag = "lg-layer") => {
  const el = document.createElement(tag);
  el.className = cls;
  return parent ? parent.appendChild(el) : el;
};
function radiusOf(el, w, h) {
  const v = getComputedStyle(el).borderTopLeftRadius, n = parseFloat(v) || 0;
  return Math.min(v.includes("%") ? n / 100 * Math.min(w, h) : n, w / 2, h / 2);
}
function rgba(colour) {
  const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(colour || "");
  return m ? [+m[1], +m[2], +m[3], m[4] === void 0 ? 1 : +m[4]] : [0, 0, 0, 0];
}
var isDark = (colour) => {
  const [r, g, b] = rgba(colour);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255 < 0.55;
};
var visible = (blur) => blur * (window.devicePixelRatio || 1) < 0.7 ? 0 : blur;
function filterCss(o, url) {
  return `${o.blur > 0 ? `blur(${o.blur}px) ` : ""}${url ? url + " " : ""}saturate(${o.saturate})${(o.bright ?? 1) !== 1 ? ` brightness(${o.bright})` : ""}`;
}
function setBackdrop(el, value) {
  el.style.webkitBackdropFilter = value;
  el.style.backdropFilter = value;
}
function setLight(el, t) {
  el.style.inset = -t.out + "px";
  if (t.whole) {
    el.style.borderWidth = 0;
    el.style.background = `url(${t.url}) 0 0/100% 100% no-repeat`;
    return;
  }
  el.style.borderWidth = `${t.cy}px ${t.cx}px`;
  el.style.borderImage = `url(${t.url}) ${t.cy * t.dpr} ${t.cx * t.dpr} fill / ${t.cy}px ${t.cx}px / 0 stretch`;
}
function sourceOf(el, own) {
  var _a;
  const s = own || (((_a = el.closest("[data-glass-source]")) == null ? void 0 : _a.dataset.glassSource) ?? config.source);
  if (typeof s !== "string") return s || null;
  for (let p = s && el.parentElement; p; p = p.parentElement) {
    const found = [...p.querySelectorAll(s)].find((e) => !isOurs(e));
    if (found) return found;
  }
  return s && document.querySelector(s) || null;
}
var panes = /* @__PURE__ */ new WeakMap();
function paneUnder(el) {
  for (let p = el.parentElement; p; p = p.parentElement) if (panes.has(p)) return panes.get(p);
  return null;
}
function rectIn(host, item) {
  const a = host.getBoundingClientRect(), b = item.getBoundingClientRect(), k = a.width / host.offsetWidth || 1;
  return { x: (b.left - a.left) / k - host.clientLeft, y: (b.top - a.top) / k - host.clientTop, w: b.width / k, h: b.height / k };
}
var isOurs = (el) => {
  var _a;
  return !!((_a = el.closest) == null ? void 0 : _a.call(el, "lg-layer"));
};
var themed = /* @__PURE__ */ new Set();
var watching = false;
function onTheme(fn) {
  var _a, _b;
  themed.add(fn);
  if (!watching) {
    watching = true;
    const all2 = () => requestAnimationFrame(() => themed.forEach((f) => f()));
    (_b = (_a = matchMedia("(prefers-color-scheme: dark)")).addEventListener) == null ? void 0 : _b.call(_a, "change", all2);
    new MutationObserver(all2).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-mode", "data-color-scheme"] });
  }
  return () => themed.delete(fn);
}
var clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== void 0));
function nudge(el) {
  const cs = getComputedStyle(el), t = (cs.translate || "none") === "none" ? ["0px"] : cs.translate.split(" "), k = (cs.scale || "none") === "none" ? [1] : cs.scale.split(" ");
  el.dataset.lgBusy = "";
  return {
    put(x, y, sx, sy) {
      el.style.translate = `calc(${t[0]} + ${x.toFixed(2)}px) calc(${t[1] || "0px"} + ${y.toFixed(2)}px)`;
      el.style.scale = `${(k[0] * sx).toFixed(4)} ${((k[1] || k[0]) * sy).toFixed(4)}`;
    },
    end() {
      el.style.translate = el.style.scale = "";
      delete el.dataset.lgBusy;
    }
  };
}
var listener = (off) => (t, n, f, o) => {
  t.addEventListener(n, f, o);
  off.push(() => t.removeEventListener(n, f, o));
};
function onSet(el, prop, fn) {
  const own = Object.getOwnPropertyDescriptor(el, prop), d = own || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), prop);
  if (!(d == null ? void 0 : d.set)) return () => {
  };
  Object.defineProperty(el, prop, { configurable: true, enumerable: d.enumerable, get() {
    return d.get.call(this);
  }, set(v) {
    d.set.call(this, v);
    fn();
  } });
  return () => {
    if (own) Object.defineProperty(el, prop, own);
    else delete el[prop];
  };
}
var setValue = (input, v) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, v);
function keepStyle(el, names) {
  const was = names.map((n) => [n, el.style.getPropertyValue(n)]);
  return () => {
    for (const [n, v] of was) if (v) el.style.setProperty(n, v);
    else el.style.removeProperty(n);
    for (const a of ["style", "class"]) if (el.getAttribute(a) === "") el.removeAttribute(a);
  };
}

// src/lens.js
var NS = "http://www.w3.org/2000/svg";
var store;
var count = 0;
function node(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return parent ? parent.appendChild(el) : el;
}
function shelf() {
  if (store && store.isConnected) return store;
  store = node("svg", { width: 0, height: 0, "aria-hidden": "true", class: "lg-store" });
  store.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  return document.body.appendChild(store);
}
var PRISM = [[-1, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 1]];
var Lens = class {
  constructor() {
    this.id = "lg-" + ++count;
    this.url = `url(#${this.id})`;
    this.boxed = config.engine === "copy";
    this.el = node("filter", {
      id: this.id,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      filterUnits: this.boxed ? "objectBoundingBox" : "userSpaceOnUse",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB"
    }, shelf());
  }
  size(w, h) {
    if (!this.boxed) {
      this.el.setAttribute("width", w);
      this.el.setAttribute("height", h);
    }
  }
  /**
   * map: { parts, scale, m }, box: w x h in CSS px, `pad` px of extra room on every side.
   * `turn`, a second map, says which way the rim runs; with it the colours part.
   * `blur` puts the frost inside the filter. Safari misplaces url() when it comes after
   * a blur() in the same list, so copies are blurred here and only live glass uses blur().
   * `melt` is a last blur that hides the single pixels; glass that magnifies needs a little more.
   */
  set(map, w, h, { turn = null, pad = 0, blur = null, melt = 0.4, on = null } = {}) {
    this.map = map;
    this.turned = turn;
    this.pad = pad;
    this.on = on;
    this.pictures = [];
    this.size(w + pad * 2, h + pad * 2);
    if (on) this.over(on, w, h);
    const kids = document.createDocumentFragment();
    const picture = (m, result) => {
      const names = m.parts.length > 1 ? m.parts.map((p, i) => result + i) : [result];
      if (m.flat) {
        this.pictures.push([m, MIDDLE, node("feFlood", { "flood-color": "rgb(128,128,128)", result: result + "-" }, kids)]);
        names.unshift(result + "-");
      }
      m.parts.forEach((p, i) => this.pictures.push([m, p, node("feImage", { href: p.url, preserveAspectRatio: "none", result: names[i + !!m.flat] }, kids)]));
      if (names.length > 1) {
        const all2 = node("feMerge", { result }, kids);
        for (const n of names) node("feMergeNode", { in: n }, all2);
      }
    };
    const push = (from, by, result) => node("feDisplacementMap", { in: from, in2: by, xChannelSelector: "R", yChannelSelector: "G", ...result && { result } }, kids);
    picture(map, "map");
    if (turn) picture(turn, "turn");
    this.fog = blur === null ? null : node("feGaussianBlur", { in: "SourceGraphic", stdDeviation: blur, result: "page" }, kids);
    this.bend = push(this.fog ? "page" : "SourceGraphic", "map", "bent");
    this.taps = [];
    if (turn) {
      PRISM.forEach(([at, r, g, b], i) => {
        if (at) this.taps.push([at, push("bent", "turn", "t" + i)]);
        node("feColorMatrix", { in: at ? "t" + i : "bent", type: "matrix", values: `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`, result: "c" + i }, kids);
        if (i) node("feComposite", { in: i > 1 ? "s" + (i - 1) : "c0", in2: "c" + i, operator: "arithmetic", k1: 0, k2: 1, k3: 1, k4: 0, result: "s" + i }, kids);
      });
    }
    this.last = this.boxed ? [node("feGaussianBlur", { stdDeviation: melt }, kids)] : ["across", "down"].map(() => node("feGaussianBlur", {}, kids));
    this.melt(melt);
    if (map.shaped) node("feComposite", { in2: "map", operator: "in" }, kids);
    this.lay(w, h);
    this.el.replaceChildren(kids);
    this.strength(1);
    this.part(0);
  }
  /** The filter sits on something that lies at `on` under the glass, and covers all of the glass, not just that. */
  over(on, w, h) {
    const a = { filterUnits: "objectBoundingBox", x: -on.x / on.w, y: -on.y / on.h, width: w / on.w, height: h / on.h };
    for (const k in a) this.el.setAttribute(k, a[k]);
  }
  /** Puts the maps, or the parts they are cut into, where they belong. */
  lay(w, h) {
    const { pad, on } = this;
    for (const [m, p, el] of this.pictures) {
      const [x, W] = spanOf(p.x, w, m.c, m.m), [y, H] = spanOf(p.y, h, m.c, m.m), a = { x: pad + x - ((on == null ? void 0 : on.x) || 0), y: pad + y - ((on == null ? void 0 : on.y) || 0), width: W, height: H };
      for (const k in a) el.setAttribute(k, a[k]);
    }
  }
  /** Fits the maps it already has to another size. */
  stretch(w, h) {
    if (!this.pictures) return;
    this.size(w + this.pad * 2, h + this.pad * 2);
    this.lay(w, h);
  }
  /** 0 = flat window, 1 = the full bend. Cheap: no map is redrawn. */
  strength(k) {
    this.bend.setAttribute("scale", (this.map.scale * k).toFixed(2));
  }
  /** How far the colours part along the rim, px to each side. Just as cheap. */
  part(px) {
    for (const [at, el] of this.taps) el.setAttribute("scale", (2 * px * at).toFixed(2));
  }
  frost(blur) {
    var _a;
    (_a = this.fog) == null ? void 0 : _a.setAttribute("stdDeviation", blur);
  }
  melt(blur) {
    this.last.forEach((e, i) => e.setAttribute("stdDeviation", this.boxed ? blur : i ? `0 ${blur}` : `${blur} 0`));
  }
  destroy() {
    this.el.remove();
  }
};

// src/copy.js
var KEEP = `display position top right bottom left float box-sizing width height min-width min-height max-width max-height aspect-ratio
margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left
border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style
border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius
flex-direction flex-wrap flex-grow flex-shrink flex-basis order align-items align-self align-content justify-content justify-items justify-self row-gap column-gap
grid-template-columns grid-template-rows grid-auto-flow grid-column-start grid-column-end grid-row-start grid-row-end column-count
font-family font-size font-weight font-style font-stretch font-variation-settings font-feature-settings line-height letter-spacing word-spacing
text-align text-transform text-decoration-line text-indent text-shadow white-space overflow-x overflow-y text-overflow vertical-align direction writing-mode
transform transform-origin translate rotate scale opacity visibility object-fit object-position z-index list-style-type box-shadow filter mix-blend-mode clip-path
background-image background-size background-position background-repeat background-clip background-origin mask-image mask-size mask-position mask-repeat
stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset fill-opacity stroke-opacity fill-rule`.split(/\s+/);
var COLOURS = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "fill", "stroke"];
var DROP = /* @__PURE__ */ new Set(["id", "name", "role", "tabindex", "for", "href", "autofocus", "autoplay"]);
function print(from, to, ink2) {
  const cs = getComputedStyle(from), s = to.style;
  if (!s) return;
  for (const p of KEEP) {
    const v = cs.getPropertyValue(p);
    if (v) s.setProperty(p, v);
  }
  if (cs.visibility === (from.parentElement ? getComputedStyle(from.parentElement).visibility : "visible")) s.removeProperty("visibility");
  for (const p of COLOURS) {
    const v = cs.getPropertyValue(p);
    if (v) s.setProperty(p, v === ink2 ? p === "color" ? "inherit" : "currentColor" : v);
  }
  s.setProperty("transition", "none");
  s.setProperty("animation", "none");
}
var strip = (el) => {
  for (const a of [...el.attributes]) if (DROP.has(a.name) && !(a.name === "href" && el instanceof SVGElement) || /^(aria-|data-|on)/.test(a.name)) el.removeAttribute(a.name);
};
var family = (el) => [el, ...el.querySelectorAll("*")];
var painted = (el) => {
  const cs = getComputedStyle(el);
  return cs.backgroundImage !== "none" || rgba(cs.backgroundColor)[3] > 0;
};
function inkOf(items) {
  const layer = make("lg-ink");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  for (const it of items) {
    const copy = it.el.cloneNode(true), from = family(it.el), to = family(copy), ink2 = getComputedStyle(it.el).color;
    const own = /* @__PURE__ */ new Set();
    from.forEach((el, i) => {
      if (i && (own.has(el.parentElement) || painted(el))) own.add(el);
      print(el, to[i], own.has(el) ? null : ink2);
      strip(to[i]);
    });
    Object.assign(copy.style, {
      position: "absolute",
      left: it.x + "px",
      top: it.y + "px",
      right: "auto",
      bottom: "auto",
      width: it.w + "px",
      height: it.h + "px",
      boxSizing: "border-box",
      margin: 0,
      transform: "none",
      background: "none",
      boxShadow: "none",
      borderColor: "transparent",
      color: "inherit",
      clipPath: "none",
      maxWidth: "none",
      minWidth: 0
    });
    layer.appendChild(copy);
  }
  return layer;
}
function pageOf(source) {
  const copy = source.cloneNode(true), from = family(source), to = family(copy), all2 = from.length <= 700, films2 = [];
  from.forEach((el, i) => {
    const c = to[i], tag = c.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEMPLATE") {
      c.remove();
      return;
    }
    if (!c.isConnected && i && !copy.contains(c)) return;
    if (i && (el.hasAttribute("data-glass") || el.classList.contains("lg-host"))) {
      c.replaceChildren();
      c.removeAttribute("class");
      print(el, c);
      c.style.visibility = "hidden";
      strip(c);
      return;
    }
    if (all2 || !i) print(el, c);
    if (!i && getComputedStyle(el).visibility !== "visible") c.style.visibility = "hidden";
    strip(c);
    if (tag === "CANVAS") {
      try {
        c.getContext("2d").drawImage(el, 0, 0);
      } catch {
      }
    }
    if (tag === "VIDEO") {
      const still2 = make("lg-film", null, "canvas");
      still2.style.cssText = c.style.cssText;
      c.replaceWith(still2);
      films2.push(el);
    }
  });
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  return { copy, films: films2 };
}

// src/film.js
var films = /* @__PURE__ */ new WeakMap();
function open(video) {
  const users = /* @__PURE__ */ new Set(), all2 = () => users.forEach((draw) => draw());
  const f = { users, still: null }, frames = "requestVideoFrameCallback" in video;
  let running2 = false;
  const next = () => frames ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  const step = () => {
    all2();
    if (users.size && (frames || !video.paused)) next();
    else running2 = false;
  };
  f.run = () => {
    if (!running2 && users.size && (frames || !video.paused)) {
      running2 = true;
      next();
    }
  };
  for (const n of ["loadeddata", "seeked", "playing", "resize", "emptied"]) video.addEventListener(n, () => {
    if (users.size) {
      all2();
      f.run();
    }
  });
  const lend = () => {
    if (!video.poster) return;
    const p = new Image();
    p.onload = () => {
      f.still = p;
      all2();
    };
    p.src = video.poster;
  };
  lend();
  new MutationObserver(lend).observe(video, { attributes: true, attributeFilter: ["poster"] });
  films.set(video, f);
  return f;
}
function follow(video, draw) {
  const f = films.get(video) || open(video);
  f.users.add(draw);
  f.run();
  return () => f.users.delete(draw);
}
var PICTURES = { IMG: (e) => [e.naturalWidth, e.naturalHeight], VIDEO: (e) => [e.videoWidth, e.videoHeight], CANVAS: (e) => [e.width, e.height] };
function fitted(el, w, h, as = el) {
  const [iw, ih] = PICTURES[as.tagName](as);
  if (!iw || !ih) return null;
  const cs = getComputedStyle(el), fit = cs.objectFit, a = w / iw, b = h / ih;
  let kx = a, ky = b;
  if (fit === "cover") kx = ky = Math.max(a, b);
  else if (fit === "contain") kx = ky = Math.min(a, b);
  else if (fit === "none") kx = ky = 1;
  else if (fit === "scale-down") kx = ky = Math.min(1, a, b);
  const at = cs.objectPosition.split(" ").map((v, i) => {
    const n = parseFloat(v);
    return v.includes("%") ? (i ? h - ih * ky : w - iw * kx) * n / 100 : n;
  });
  return { x: at[0], y: at[1] ?? at[0], w: iw * kx, h: ih * ky };
}
var shownOf = (video) => {
  var _a;
  return video.readyState > 1 ? video : (_a = films.get(video)) == null ? void 0 : _a.still;
};
function shoot(video, pen2, x, y, w, h) {
  const what = shownOf(video), at = what && fitted(video, w, h, what);
  if (at) pen2.drawImage(what, x + at.x, y + at.y, at.w, at.h);
}

// src/mirror.js
var live = /* @__PURE__ */ new Set();
var afloat = /* @__PURE__ */ new Set();
var queued = false;
var wired = false;
function syncAll() {
  queued = false;
  live.forEach((m) => m.place());
  afloat.forEach((it) => it.draw());
}
function syncSoon() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(syncAll);
  }
}
var until = 0;
var still = () => performance.now() > until;
function follow2() {
  if (still()) {
    until = performance.now() + 900;
    (function next() {
      syncAll();
      if (!still()) requestAnimationFrame(next);
    })();
  } else until = performance.now() + 900;
}
var float = { add: (it) => afloat.add(it), delete: (it) => {
  afloat.delete(it);
  live.forEach((m) => m.forget(it));
} };
var spill = (it) => live.forEach((m) => {
  if (m.source === it.source) m.take(it);
});
var originals = /* @__PURE__ */ new WeakMap();
function original(source) {
  let o = originals.get(source);
  if (!o) {
    o = { copy: null, users: /* @__PURE__ */ new Set() };
    o.watch = new MutationObserver((list) => {
      if (list.every((m) => {
        var _a, _b;
        return (_b = (_a = m.target).closest) == null ? void 0 : _b.call(_a, ".lg-host,[data-glass]");
      })) return;
      syncSoon();
      clearTimeout(o.later);
      o.later = setTimeout(() => {
        o.copy = null;
        o.users.forEach((m) => m.copy());
      }, 120);
    });
    originals.set(source, o);
  }
  return o;
}
var Mirror = class {
  constructor(source, frame2, look = "") {
    this.source = source;
    this.frame = frame2;
    this.look = look;
    this.over = /* @__PURE__ */ new Map();
    this.zoom = 1;
    if (!wired) {
      wired = true;
      addEventListener("scroll", syncSoon, { capture: true, passive: true });
      addEventListener("resize", syncSoon, { passive: true });
      addEventListener("pointermove", (e) => {
        if (e.buttons) syncSoon();
      }, { capture: true, passive: true });
      for (const n of ["transitionrun", "animationstart"]) addEventListener(n, follow2, { capture: true, passive: true });
    }
    const o = this.o = original(source);
    if (!o.users.size) o.watch.observe(source, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "src", "style", "hidden"] });
    o.users.add(this);
    live.add(this);
    this.size = new ResizeObserver(() => this.sync());
    this.size.observe(source);
    this.copy();
  }
  copy() {
    var _a;
    const film = this.source.tagName === "VIDEO", page = film ? null : this.o.copy ||= pageOf(this.source), next = film ? make("lg-film", null, "canvas") : page.copy.cloneNode(true);
    (_a = this.films) == null ? void 0 : _a.forEach((f) => f.end());
    this.film = film;
    this.films = film ? [{ end: follow(this.source, () => this.place()) }] : page.films.map((v, i) => {
      const c = next.querySelectorAll(".lg-film")[i], draw = () => {
        const w = v.clientWidth, h = v.clientHeight;
        if (!w || this.hidden) return;
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        shoot(v, c.getContext("2d"), 0, 0, w, h);
      };
      draw();
      return { end: follow(v, draw) };
    });
    next.style.cssText += ";position:absolute!important;right:auto!important;bottom:auto!important;margin:0!important;transform:none!important;pointer-events:none!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important";
    if (this.el) this.el.replaceWith(next);
    else this.frame.prepend(next);
    this.el = next;
    this.seen = null;
    this.sync();
  }
  sync() {
    this.place();
    afloat.forEach((it) => {
      if (it.source === this.source) it.draw();
    });
  }
  /** Nobody sees it: melted away, or off the screen. */
  get hidden() {
    const f = this.frame.getBoundingClientRect();
    return !f.width || f.bottom < -60 || f.top > innerHeight + 60 || !!this.frame.closest("[data-lg-away]");
  }
  place() {
    const s = this.source.getBoundingClientRect(), f = this.frame.getBoundingClientRect();
    const k = f.width / (this.frame.offsetWidth || f.width || 1) || 1, z = this.zoom;
    const from = (a, size) => (size / 2 + (a - size / 2) * z) / k;
    const picture = /^(IMG|VIDEO|CANVAS)$/.test(this.source.tagName), q = picture ? z / k : 1;
    const put = { width: (picture ? s.width : this.source.offsetWidth) * q, height: (picture ? s.height : this.source.offsetHeight) * q, left: from(s.left - f.left, f.width), top: from(s.top - f.top, f.height) };
    const own = getComputedStyle(this.source).filter, look = `${own === "none" ? "" : own} ${this.look}`.trim();
    if (look !== this.seen) this.el.style.filter = this.seen = look;
    if (this.film) {
      if (this.hidden) return;
      const c = this.el, d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(this.frame.offsetWidth * d), H = Math.round(this.frame.offsetHeight * d);
      for (const p of ["left", "top"]) c.style.setProperty(p, "0", "important");
      c.style.setProperty("width", "100%", "important");
      c.style.setProperty("height", "100%", "important");
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      return shoot(this.source, c.getContext("2d"), put.left * d, put.top * d, put.width * d, put.height * d);
    }
    if (!picture) {
      this.el.style.transformOrigin = "0 0";
      this.el.style.scale = Math.abs(k - 1) < 1e-4 ? "" : 1 / k;
    }
    for (const p in put) this.el.style.setProperty(p, put[p].toFixed(2) + "px", "important");
  }
  /** The part of the letters that lies in this frame. Copying a shader's canvas is not free, so only if there is any. */
  take(it) {
    const f = this.frame.getBoundingClientRect(), z = this.zoom;
    let c = this.over.get(it);
    if (!f.width || !it.covers(f)) {
      if (c) c.style.display = "none";
      return;
    }
    if (!c) {
      this.over.set(it, c = make("lg-float", null, "canvas"));
      if (this.look) c.style.filter = this.look;
    }
    if (c.previousSibling !== this.el) this.el.after(c);
    c.style.display = "";
    const a = it.canvas.getBoundingClientRect(), q = it.canvas.width / a.width, w = Math.round(f.width * q), h = Math.round(f.height * q), x = c.getContext("2d");
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    } else x.clearRect(0, 0, w, h);
    x.drawImage(it.canvas, (f.width / 2 + (a.left - f.left - f.width / 2) * z) * q, (f.height / 2 + (a.top - f.top - f.height / 2) * z) * q, a.width * q * z, a.height * q * z);
  }
  forget(it) {
    var _a;
    (_a = this.over.get(it)) == null ? void 0 : _a.remove();
    this.over.delete(it);
  }
  destroy() {
    this.over.forEach((c) => c.remove());
    this.films.forEach((f) => f.end());
    live.delete(this);
    this.o.users.delete(this);
    if (!this.o.users.size) this.o.watch.disconnect();
    this.size.disconnect();
    this.el.remove();
  }
};

// src/style.js
var css = `
:where(.lg-host){position:relative;box-shadow:0 6px 24px rgba(0,0,0,.08)}
.lg-host{isolation:isolate}
.lg-host[data-lg-bare]{background-color:transparent!important}
.lg-host[data-lg-away]{visibility:hidden!important}
.lg-host[data-lg-coming]>:not(lg-layer){opacity:var(--lg-ink-o)!important;filter:var(--lg-ink-f)!important;scale:var(--lg-ink-s)!important;transition:none!important}
.lg-host[data-lg-coming=text]{color:var(--lg-ink-c)!important}
.lg-host[data-lg-busy]{transition-property:color,background-color,border-color,box-shadow,opacity!important}
lg-layer{display:block;box-sizing:border-box;margin:0!important;padding:0!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;float:none!important}
lg-layer,.lg-ink *,.lg-bent *,.lg-glint{pointer-events:none!important}
.lg-pane,.lg-pane>*,.lg-drop>*{position:absolute;inset:0;border-radius:inherit}
.lg-pane{z-index:-1}
.lg-view{overflow:hidden}
.lg-shaped{overflow:visible}
.lg-tint::after,.lg-wash::after{content:"";position:absolute;inset:0;border-radius:inherit;background:#fff;opacity:calc(var(--lg-more,0)*var(--lg-held,0))}
.lg-light{border-style:solid;border-color:transparent;border-radius:0!important}
.lg-bent{position:absolute;inset:0;transform:translate(0,0)}
.lg-room{position:absolute;left:0;top:0;transform-origin:0 0}
.lg-space{position:absolute;left:80px;top:80px}
.lg-wash,.lg-ghost{position:absolute;left:0;top:0}
.lg-flood{inset:-80px}
.lg-ghost.lg-ghost{z-index:auto;box-shadow:none}

.lg-drop,.lg-rest{position:absolute;left:0;top:0;transform-origin:50% 50%}
.lg-drop{z-index:2;display:none}
.lg-drop>.lg-glint{width:100%;height:100%}
.lg-drop::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:0 1px 8px rgba(0,0,0,.15);opacity:var(--lg-up,0)}
.lg-ink{position:absolute;inset:0;color:var(--lg-accent);border-radius:0}
.lg-ink>*{scale:var(--lg-big,1)!important}

.lg-tabs{-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.lg-tabs>.lg-drop,.lg-tabs>.lg-ink,.lg-tabs>.lg-pill{z-index:-1}
.lg-tabs [data-lg-item]{background:none!important;box-shadow:none!important}
.lg-tabs[data-lg-accent] [data-lg-on]{color:var(--lg-accent)!important}
.lg-tabs[data-lg-live] [data-lg-item]{color:var(--lg-idle)!important;transition:none!important}
.lg-tabs[data-lg-live] [data-lg-item] *{transition:none!important}
.lg-tabs[data-lg-live=done] [data-lg-on]{color:var(--lg-accent)!important}
.lg-pill{background:var(--glass-pill,var(--lg-pill))}
.lg-host[data-lg-coming]>.lg-pill{opacity:var(--lg-ink-o)}

:where(.lg-switch,.lg-slider,.lg-scrubber){box-shadow:none;vertical-align:middle;-webkit-tap-highlight-color:transparent;--lg-on:var(--glass-accent,#34c759)}
:where(.lg-switch){display:inline-block;width:calc(64px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1));border-radius:99px;cursor:pointer}
:where(.lg-slider){display:block;height:calc(28px*var(--glass-scale,1));--lg-on:var(--glass-accent,#0a84ff)}
:where(.lg-scrubber){display:block;height:calc(28px*var(--glass-scale,1));cursor:pointer;--lg-on:var(--glass-accent,currentColor)}
.lg-switch{touch-action:pan-y;-webkit-user-select:none;user-select:none}
.lg-scrubber{touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.lg-scrubber input{pointer-events:none!important}
.lg-switch input,.lg-slider input,.lg-scrubber input{position:absolute;inset:0;z-index:3;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:inherit;-webkit-appearance:none;appearance:none}
.lg-switch input{outline-color:transparent;transition:outline-color 1ms}
.lg-switch input:checked{outline-color:#0001}
.lg-slider input{touch-action:pan-y;cursor:pointer}
.lg-slider input::-webkit-slider-thumb{-webkit-appearance:none;width:calc(38px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1))}
.lg-slider input::-moz-range-thumb{width:calc(38px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1));border:0}
.lg-switch:has(:focus-visible),.lg-slider:has(:focus-visible),.lg-scrubber:not([data-lg-hand]):has(:focus-visible){outline:2px solid var(--lg-on);outline-offset:3px;border-radius:99px}
.lg-track{position:absolute;border-radius:99px;background:var(--glass-track,rgba(120,120,128,.3))}
.lg-switch .lg-track{inset:0}
.lg-slider .lg-track{left:0;right:0;top:calc(50% - 3px*var(--glass-scale,1));height:calc(6px*var(--glass-scale,1))}
.lg-scrubber .lg-track{overflow:hidden;isolation:isolate;background:var(--glass-track,color-mix(in srgb,currentColor 24%,transparent))}
.lg-fill{position:absolute;inset:0;border-radius:inherit;background:var(--lg-on)}
.lg-knob{z-index:1;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.16),0 0 1px rgba(0,0,0,.2)}
.lg-switch:has(:disabled),.lg-slider:has(:disabled),.lg-scrubber:has(:disabled){opacity:.45;cursor:default}

:where(.lg-button){cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.lg-button{-webkit-user-select:none;user-select:none}
.lg-glow{opacity:0;background:radial-gradient(circle farthest-side at var(--lg-x,50%) var(--lg-y,50%),rgba(255,255,255,.24),rgba(255,255,255,.12) 80%)}

:where(.lg-letters){box-shadow:none}
.lg-letters,.lg-letters *{color:transparent!important;-webkit-text-fill-color:transparent!important}
.lg-letters ::selection{background:rgba(255,255,255,.35)}
.lg-letters>.lg-pane,.lg-letters>.lg-pane>*{border-radius:0}
.lg-pic{width:100%;height:100%}
.lg-liquid{touch-action:pan-y;cursor:default;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.lg-liquid[data-lg-held]{-webkit-user-select:none;user-select:none}
.lg-liquid .lg-wet{inset:auto}
.lg-float{position:absolute;inset:0;width:100%;height:100%}

@media (prefers-reduced-transparency:reduce){.lg-tint{background:var(--glass-solid,Canvas)!important}}
@media (forced-colors:active){.lg-pane,.lg-drop{display:none}.lg-host{border:1px solid CanvasText}.lg-letters,.lg-letters *{color:CanvasText!important;-webkit-text-fill-color:CanvasText!important}}
`;
var done = false;
function addStyle() {
  if (done || typeof document === "undefined") return;
  done = true;
  const s = document.createElement("style");
  s.dataset.liquidGlass = "";
  s.textContent = css;
  document.head.prepend(s);
}

// src/spring.js
var Spring = class {
  constructor(x = 0) {
    this.x = x;
    this.to = x;
    this.v = 0;
  }
  /**
   * The exact answer for a damped spring after `dt` seconds, so the result does not
   * depend on the frame rate. `speed` is in radians per second (12 slow, 30 snappy),
   * `damp` is 1 for a spring that never overshoots and less for a bouncy one.
   */
  step(dt, speed, damp) {
    const z = Math.min(damp, 0.9999), k = z * speed, w = speed * Math.sqrt(1 - z * z);
    const a = this.x - this.to, b = (this.v + k * a) / w;
    const e = Math.exp(-k * dt), c = Math.cos(w * dt), s = Math.sin(w * dt);
    this.x = this.to + e * (a * c + b * s);
    this.v = e * ((b * w - a * k) * c - (a * w + b * k) * s);
    return this.x;
  }
  jump(x) {
    this.x = this.to = x;
    this.v = 0;
  }
  still(near = 0.05) {
    return Math.abs(this.x - this.to) < near && Math.abs(this.v) < near * 20;
  }
};
var running = /* @__PURE__ */ new Set();
var asked = /* @__PURE__ */ new Set();
var frame = 0;
var last = 0;
function tick(now) {
  const dt = (last ? Math.max(1e-3, Math.min(0.05, (now - last) / 1e3)) : 1 / 60) * config.speed;
  last = now;
  frame = 0;
  running.forEach((task) => {
    asked.delete(task);
    if (!task.tick(dt) && !asked.has(task)) running.delete(task);
  });
  if (!running.size) last = 0;
  else if (!frame) frame = requestAnimationFrame(tick);
}
function animate(task) {
  running.add(task);
  asked.add(task);
  if (!frame) frame = requestAnimationFrame(tick);
}
var stop = (task) => {
  running.delete(task);
  asked.delete(task);
};
var calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// src/appear.js
var part = (v) => Math.max(0, Math.min(1, v));
var LARGER = 0.16;
var Appear = class {
  constructor(pane) {
    this.pane = pane;
    this.to = 1;
    this.far = 0;
    this.glass = new Spring(1);
    this.size = new Spring(1);
    this.ink = new Spring(1);
  }
  go(to, now) {
    const { el } = this.pane, all2 = [this.glass, this.size, this.ink];
    if (to === this.to && !now) return;
    this.to = to;
    el.inert = !to;
    delete el.dataset.lgAway;
    if (now || calm()) {
      all2.forEach((s) => s.jump(to));
      this.draw();
      if (now && !to) (window.requestIdleCallback || setTimeout)(() => this.pane.dead || this.grind());
      return this.end();
    }
    if (to && this.ink.x < 0.03) this.far = 1;
    else if (!to && this.ink.x > 0.97) this.far = 0.12;
    this.wait = to ? 0.1 : 0.05;
    this.look();
    this.draw();
    animate(this);
  }
  /** One thing alone in the middle, like the sign on a button, goes through a lens of the same shape as the glass. */
  grind() {
    var _a;
    const { el } = this.pane, kids = [...el.children].filter((e) => e.localName !== "lg-layer" && getComputedStyle(e).position !== "absolute"), one = kids.length === 1 && !kids[0].querySelector("input") && kids[0];
    const b = one && this.pane.box(), at = one && rectIn(el, one), key = one && [b.w, b.h, at.x, at.y, at.w, at.h].map(Math.round).join();
    if (!one || b.w < 4) {
      (_a = this.lens) == null ? void 0 : _a.destroy();
      this.lens = this.key = null;
      return;
    }
    if (this.key !== key) {
      const side = Math.min(b.w, b.h) / 2, map = boxBend(b.w, b.h, b.r, { bezel: side, depth: side * 0.9, gap: side * 0.1, ior: 1.5, profile: "drop", zoom: 1.75 }, Math.min(2, window.devicePixelRatio || 1));
      this.key = key;
      this.lens ||= new Lens();
      this.lens.set(map, b.w, b.h, { melt: 0, on: this.lens.boxed ? null : at });
    }
    return { el: one, ...at };
  }
  look() {
    var _a;
    const { el } = this.pane, one = this.grind(), c = getComputedStyle(el).color;
    this.text = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && rgba(c);
    if (((_a = this.lens) == null ? void 0 : _a.boxed) && !this.double) {
      this.double = inkOf([one]);
      this.double.classList.add("lg-bent");
      this.double.style.color = c;
      el.appendChild(this.double);
    }
    el.dataset.lgComing = this.text ? "text" : "";
  }
  tick(dt) {
    const { glass: glass2, size, ink: ink2, to } = this, gone = (this.wait -= dt) <= 0;
    if (to) {
      glass2.to = size.to = 1;
      if (gone) ink2.to = 1;
    } else {
      ink2.to = 0;
      if (gone) glass2.to = size.to = 0;
    }
    glass2.step(dt, to ? 19 : 12, 1);
    size.step(dt, to ? 13 : 8, to ? 0.74 : 1);
    ink2.step(dt, to ? 13 : 25, 1);
    const done2 = (to ? [glass2, size, ink2] : [glass2, ink2]).every((s) => s.to === to && s.still(4e-3));
    if (done2) [glass2, size, ink2].forEach((s) => s.jump(to));
    this.draw();
    if (done2) this.end();
    return !done2;
  }
  draw() {
    var _a, _b;
    const { pane, lens, double } = this, i = part(this.ink.x), away = (1 - i) * this.far, s = pane.el.style, soft2 = Math.min(((_a = pane.b) == null ? void 0 : _a.w) || 60, ((_b = pane.b) == null ? void 0 : _b.h) || 60) * 0.1;
    pane.seen = part(this.glass.x);
    pane.larger = 1 + LARGER * (1 - this.size.x);
    pane.apply(pane.o);
    pane.pose();
    const clear = part(i * 1.3 - 0.06), blur = visible(this.to ? soft2 * (1 - i) ** 1.6 : soft2 * 0.9 * (1 - i)).toFixed(2);
    if (lens) {
      lens.strength(away);
      lens.melt(blur);
    }
    if (double) {
      double.style.filter = lens.url;
      double.style.opacity = clear.toFixed(3);
    }
    s.setProperty("--lg-ink-o", double ? 0 : clear.toFixed(3));
    s.setProperty("--lg-ink-f", double ? "none" : lens ? lens.url : `blur(${blur}px)`);
    s.setProperty("--lg-ink-s", lens ? 1 : (1 + 0.1 * away).toFixed(4));
    if (this.text) {
      const [r, g, b, a] = this.text;
      s.setProperty("--lg-ink-c", `rgba(${r},${g},${b},${(a * clear).toFixed(3)})`);
    }
  }
  end() {
    var _a;
    const { el } = this.pane;
    (_a = this.double) == null ? void 0 : _a.remove();
    this.double = null;
    delete el.dataset.lgComing;
    for (const n of ["o", "f", "s", "c"]) el.style.removeProperty("--lg-ink-" + n);
    if (!this.to) el.dataset.lgAway = "";
    el.dispatchEvent(new CustomEvent(this.to ? "glass:shown" : "glass:hidden", { bubbles: true }));
  }
  destroy() {
    var _a, _b;
    stop(this);
    this.to = 1;
    (_a = this.double) == null ? void 0 : _a.remove();
    const { el } = this.pane;
    delete el.dataset.lgComing;
    delete el.dataset.lgAway;
    el.inert = false;
    (_b = this.lens) == null ? void 0 : _b.destroy();
  }
};

// src/pane.js
var defaults = {
  bezel: 21,
  // width of the curved edge, px
  depth: 24,
  // how thick the glass is, px
  gap: 10,
  // how far it floats above the page, px: more = stronger bend at the rim
  ior: 1.5,
  // refractive index: 1 air, 1.33 water, 1.5 glass, 2.4 diamond
  profile: "soft",
  // round | soft | drop | lip
  blur: 1,
  // frost, px. This little takes the crumbs out of a busy picture; 0 is perfectly clear
  saturate: 1.5,
  bright: 1,
  // above 1 the page looks brighter through the glass
  rainbow: 0,
  // how far the colours part along the rim, px
  zoom: 1,
  // above 1 the glass also magnifies
  scale: 1,
  // everything above that is in px, times this: for things that are drawn large
  light: 0,
  // where the lamp is, degrees clockwise from the top
  shine: 0.2,
  // the thin bright line on the edge
  glow: 0,
  // the soft light behind it
  rim: 1,
  // thickness of the line, px
  shade: 0.08,
  // the dark hairline around the glass
  back: 1,
  side: 0,
  // how much light comes out at the far side, how much goes all round
  radius: null,
  // px; by default the element's own border-radius
  tint: null,
  // any CSS colour; by default the element's own background, thinned
  tone: null,
  // light | dark; by default the glass is light where the text is dark
  source: null,
  // element or selector to bend in Safari and Firefox
  amount: 1
  // 0..1, fades the whole effect in and out
};
var THIN = 0.5;
var needsMap = ["bezel", "depth", "gap", "ior", "profile", "radius", "zoom", "source"];
var needsLight = ["light", "shine", "glow", "rim", "scale", "shade", "back", "side", "radius"];
var Pane = class {
  constructor(el, options = {}) {
    addStyle();
    this.el = el;
    this.own = clean(options);
    this.restore = keepStyle(el, this.touches());
    el.classList.add("lg-host");
    panes.set(el, this);
    this.build();
    this.size = new ResizeObserver(() => this.resized());
    this.size.observe(el);
    this.keep = new MutationObserver(() => {
      if (!this.dead && this.pane.parentNode !== el) el.appendChild(this.pane);
    });
    this.keep.observe(el, { childList: true });
    this.offTheme = onTheme(() => this.refresh());
    this.paint();
    this.o = this.resolve();
    this.refresh();
  }
  /** Inline styles this kind of glass will write to the element. */
  touches() {
    return ["scale", "translate"];
  }
  resolve() {
    const o = { ...defaults, ...this.look, ...cssOptions(this.el), ...this.own };
    for (const n of this.grows) o[n] *= o.scale;
    return o;
  }
  /** What `scale` makes larger. The light looks after itself. */
  get grows() {
    return ["bezel", "depth", "gap", "blur", "rainbow"];
  }
  build() {
    this.pane = make("lg-pane", this.el);
    this.pane.setAttribute("aria-hidden", "true");
    this.view = make("lg-view", this.pane);
    this.tint = make("lg-tint", this.pane);
    this.light = make("lg-light", this.pane);
    this.lens = config.engine === "none" ? null : new Lens();
  }
  // An opaque background would hide the page from the glass, so the element's own
  // background is taken off and laid over the glass as a thin tint of the same colour.
  paint() {
    const el = this.el, was = el.style.transition;
    el.style.transition = "none";
    delete el.dataset.lgBare;
    const cs = getComputedStyle(el), bg = rgba(cs.backgroundColor), tint = (c) => c.getPropertyValue("--glass-tint").trim();
    const own = this.own.tint || (bg[3] > 0 && el.parentElement && tint(cs) === tint(getComputedStyle(el.parentElement)) ? "" : tint(cs));
    this.tone = this.own.tone || cs.getPropertyValue("--glass-tone").trim() || (isDark(cs.color) ? "light" : "dark");
    this.tint.style.background = own || (bg[3] > 0 ? this.thin(bg) : "");
    if (bg[3] > 0) el.dataset.lgBare = "";
    this.look = this.looks(this.tone, rgba(getComputedStyle(this.tint).backgroundColor)[3]);
    void cs.backgroundColor;
    el.style.transition = was;
  }
  thin([r, g, b, a]) {
    return `rgba(${r},${g},${b},${Math.min(a, THIN)})`;
  }
  /** White glass collects light in its edge and glows there. Clear and dark glass only catches a thin line. */
  looks(tone, tint) {
    const milk = tone === "light" ? Math.min(1, tint / THIN) : 0;
    this.tint.style.setProperty("--lg-more", tone === "light" ? 0.12 + 0.28 * milk : 0.045);
    return { glow: 0.95 * milk, shine: 0.2 * (1 - milk), shade: tone === "light" ? 0.11 : 0.06 };
  }
  box() {
    const w = this.pane.offsetWidth, h = this.pane.offsetHeight;
    return { w, h, r: Math.min(Math.max(0, this.o.radius ?? radiusOf(this.el, w, h)), w / 2, h / 2) };
  }
  // While a box is being resized the old pictures are stretched; new ones are drawn
  // when it stops. Drawing on every step would be the only slow thing in here.
  resized() {
    var _a;
    const b = this.box();
    if (!this.b) return this.refresh();
    if (b.w === this.b.w && b.h === this.b.h) return;
    (_a = this.lens) == null ? void 0 : _a.stretch(b.w, b.h);
    clearTimeout(this.later);
    this.later = setTimeout(() => this.refresh(), 90);
  }
  /** Re-reads colours, size and options. Only what has changed is drawn again. */
  refresh(force) {
    if (this.dead) return this;
    this.paint();
    const was = this.o, o = this.o = this.resolve(), b = this.box();
    if (b.w < 4 || b.h < 4) return this;
    const opt = { ...o, bezel: Math.min(o.bezel, b.w / 2, b.h / 2) }, dpr2 = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const fresh = force || !this.b || this.b.w !== b.w || this.b.h !== b.h || this.b.r !== b.r || dpr2 !== this.dpr;
    const changed = (list) => fresh || list.some((k) => was[k] !== o[k]);
    if (changed(needsMap) || !was.rainbow !== !o.rainbow) this.bend(b, opt, dpr2);
    if (changed(needsLight)) this.shine(b, opt, dpr2);
    this.b = b;
    this.dpr = dpr2;
    this.apply(o);
    return this;
  }
  bend(b, o, dpr2) {
    if (!this.lens) return;
    const k = Math.min(2, dpr2), copy = config.engine === "copy", s = copy && o.zoom !== 1 && sourceOf(this.el, o.source);
    this.pad = copy ? Math.ceil(o.blur * 3) : 0;
    this.near = s && /^(IMG|VIDEO|CANVAS)$/.test(s.tagName) && /cover|contain|fill/.test(getComputedStyle(s).objectFit) ? o.zoom : 1;
    this.lens.set(boxBend(b.w, b.h, b.r, this.near === 1 ? o : { ...o, zoom: 1 }, k, 0, !copy), b.w, b.h, { turn: o.rainbow ? boxTurn(b.w, b.h, b.r, o.bezel * 0.5, k, 0, !copy) : null, pad: this.pad, blur: copy ? o.blur : null, melt: this.near === 1 ? 0.4 + 0.6 * Math.min(1, Math.abs(o.zoom - 1)) : 0.4 });
  }
  shine(b, o, dpr2) {
    setLight(this.light, boxLight(b.w, b.h, b.r, o, dpr2));
  }
  apply(o) {
    var _a, _b;
    const k = Math.max(0, Math.min(1, o.amount)) * (this.seen ?? 1), z = this.zoom = 1 / (1 - (1 - 1 / (this.near || 1)) * k);
    (_a = this.lens) == null ? void 0 : _a.strength(k * z);
    (_b = this.lens) == null ? void 0 : _b.part(o.rainbow * k);
    for (const e of [this.light, this.tint, this.cast]) if (e) e.style.opacity = k < 1 ? k : "";
    const f = { ...o, blur: k < 1 ? visible(o.blur * k) : o.blur, saturate: 1 + (o.saturate - 1) * k, bright: 1 + (o.bright - 1) * k };
    const source = config.engine === "copy" && sourceOf(this.el, o.source);
    if (source) return this.reflect(source, f);
    setBackdrop(this.view, k === 0 ? "none" : filterCss(this.frost(f), config.engine === "live" && this.lens ? this.lens.url : ""));
  }
  // With nothing to bend, clear glass would be an empty frame. Frost takes its place.
  frost(f) {
    return config.engine === "live" ? f : { ...f, blur: Math.max(f.blur, 8 * f.amount) };
  }
  reflect(source, f) {
    var _a, _b;
    if (!this.bent) this.bent = make("lg-bent", this.view);
    this.bent.style.inset = -this.pad + "px";
    if (((_a = this.mirror) == null ? void 0 : _a.source) !== source) {
      (_b = this.mirror) == null ? void 0 : _b.destroy();
      this.mirror = new Mirror(source, this.bent);
    }
    this.mirror.zoom = this.zoom;
    this.mirror.sync();
    this.lens.frost(f.blur);
    this.bent.style.filter = filterCss({ ...f, blur: 0 }, this.lens.url);
  }
  set(options) {
    Object.assign(this.own, clean(options));
    return this.refresh();
  }
  /** Lets the glass form out of the light, or melt away. Nothing moves in the layout. `now` skips the show. */
  show(now) {
    (this.come ||= new Appear(this)).go(1, now);
    return this;
  }
  hide(now) {
    (this.come ||= new Appear(this)).go(0, now);
    return this;
  }
  get shown() {
    var _a;
    return ((_a = this.come) == null ? void 0 : _a.to) !== 0;
  }
  /** Moves and stretches the element the way its springs want it, on top of what the page does with it. */
  pose() {
    var _a, _b;
    const [x, y, sx, sy] = this.push || [0, 0, 1, 1], k = this.larger ?? 1;
    if (!this.push && k === 1) {
      (_a = this.hand) == null ? void 0 : _a.end();
      this.hand = null;
    } else (this.hand ||= nudge(this.el)).put(x, y, sx * k, sy * k);
    if (config.engine === "copy") (_b = this.mirror) == null ? void 0 : _b.sync();
  }
  destroy() {
    var _a, _b, _c, _d;
    this.dead = true;
    (_a = this.come) == null ? void 0 : _a.destroy();
    (_b = this.hand) == null ? void 0 : _b.end();
    this.size.disconnect();
    this.keep.disconnect();
    this.offTheme();
    clearTimeout(this.later);
    (_c = this.mirror) == null ? void 0 : _c.destroy();
    (_d = this.lens) == null ? void 0 : _d.destroy();
    this.pane.remove();
    this.el.classList.remove("lg-host");
    delete this.el.dataset.lgBare;
    panes.delete(this.el);
    this.restore();
  }
};

// src/glint.js
function rimAt(x, y, w, h, r) {
  const a = w - 2 * r, b = h - 2 * r, q = Math.PI / 2 * r, all2 = 2 * (a + b + 2 * q);
  const left = x < r, right = x > w - r, top = y < r, low = y > h - r, dx = left ? r - x : x - w + r, dy = top ? r - y : y - h + r;
  if (right && top) return (a + r * Math.atan2(dx, dy)) / all2;
  if (right && low) return (a + q + b + r * Math.atan2(dy, dx)) / all2;
  if (left && low) return (2 * a + 2 * q + b + r * Math.atan2(dx, dy)) / all2;
  if (left && top) return (2 * a + 3 * q + 2 * b + r * Math.atan2(dy, dx)) / all2;
  const near = Math.min(x, y, w - x, h - y);
  return (near === y ? x - r : near === w - x ? a + q + y - r : near === h - y ? a + 2 * q + b + w - r - x : 2 * a + 3 * q + b + h - r - y) / all2;
}
var rimOf = (w, h, r) => 2 * (w + h) - (8 - 2 * Math.PI) * r;
var bow = [[255, 72, 132], [255, 138, 76], [255, 208, 70], [96, 222, 148], [58, 186, 255], [112, 118, 255], [196, 104, 255]];
var LONG = 0.62;
var N = 256;
var ink = new Uint8ClampedArray(N * 3);
var glow = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const u = i / (N - 1), p = u * (bow.length - 1), j = Math.min(bow.length - 2, Math.floor(p));
  for (let c = 0; c < 3; c++) ink[i * 3 + c] = bow[j][c] + (bow[j + 1][c] - bow[j][c]) * (p - j);
  glow[i] = Math.sin(Math.PI * u) ** 1.3;
}
var Glint = class {
  constructor(parent) {
    this.el = make("lg-glint", parent, "canvas");
    this.el.style.display = "none";
  }
  /** Gets ready for a drop of this size: which pixels lie on the rim, how far along it, and how much light each one gets. */
  fit(w, h, r, scale, dpr2) {
    const W = Math.round(w * dpr2), H = Math.round(h * dpr2), key = [W, H, r, scale].join();
    if (key === this.key) return;
    this.key = key;
    this.rim = rimOf(w, h, r);
    this.seen = 0;
    const c = this.el;
    c.width = W;
    c.height = H;
    this.pen = c.getContext("2d", { willReadFrequently: true });
    this.img = this.pen.createImageData(W, H);
    const n = { x: 0, y: 0 }, list = [], deep = 8 * scale;
    for (let i = 0; i < W * H; i++) {
      const x = (i % W + 0.5) / dpr2, y = ((i / W | 0) + 0.5) / dpr2, d = boxField(x, y, w, h, r, n);
      if (d < -0.5 || d > deep) continue;
      const e = d / scale, light = (0.92 * Math.exp(-(((e - 1) / 0.95) ** 2)) + 0.3 * Math.exp(-Math.max(0, e - 0.6) / 2.2)) * Math.min(1, d + 0.5);
      if (light > 0.01) list.push(i * 4, rimAt(x, y, w, h, r) * 2 % 1, light * 255);
    }
    this.list = new Float32Array(list);
  }
  /** `at`: how far round the rim they have come, 1 is once round. `light`: 0..1. */
  draw(at, light) {
    const on = light > 0.01;
    if (!on && !this.seen) return;
    if (on !== !!this.seen) this.el.style.display = on ? "" : "none";
    this.seen = on;
    if (!on) return;
    const { list, img } = this, p = img.data, from = (at * 2 % 1 + 1) % 1;
    for (let k = 0; k < list.length; k += 3) {
      const i = list[k], u = (list[k + 1] - from + 1) % 1 / LONG;
      if (u >= 1) {
        p[i + 3] = 0;
        continue;
      }
      const j = u * N | 0;
      p[i] = ink[j * 3];
      p[i + 1] = ink[j * 3 + 1];
      p[i + 2] = ink[j * 3 + 2];
      p[i + 3] = glow[j] * list[k + 2] * light;
    }
    this.pen.putImageData(img, 0, 0);
  }
};

// src/water.js
var water = {
  lag: 0.039,
  // s, how long ago "a moment ago" is
  pull: 107,
  // px/s of difference that already pull it quite hard
  long: 0.21,
  flat: 0.35,
  // speeding up: at most this much longer, and this much flatter
  short: 0.26,
  tall: 0.24,
  // braking: at most this much shorter, and this much taller
  skin: 14.9,
  calm: 0.89,
  // the spring of its skin: how quickly it gives, how little it wobbles after
  tail: 1.2,
  // its front stays with the hand and its tail trails: 1 for exactly that
  land: 0.875,
  // on its own it overshoots a little: 1 for not at all
  keep: 0.5,
  // how much of the hand's speed it has when it is thrown
  size: 130
  // px; a larger drop gives no more than one of this size
};
var ease = (dt, time) => 1 - Math.exp(-dt / time);
var Water = class {
  constructor() {
    this.x = new Spring();
    this.y = new Spring();
    this.ex = new Spring();
    this.ey = new Spring();
    this.calm();
  }
  /** Round, still, and with no memory of having moved. */
  calm() {
    this.ex.jump(0);
    this.ey.jump(0);
    this.was = { x: this.x.x, y: this.y.x };
    this.hand = null;
    this.v = this.v1 = this.v2 = this.wx = this.wy = 0;
  }
  jump(x, y) {
    this.x.jump(x);
    this.y.jump(y);
    this.calm();
  }
  /** Sends it to (x, y). In a hand it goes along at once, on its own it flies there. */
  aim(x, y, inHand) {
    if (inHand) {
      this.hand ||= { x: 0, y: 0 };
      this.x.x += x - this.x.to;
      this.y.x += y - this.y.to;
    } else if (this.hand) {
      this.x.v += this.hand.x * water.keep;
      this.y.v += this.hand.y * water.keep;
      this.hand = null;
    }
    this.x.to = x;
    this.y.to = y;
  }
  /** `speed` is how quickly it flies, `stretch` how much it gives: 0 for a stone, 1 for water. `scale`: how much larger than usual everything is. */
  step(dt, speed, stretch = 1, scale = 1) {
    const { x, y, ex, ey, was, hand } = this, c = water;
    x.step(dt, speed, c.land);
    y.step(dt, speed, c.land);
    const vx = (x.x - was.x) / dt, vy = (y.x - was.y) / dt, v = this.v = Math.hypot(vx, vy);
    was.x = x.x;
    was.y = y.x;
    if (hand) {
      const f = ease(dt, 0.03);
      hand.x += (vx - hand.x) * f;
      hand.y += (vy - hand.y) * f;
    }
    if (v > 30 * scale) {
      const f = ease(dt, 0.024);
      this.wx += (vx / v - this.wx) * f;
      this.wy += (vy / v - this.wy) * f;
    }
    this.v1 += (v - this.v1) * ease(dt, c.lag);
    this.v2 += (this.v1 - this.v2) * ease(dt, c.lag);
    const k = Math.tanh((this.v1 - this.v2) / (c.pull * scale)) * stretch, along = k * (k > 0 ? c.long : c.short), across = -k * (k > 0 ? c.flat : c.tall);
    const n = this.wx ** 2 + this.wy ** 2, p = n ? this.wx ** 2 / n : 1;
    ex.to = along * p + across * (1 - p);
    ey.to = along * (1 - p) + across * p;
    ex.step(dt, c.skin, c.calm);
    ey.step(dt, c.skin, c.calm);
  }
  /** What it fills now if it is w x h at rest. x and y are its middle. */
  box(w, h, scale = 1) {
    const size = water.size * scale, W = w + this.ex.x * Math.min(w, size), H = h + this.ey.x * Math.min(h, size), d = water.tail / 2;
    return { x: this.x.x - this.wx * (W - w) * d, y: this.y.x - this.wy * (H - h) * d, w: W, h: H };
  }
  still() {
    return this.x.still() && this.y.still() && this.ex.still(2e-3) && this.ey.still(2e-3) && this.v2 < 12;
  }
};

// src/drop.js
var dropDefaults = {
  // The rim is turned up, so near the edge the drop looks outwards: a strip of what lies
  // around it is stretched along the rim, and the middle stays clear.
  bezel: 22,
  depth: 23,
  gap: 8,
  ior: 1.5,
  profile: "lip",
  zoom: 1.13,
  // how much larger the label under it gets
  blur: 0,
  saturate: 1,
  rainbow: 1.1,
  // px the colours part along the rim while it is still
  rush: 2.4,
  // times more than that at full speed
  glint: 0,
  // how bright the pieces of a rainbow are that run along the rim while it travels
  light: 0,
  shine: 0.26,
  glow: 0,
  rim: 1,
  shade: 0.27,
  back: 1,
  side: 0,
  grow: 0.16,
  // how much it gains on every side when it lifts, as a part of its height
  wide: 1.33,
  // and this many times more at its ends
  speed: 16.6,
  // how quickly it flies to another place
  stretch: 1,
  // how much it gives on the way: 0 for a stone, 1 for water
  fine: 0,
  melt: 0,
  // px of map per px of glass, and the last blur in px of the screen: a rim that bends hard needs more of both
  scale: 1
  // makes everything above that is in px larger
};
var STEP = 10;
var ROOM = 80;
var BLEED = 4;
var SPARE = 1.24;
var dpr = () => Math.min(3, Math.max(1, window.devicePixelRatio || 1));
var Drop = class {
  /** onframe(rect, lift) is called whenever the drop is drawn. rect: { x, y, w, h, rx, ry }, in host px. */
  constructor(host, options, onframe) {
    this.host = host;
    this.o = { ...dropDefaults, ...options };
    this.onframe = onframe;
    this.rest = make("lg-rest", host);
    this.el = make("lg-drop", host);
    this.view = make("lg-view", this.el);
    this.light = make("lg-light", this.el);
    this.bent = make("lg-bent", this.view);
    [this.rest, this.el].forEach((e) => e.setAttribute("aria-hidden", "true"));
    if (config.engine === "copy") {
      this.room = make("lg-room", this.bent);
      this.space = make("lg-space", this.room);
      this.ghost = make("lg-ghost");
      this.fit();
    }
    this.shapes = /* @__PURE__ */ new Map();
    this.rush = this.gleam = 0;
    this.m = new Water();
    this.w = new Spring();
    this.h = new Spring();
    this.up = new Spring();
    this.draw();
  }
  // Safari repaints a moving box by its own size, not by what sticks out of it, so the
  // copy gets a box with room to spare: the host plus ROOM px on every side. It is also
  // moved with left/top: inside a filtered element Safari loses track of long translates.
  fit() {
    if (!this.space) return;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    Object.assign(this.space.style, { width: w + "px", height: h + "px" });
    Object.assign(this.room.style, { width: w + ROOM * 2 + "px", height: h + ROOM * 2 + "px" });
  }
  /** Where it should lie, in px from the host's top left corner. `inHand`: something carries it, so it goes along at once. */
  aim({ x, y, w, h }, radius, inHand) {
    this.m.aim(x + w / 2, y + h / 2, inHand);
    this.w.to = w;
    this.h.to = h;
    if (radius !== void 0) this.radius = radius;
    if (!this.placed || calm()) return this.jump();
    animate(this);
  }
  jump() {
    this.placed = true;
    this.m.jump(this.m.x.to, this.m.y.to);
    this.w.jump(this.w.to);
    this.h.jump(this.h.to);
    if (calm()) this.up.jump(0);
    this.busy = false;
    this.draw();
  }
  lift(on) {
    this.up.to = on && !calm() ? 1 : 0;
    animate(this);
  }
  get lifted() {
    return this.up.to === 1;
  }
  /** The left edge of the place it is meant for. */
  get goal() {
    return this.m.x.to - this.w.to / 2;
  }
  /** How far it still has to go, px. */
  get left() {
    const { x, y } = this.m;
    return Math.hypot(x.x - x.to, y.x - y.to);
  }
  tick(dt) {
    var _a;
    const { m, w, h, up, o } = this;
    m.step(dt, o.speed, o.stretch, o.scale);
    w.step(dt, o.speed, 1);
    h.step(dt, o.speed, 1);
    up.step(dt, 24, 1);
    const v = Math.min(1, m.v / (700 * o.scale));
    this.rush += (v - this.rush) * (1 - Math.exp(-dt * (v > this.rush ? 22 : 7)));
    const go = o.glint ? 1 - Math.exp(-(m.v + Math.abs(up.v) * 24 * o.scale) / (170 * o.scale)) : 0;
    this.gleam += (go - this.gleam) * (1 - Math.exp(-dt * (go > this.gleam ? 20 : 5)));
    const rest = m.still() && w.still() && h.still() && up.still(2e-3) && (this.rush < 0.02 && this.gleam < 0.01 || !up.to);
    if (rest) {
      m.jump(m.x.to, m.y.to);
      for (const s of [w, h, up]) s.jump(s.to);
      this.rush = this.gleam = 0;
    }
    this.busy = !rest;
    this.draw();
    if (rest && !up.still(2e-3)) this.busy = true;
    else if (rest) (_a = this.onrest) == null ? void 0 : _a.call(this);
    return this.busy;
  }
  /** What it gains on each side when it is up, px. */
  get gain() {
    const y = this.h.to * this.o.grow;
    return { x: y * this.o.wide, y };
  }
  /**
   * Makes the lens for a drop that is w x h when it is up, or takes it from the shelf.
   * Stretching is done by scaling, as water does it: the rim gets thinner where the drop is
   * flat. Items of different widths get a lens for every STEP px between them.
   */
  shape(w, h, radius) {
    var _a, _b;
    const copy = config.engine === "copy", z = copy ? SPARE : 1;
    const W = Math.ceil(w * z / 2) * 2, H = Math.ceil(h * z / 2) * 2, R = Math.min(radius * z, W / 2, H / 2), key = W + "x" + H + "x" + R.toFixed(1);
    let s = this.shapes.get(key);
    if (!s) {
      const a = this.o, q = a.scale * z, o = { ...a, bezel: Math.min(a.bezel * q, W / 2, H / 2), depth: a.depth * q, gap: a.gap * q }, lens = config.engine === "none" ? null : new Lens(), k = a.fine || Math.min(2, dpr());
      const turn = o.rainbow && !(copy && !this.mirror) ? boxTurn(W, H, R, o.bezel * 0.5, k, BLEED, !copy) : null;
      const map = boxBend(W, H, R, { ...o, zoom: 1 }, k, BLEED, !copy);
      const pad = Math.ceil(map.out) + BLEED;
      lens == null ? void 0 : lens.set(map, W, H, { turn, pad, blur: copy && a.blur ? a.blur * q : null, melt: Math.max(0.4, a.melt / dpr()) });
      s = { W, H, R, lens, pad, shaped: map.shaped, light: boxLight(W / z, H / z, R / z, a, dpr(), true), z, key };
      this.shapes.set(key, s);
      if (this.shapes.size > 40) {
        const [old] = this.shapes.keys();
        if (old !== ((_a = this.now) == null ? void 0 : _a.key)) {
          (_b = this.shapes.get(old).lens) == null ? void 0 : _b.destroy();
          this.shapes.delete(old);
        }
      }
    }
    return s;
  }
  /** The lens for an item. `now` is the width the drop has while it comes from a wider or a narrower one. */
  lensFor(w, h, r, now = w) {
    const y = h * this.o.grow;
    return this.shape((Math.abs(now - w) < 1 ? w : Math.ceil(now / STEP) * STEP) + y * this.o.wide * 2, h + y * 2, r + y);
  }
  /** Makes the lenses a flight will need before it starts. */
  warm(sizes) {
    const list = sizes.map((s) => [s.w, s.h, s.r]), all2 = sizes.map((s) => s.w), most = Math.max(...all2);
    for (let k = Math.ceil(Math.min(...all2) / STEP) * STEP; most - k > 1; k += STEP) list.push([sizes[0].w, sizes[0].h, sizes[0].r, k]);
    clearTimeout(this.later);
    const next = () => {
      const t = performance.now();
      while (list.length && performance.now() - t < 6) this.lensFor(...list.shift());
      if (list.length) this.later = setTimeout(next, 30);
    };
    this.later = setTimeout(next, 120);
  }
  use(s) {
    if (this.now === s) return;
    this.now = s;
    Object.assign(this.el.style, { width: s.W + "px", height: s.H + "px", borderRadius: s.R + "px" });
    this.bent.style.inset = -s.pad + "px";
    this.view.classList.toggle("lg-shaped", !!(s.lens && s.shaped));
    setLight(this.light, s.light);
    if (s.z !== 1) {
      const { out } = s.light;
      Object.assign(this.light.style, { right: "auto", bottom: "auto", left: -out * s.z + "px", top: -out * s.z + "px", width: s.W / s.z + out * 2 + "px", height: s.H / s.z + out * 2 + "px", transformOrigin: "0 0", transform: `scale(${s.z})` });
    }
    if (this.o.glint) (this.glint ||= new Glint(this.el)).fit(s.W / s.z, s.H / s.z, s.R / s.z, this.o.scale, dpr());
    this.k = -1;
    this.hue = -1;
    const f = filterCss({ ...this.o, blur: this.o.blur * this.o.scale }, s.lens ? s.lens.url : "");
    if (this.room) this.bent.style.filter = filterCss({ ...this.o, blur: 0 }, s.lens.url);
    else setBackdrop(this.bent, f);
  }
  draw() {
    var _a, _b, _c, _d, _e;
    if (!this.placed) return;
    const { m, w, h, o } = this, up = Math.max(0, this.up.x), k = Math.min(1, up), g = this.gain;
    const { x: cx, y: cy, w: ww, h: hh } = m.box(w.x + g.x * 2 * up, h.x + g.y * 2 * up, o.scale);
    this.use(this.lensFor(w.to, h.to, this.radius ?? 1e3, w.x));
    const s = this.now, sx = ww / s.W, sy = hh / s.H;
    const put = (e, W, H) => {
      e.style.transform = `translate(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px) scale(${(ww / W).toFixed(4)},${(hh / H).toFixed(4)})`;
    };
    put(this.el, s.W, s.H);
    put(this.rest, w.to, h.to);
    if (this.lying !== s.key + this.radius) {
      this.lying = s.key + this.radius;
      Object.assign(this.rest.style, { width: w.to + "px", height: h.to + "px", borderRadius: (this.radius ?? 1e3) + "px" });
    }
    const seen = k > 4e-3 || !!(this.holds && this.busy);
    const woke = seen && !this.seen;
    if (seen !== this.seen) {
      this.seen = seen;
      this.el.style.display = seen ? "block" : "none";
    }
    this.rest.style.opacity = (1 - k).toFixed(3);
    if (seen) {
      this.light.style.opacity = k.toFixed(3);
      this.el.style.setProperty("--lg-up", k.toFixed(3));
      if (Math.abs(k - this.k) > 4e-3 || k === 1 && this.k !== 1) {
        this.k = k;
        (_a = s.lens) == null ? void 0 : _a.strength(k);
      }
      const hue = o.rainbow * o.scale * k * (1 + (o.rush - 1) * this.rush);
      if (Math.abs(hue - this.hue) > 0.04) {
        this.hue = hue;
        (_b = s.lens) == null ? void 0 : _b.part(hue * s.z);
      }
      (_c = this.glint) == null ? void 0 : _c.draw((m.x.x + m.y.x) * 0.4 / this.glint.rim + up * 0.12, o.glint * k * this.gleam);
      if (this.room) {
        const r = this.room.style;
        r.left = (s.pad + s.W / 2 - (cx + ROOM) / sx).toFixed(3) + "px";
        r.top = (s.pad + s.H / 2 - (cy + ROOM) / sy).toFixed(3) + "px";
        r.transform = `scale(${(1 / sx).toFixed(5)},${(1 / sy).toFixed(5)})`;
        if (woke) (_d = this.mirror) == null ? void 0 : _d.sync();
        if (this.mirror) Object.assign(this.ghost.style, { left: cx - ww / 2 + "px", top: cy - hh / 2 + "px", width: ww + "px", height: hh + "px", borderRadius: `${s.R * sx}px/${s.R * sy}px`, opacity: 1 - k });
      }
    }
    (_e = this.onframe) == null ? void 0 : _e.call(this, { x: cx - ww / 2, y: cy - hh / 2, w: ww, h: hh, rx: s.R * sx, ry: s.R * sy }, k, s.pad);
  }
  /** Safari and Firefox: a copy of the page under the drop, so it has something to bend. */
  reflect(source, look) {
    var _a, _b, _c;
    this.fit();
    if (!this.space || (((_a = this.mirror) == null ? void 0 : _a.source) || null) === source && (!source || this.mirror.look === (look || ""))) return;
    (_b = this.mirror) == null ? void 0 : _b.destroy();
    this.mirror = source ? new Mirror(source, this.space, look) : null;
    this.ghost.style.display = source ? "" : "none";
    this.forget();
    this.draw();
    (_c = this.mirror) == null ? void 0 : _c.sync();
  }
  forget() {
    this.shapes.forEach((s) => {
      var _a;
      return (_a = s.lens) == null ? void 0 : _a.destroy();
    });
    this.shapes.clear();
    this.now = null;
  }
  set(o) {
    Object.assign(this.o, o);
    this.forget();
    this.draw();
  }
  destroy() {
    var _a;
    stop(this);
    clearTimeout(this.later);
    this.forget();
    (_a = this.mirror) == null ? void 0 : _a.destroy();
    this.el.remove();
    this.rest.remove();
  }
};
function boxPath({ x, y, w, h, rx, ry }) {
  const n = (v) => v.toFixed(2), a = `a${n(rx)} ${n(ry)} 0 0 1 `;
  return `M${n(x + rx)} ${n(y)}h${n(w - 2 * rx)}${a}${n(rx)} ${n(ry)}v${n(h - 2 * ry)}${a}${n(-rx)} ${n(ry)}h${n(2 * rx - w)}${a}${n(-rx)} ${n(-ry)}v${n(2 * ry - h)}${a}${n(rx)} ${n(-ry)}z`;
}
function cut(el, rect, x = 0, y = 0, w = 0, h = 0) {
  el.style.clipPath = rect ? `path(evenodd,"M-99-99h${(w + 198).toFixed(0)}v${(h + 198).toFixed(0)}h${(-w - 198).toFixed(0)}z${boxPath({ ...rect, x: rect.x - x, y: rect.y - y })}")` : "";
}

// src/tabs.js
var ITEMS = "[data-glass-item],[role=tab],[role=radio],a,button,label";
var MARKS = ["[aria-selected=true]", "[aria-checked=true]", "[aria-current]:not([aria-current=false])", "[aria-pressed=true]", ":has(input:checked)", "[data-state=active]", "[data-active=true]", ".active", ".is-active", ".selected", ".current"];
var matches = (el, sel) => {
  try {
    return el.matches(sel);
  } catch {
    return false;
  }
};
var mid = (i) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2 });
var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
var mix = (a, b, f) => a + (b - a) * f;
var Give = class {
  constructor(tabs) {
    this.tabs = tabs;
    this.up = new Spring();
  }
  to(on, hard) {
    if (calm() || this.up.to === +on) return;
    this.up.to = +on;
    if (hard) this.up.v -= 16;
    animate(this);
  }
  tick(dt) {
    const { up } = this, { el, bar, wash } = this.tabs;
    if (up.to) up.step(dt, 45, 1);
    else up.step(dt, 14.4, 0.355);
    const done2 = up.still(2e-3);
    if (done2) up.jump(up.to);
    for (const e of [bar.tint, wash]) e == null ? void 0 : e.style.setProperty("--lg-held", Math.max(0, up.x).toFixed(3));
    if (config.engine === "live") {
      const k = 1 + Math.min(10 * this.tabs.drop.o.scale, el.offsetWidth * 0.026) * up.x / el.offsetWidth;
      (this.hand ||= nudge(el)).put(0, 0, k, k);
      if (done2 && !up.to) {
        this.hand.end();
        this.hand = null;
      }
    }
    return !done2;
  }
  destroy() {
    var _a;
    stop(this);
    (_a = this.hand) == null ? void 0 : _a.end();
  }
};
var Tabs = class {
  constructor(el, options = {}) {
    var _a;
    const { drop, bar, ...rest } = options;
    this.el = el;
    this.on = -1;
    this.items = [];
    this.own = clean(drop);
    this.restore = keepStyle(el, ["touch-action", "translate", "scale", "--lg-idle", "--lg-accent", "--lg-pill"]);
    this.bar = bar === false ? null : new Pane(el, rest);
    if (!this.bar) el.classList.add("lg-host");
    el.classList.add("lg-tabs");
    this.give = this.bar ? new Give(this) : null;
    this.drop = new Drop(el, this.dropLook(rest), (rect, k) => this.frame(rect, k));
    this.drop.rest.classList.add("lg-pill");
    (_a = this.drop.ghost) == null ? void 0 : _a.classList.add("lg-pill");
    this.drop.holds = !!this.drop.space;
    this.drop.onrest = () => {
      var _a2;
      if (!((_a2 = this.p) == null ? void 0 : _a2.on) && !this.drop.lifted) this.settle();
    };
    this.wire();
    this.read();
    this.go(this.marked(), true);
  }
  /* ---- what is on the page ---- */
  read() {
    const { el } = this;
    this.items = [...el.querySelectorAll(ITEMS)].filter((i) => {
      const up = i.parentElement.closest(ITEMS);
      return !isOurs(i) && i.offsetWidth && !(up && up !== el && el.contains(up));
    }).map((i) => {
      i.dataset.lgItem = "";
      const r = rectIn(el, i);
      return { el: i, ...r, r: radiusOf(i, r.w, r.h) };
    });
    const c = this.items.map(mid), same = (k) => c.every((p) => Math.abs(p[k] - c[0][k]) < 4);
    this.axis = same("y") ? "x" : same("x") ? "y" : "";
    el.style.touchAction = this.axis === "y" ? "pan-x" : "pan-y";
    this.sorted = this.axis ? [...this.items].sort((a, b) => a[this.axis] - b[this.axis]) : this.items;
    this.colours();
    this.stale = true;
    clearTimeout(this.early);
    this.early = setTimeout(() => {
      if (!this.dead && this.stale !== "all" && this.el.dataset.lgLive !== "") this.print();
    }, 160);
    this.drop.warm(this.items.map((t) => ({ w: t.w, h: t.h, r: this.roundness(t) })));
  }
  /** The item's own radius, or the one that runs parallel to the bar's corner. */
  roundness(t) {
    var _a;
    const bar = ((_a = this.bar) == null ? void 0 : _a.box().r) ?? radiusOf(this.el, 1e4, 1e4);
    return Math.min(t.r || (bar ? Math.max(6, bar - Math.min(t.x, t.y)) : 1e3), t.w / 2, t.h / 2);
  }
  /** Both colours are read while nothing moves: later they may be half way through a transition. */
  colours() {
    var _a, _b;
    if (this.el.dataset.lgLive !== void 0 || !this.items.length) return;
    const on = (_a = this.items[this.on]) == null ? void 0 : _a.el, colour = (e) => e && getComputedStyle(e).color, cs = getComputedStyle(this.el);
    const idle = colour(((_b = this.items.find((i) => i.el !== on && !i.el.matches(":hover"))) == null ? void 0 : _b.el) || on);
    const own = cs.getPropertyValue("--glass-accent").trim(), s = this.el.style;
    s.setProperty("--lg-idle", idle);
    s.setProperty("--lg-accent", own || colour(on) || idle);
    this.el.toggleAttribute("data-lg-accent", !!own);
    s.setProperty("--lg-pill", isDark(idle) ? "rgba(0,0,0,.1)" : "rgba(0,0,0,.28)");
  }
  marked() {
    for (const m of MARKS) {
      const i = this.items.findIndex((t) => matches(t.el, m));
      if (i >= 0) return i;
    }
    return -1;
  }
  /** Nobody else keeps track of the selection, so it is done here. */
  mark(i) {
    const now = this.items[i].el, all2 = this.items.map((t) => t.el), was = all2.find((e) => e !== now && MARKS.some((m) => matches(e, m)));
    const sel = was && MARKS.find((m) => matches(was, m));
    if (sel == null ? void 0 : sel.startsWith(".")) {
      const c = sel.slice(1);
      all2.forEach((e) => e.classList.toggle(c, e === now));
      return;
    }
    const [, name, value] = (sel == null ? void 0 : sel.match(/^\[([\w-]+)(?:=(\w+))?/)) || [, now.getAttribute("role") === "tab" ? "aria-selected" : "aria-current", "true"];
    if (name) all2.forEach((e) => {
      if (e === now) e.setAttribute(name, value || "true");
      else if (name === "aria-current") e.removeAttribute(name);
      else e.setAttribute(name, name === "data-state" ? "inactive" : "false");
    });
  }
  /* ---- moving ---- */
  go(i, instant) {
    if (i < 0 || !this.items[i]) {
      this.drop.rest.style.display = "none";
      return;
    }
    const it = this.items[i], far = i !== this.on;
    this.drop.rest.style.display = "";
    this.on = i;
    this.items.forEach((t, n) => t.el.toggleAttribute("data-lg-on", n === i));
    const r = this.roundness(it);
    if (instant || calm()) {
      this.drop.aim(it, r);
      this.drop.jump();
      this.settle();
      return;
    }
    this.live();
    this.drop.aim(it, r);
    if (this.thrown) {
      this.landing = 0;
      this.drop.lift(false);
    } else {
      if (far) this.drop.lift(true);
      this.landing = Math.max(1.5, this.drop.left * 0.13);
    }
  }
  /** The labels once more, in the selected colour. Done ahead of time: an icon in them may have to be loaded first. */
  print() {
    var _a;
    if (this.ink && !this.stale) return;
    const d = this.el.dataset, coming = d.lgComing;
    (_a = this.ink) == null ? void 0 : _a.remove();
    this.stale = false;
    delete d.lgComing;
    this.ink = inkOf(this.items);
    if (coming !== void 0) d.lgComing = coming;
    this.ink.style.display = "none";
    if (this.drop.space) this.drop.space.appendChild(this.ink);
    else this.el.insertBefore(this.ink, this.drop.el);
  }
  /** From here until settle() the print is seen under the drop, and follows it. */
  live() {
    var _a;
    if (this.el.dataset.lgLive === "") return;
    this.print();
    const home = this.drop.space || this.el;
    if (this.drop.space) {
      const src = sourceOf(this.el, (_a = this.bar) == null ? void 0 : _a.o.source);
      this.drop.reflect(src, this.bar ? `saturate(${this.bar.o.saturate})` : "");
      if (src && this.bar) {
        this.wash ||= make("lg-wash", this.drop.space);
        Object.assign(this.wash.style, { width: this.el.clientWidth + "px", height: this.el.clientHeight + "px", borderRadius: this.bar.box().r + "px", background: getComputedStyle(this.bar.tint).backgroundColor });
        this.wash.style.setProperty("--lg-more", this.bar.tint.style.getPropertyValue("--lg-more"));
        home.insertBefore(this.wash, this.ink);
      }
    }
    if (this.drop.ghost) home.insertBefore(this.drop.ghost, this.ink);
    this.ink.style.display = "";
    this.el.dataset.lgLive = "";
  }
  settle() {
    if (this.el.dataset.lgLive !== "") return;
    this.items.forEach((t) => {
      cut(t.el, null);
      t.was = false;
    });
    this.ink.style.display = "none";
    this.el.dataset.lgLive = "done";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.el.dataset.lgLive !== "done") return;
      delete this.el.dataset.lgLive;
      clearTimeout(this.later);
      this.later = setTimeout(() => this.colours(), 400);
    }));
  }
  frame(rect, k) {
    var _a;
    if (this.el.dataset.lgLive !== "") return;
    this.ink.style.setProperty("--lg-big", (1 + (this.drop.o.zoom - 1) * k).toFixed(3));
    if (!this.drop.space) this.ink.style.clipPath = `path("${boxPath(rect)}")`;
    for (const t of this.items) {
      const hit = t.x < rect.x + rect.w && t.x + t.w > rect.x && t.y < rect.y + rect.h && t.y + t.h > rect.y;
      if (hit) cut(t.el, rect, t.x, t.y, t.w, t.h);
      else if (t.was) cut(t.el, null);
      t.was = hit;
    }
    if (this.landing && !((_a = this.p) == null ? void 0 : _a.on) && this.drop.left <= this.landing) {
      this.landing = 0;
      this.drop.lift(false);
    }
  }
  /* ---- hands ---- */
  point(e) {
    const r = this.el.getBoundingClientRect(), k = r.width / this.el.offsetWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }
  nearest(p) {
    let best = -1, far = Infinity;
    this.items.forEach((t, i) => {
      if (t.el.disabled || t.el.getAttribute("aria-disabled") === "true") return;
      const dx = Math.max(t.x - p.x, 0, p.x - t.x - t.w), dy = Math.max(t.y - p.y, 0, p.y - t.y - t.h), c = mid(t);
      const d = dx * dx + dy * dy + 1e-4 * ((c.x - p.x) ** 2 + (c.y - p.y) ** 2);
      if (d < far) {
        far = d;
        best = i;
      }
    });
    return best;
  }
  /** Where the drop should be for a finger at p: on the line of items, a little further at its ends. */
  follow(p) {
    const { axis, sorted: s } = this;
    if (!axis) {
      const t = this.items[this.nearest(p)];
      return { w: t.w, h: t.h, x: p.x - t.w / 2, y: p.y - t.h / 2 };
    }
    const c = (t) => mid(t)[axis], q = clamp(p[axis], c(s[0]), c(s[s.length - 1])), over = p[axis] - q;
    let n = 0;
    while (n < s.length - 2 && q > c(s[n + 1])) n++;
    const a = s[n], b = s[n + 1] || a, f = clamp((q - c(a)) / (c(b) - c(a) || 1), 0, 1);
    const w = mix(a.w, b.w, f), h = mix(a.h, b.h, f), m = { x: mix(mid(a).x, mid(b).x, f), y: mix(mid(a).y, mid(b).y, f) };
    const z = this.drop.o.scale;
    m[axis] = q + 3 * z * Math.tanh(over / (40 * z));
    return { w, h, x: m.x - w / 2, y: m.y - h / 2 };
  }
  grab() {
    var _a;
    const p = this.p;
    if (calm()) return;
    clearTimeout(this.lost);
    p.on = true;
    const c = mid(this.items[p.i]);
    p.dx = p.at.x - c.x;
    p.dy = p.at.y - c.y;
    this.live();
    (_a = this.give) == null ? void 0 : _a.to(true);
    this.drop.lift(true);
    this.landing = 0;
    this.drag(false);
  }
  drag(inHand) {
    const p = this.p;
    this.drop.aim(this.follow({ x: p.at.x - p.dx, y: p.at.y - p.dy }), void 0, inHand);
  }
  /** Let go over item i. */
  release(i, p) {
    this.thrown = p.moved;
    if (i === this.on) this.go(i);
    else {
      if (p.moved) this.items[i].el.click();
      this.lost = setTimeout(() => {
        if (!this.p && !this.landing && this.drop.lifted) this.go(this.on);
      }, 400);
    }
    this.thrown = false;
  }
  wire() {
    var _a;
    const { el } = this, on = (t, n, f, o) => {
      t.addEventListener(n, f, o);
      (this.off ||= []).push(() => t.removeEventListener(n, f, o));
    };
    on(el, "pointerdown", (e) => {
      if (e.button || this.p || !this.items.length) return;
      const at = this.point(e), i = this.nearest(at);
      if (i < 0) return;
      this.p = { id: e.pointerId, i, at, from: at, trail: [[performance.now(), at]] };
      this.grab();
    });
    on(window, "pointermove", (e) => {
      const p = this.p;
      if (!p || e.pointerId !== p.id) return;
      p.at = this.point(e);
      p.trail.push([performance.now(), p.at]);
      if (Math.hypot(p.at.x - p.from.x, p.at.y - p.from.y) > 5) p.moved = true;
      if (p.on) this.drag(true);
    }, { passive: true });
    on(window, "pointerup", (e) => {
      var _a2;
      const p = this.p;
      if (!p || e.pointerId !== p.id) return;
      this.p = null;
      (_a2 = this.give) == null ? void 0 : _a2.to(false, p.moved);
      if (!p.on) return;
      const q = { x: p.at.x - p.dx, y: p.at.y - p.dy };
      let i = p.moved ? this.nearest(q) : p.i;
      if (p.moved && i === this.on) {
        const now = performance.now(), trail = p.trail.filter(([t2]) => now - t2 < 80), [t0, a] = trail[0] || [now, p.at], t = this.items[i], k = 90 / Math.max(16, now - t0);
        i = this.nearest({ x: q.x + clamp((p.at.x - a.x) * k, -t.w * 0.7, t.w * 0.7), y: q.y + clamp((p.at.y - a.y) * k, -t.h * 0.7, t.h * 0.7) });
      }
      if (p.moved) this.eat = performance.now();
      this.release(i, p);
    });
    on(window, "pointercancel", (e) => {
      var _a2;
      const p = this.p;
      if (p && e.pointerId === p.id) {
        this.p = null;
        (_a2 = this.give) == null ? void 0 : _a2.to(false);
        if (p.on) this.go(this.on);
      }
    });
    on(el, "click", (e) => {
      if (!e.isTrusted) return;
      if (this.eat && performance.now() - this.eat < 80) {
        e.stopPropagation();
        e.preventDefault();
      }
      this.eat = 0;
    }, true);
    on(el, "click", (e) => {
      const i = this.items.findIndex((t) => t.el.contains(e.target));
      if (i >= 0) this.pick(i);
      else if (e.isTrusted) {
        const n = this.nearest(this.point(e));
        if (n >= 0) this.items[n].el.click();
      }
    });
    on(el, "change", () => this.sync());
    on(el, "dragstart", (e) => e.preventDefault());
    on(el, "keydown", (e) => {
      if (e.defaultPrevented || el.getAttribute("role") !== "tablist") return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = this.items.length;
      const at = this.items.findIndex((t) => t.el === document.activeElement);
      const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : step && at >= 0 ? (at + step + n) % n : -1;
      if (to >= 0) {
        e.preventDefault();
        this.items[to].el.focus();
        this.items[to].el.click();
      }
    });
    this.seen = new MutationObserver((list) => {
      if (list.every((m) => isOurs(m.target) || m.type === "childList" && [...m.addedNodes, ...m.removedNodes].every((n) => n.localName === "lg-layer"))) return;
      if (list.some((m) => m.type !== "attributes")) this.stale = "all";
      cancelAnimationFrame(this.soon);
      this.soon = requestAnimationFrame(() => this.sync());
    });
    this.seen.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-selected", "aria-checked", "aria-current", "aria-pressed", "class", "data-state", "data-active"] });
    this.size = new ResizeObserver(() => {
      cancelAnimationFrame(this.soon2);
      this.soon2 = requestAnimationFrame(() => this.refresh());
    });
    this.size.observe(el);
    this.offTheme = onTheme(() => this.refresh());
    (_a = document.fonts) == null ? void 0 : _a.ready.then(() => this.refresh());
  }
  pick(i) {
    const was = this.on;
    this.go(i);
    requestAnimationFrame(() => {
      if (this.items[i] && this.marked() !== i) this.mark(i);
    });
    if (i !== was) this.el.dispatchEvent(new CustomEvent("glass:change", { bubbles: true, detail: { index: i, item: this.items[i].el } }));
  }
  /** The page changed the selection by itself. */
  sync() {
    var _a;
    if (this.stale === "all") {
      this.refresh();
    }
    const i = this.marked();
    if (i >= 0 && i !== this.on && !((_a = this.p) == null ? void 0 : _a.on)) this.go(i);
  }
  refresh() {
    var _a, _b;
    if (this.dead || ((_a = this.p) == null ? void 0 : _a.on)) return this;
    (_b = this.bar) == null ? void 0 : _b.refresh();
    this.look();
    this.read();
    if (this.on >= this.items.length || this.on < 0) this.on = this.marked();
    this.go(this.on, true);
    return this;
  }
  /** Options of the drop: from CSS, and over them the ones given in code. It is as large as its bar. */
  dropLook(bar = ((_a) => (_a = this.bar) == null ? void 0 : _a.own)()) {
    return { scale: (bar == null ? void 0 : bar.scale) ?? cssOptions(this.el).scale ?? 1, ...cssOptions(this.el, "--glass-drop-"), ...this.own };
  }
  look() {
    const o = this.dropLook(), key = JSON.stringify(o);
    if (this.key !== void 0 && this.key !== key) this.drop.set({ ...dropDefaults, ...o });
    this.key = key;
  }
  select(i) {
    if (this.items[i]) this.items[i].el.click();
    return this;
  }
  /** The bar forms out of the light, or melts away, with everything on it. */
  show(now) {
    var _a;
    (_a = this.bar) == null ? void 0 : _a.show(now);
    return this;
  }
  hide(now) {
    var _a;
    (_a = this.bar) == null ? void 0 : _a.hide(now);
    return this;
  }
  get shown() {
    var _a;
    return ((_a = this.bar) == null ? void 0 : _a.shown) ?? true;
  }
  set({ drop, bar, ...rest } = {}) {
    var _a;
    Object.assign(this.own, clean(drop));
    (_a = this.bar) == null ? void 0 : _a.set(rest);
    return this.refresh();
  }
  destroy() {
    var _a, _b, _c;
    this.dead = true;
    this.off.forEach((f) => f());
    this.seen.disconnect();
    this.size.disconnect();
    this.offTheme();
    clearTimeout(this.later);
    clearTimeout(this.early);
    clearTimeout(this.lost);
    this.items.forEach((t) => {
      cut(t.el, null);
      if (!t.el.getAttribute("style")) t.el.removeAttribute("style");
      delete t.el.dataset.lgItem;
      delete t.el.dataset.lgOn;
    });
    (_a = this.give) == null ? void 0 : _a.destroy();
    this.drop.destroy();
    (_b = this.ink) == null ? void 0 : _b.remove();
    (_c = this.bar) == null ? void 0 : _c.destroy();
    this.el.classList.remove("lg-host", "lg-tabs");
    for (const k of ["lgLive", "lgAccent"]) delete this.el.dataset[k];
    this.restore();
  }
};

// src/controls.js
var clamp2 = (v, a, b) => Math.max(a, Math.min(b, v));
var JUMP = 12;
var knob = { profile: "soft", bezel: 6, depth: 16, gap: 13, zoom: 1, grow: 0.38, wide: 1, rainbow: 0, glint: 1, fine: 3, melt: 0.85 };
var Control = class {
  constructor(el, options, drop, cls) {
    var _a;
    addStyle();
    this.el = el;
    this.o = clean(options);
    this.input = el.querySelector("input");
    if (!this.input) throw new Error(`liquid-glass: ${cls} needs an <input> inside`);
    el.classList.add("lg-host", cls);
    this.track = make("lg-track", el);
    this.fill = make("lg-fill", this.track);
    this.track.setAttribute("aria-hidden", "true");
    this.drop = new Drop(el, { ...drop, ...cssOptions(el, "--glass-drop-"), ...clean(this.o.drop) }, (rect, k) => this.frame(rect, k));
    this.drop.rest.classList.add("lg-knob");
    (_a = this.drop.ghost) == null ? void 0 : _a.classList.add("lg-knob");
    this.off = [];
    this.listen = listener(this.off);
    this.size = new ResizeObserver(() => this.sync(true));
    this.size.observe(el);
    this.wire();
    this.sync(true);
    this.listen(document, "reset", (e) => {
      if (e.target === this.input.form) setTimeout(() => this.sync());
    });
  }
  /** 0..1, where the knob is right now. */
  show(f) {
    this.paint(this.fill, f);
    if (this.copy) this.paint(this.copy.firstChild, f);
  }
  frame(rect, k) {
    var _a;
    const { x0, x1, w } = this.g, f = clamp2((this.drop.m.x.x - w / 2 - x0) / (x1 - x0 || 1), 0, 1);
    if (this.drop.space) {
      const up = k > 4e-3, ask = !this.copy || up && !this.up, t = this.track;
      this.up = up;
      if (ask) this.soak();
      if (!this.copy) {
        this.copy = this.drop.space.appendChild(t.cloneNode(true));
        this.drop.space.appendChild(this.drop.ghost);
      }
      Object.assign(this.copy.style, { inset: "auto", left: t.offsetLeft + "px", top: t.offsetTop + "px", width: t.offsetWidth + "px", height: t.offsetHeight + "px" });
      cut(t, k > 4e-3 ? rect : null, t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight);
    }
    this.show(f);
    (_a = this.onshow) == null ? void 0 : _a.call(this, f);
    if (this.landing && this.drop.left < w * 0.12) {
      this.landing = false;
      if (!this.held) this.drop.lift(false);
    }
  }
  /** Asked at every lift, because the page may have got another picture or another theme since. On a panel of glass the copy is tinted like the panel. */
  soak() {
    const source = sourceOf(this.el, this.o.source), p = source && paneUnder(this.el), { space } = this.drop;
    this.drop.reflect(source, p ? `saturate(${p.o.saturate})` : "");
    if (p && !this.wash) {
      this.wash = make("lg-wash lg-flood");
      space.insertBefore(this.wash, this.copy || null);
    }
    if (this.wash) Object.assign(this.wash.style, { display: p ? "" : "none", background: p ? getComputedStyle(p.tint).backgroundColor : "", opacity: (p == null ? void 0 : p.tint.style.opacity) || "" });
  }
  sync(now) {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    if (!W) return this;
    this.g = this.measure(W, H, cssOptions(this.el).scale || 1);
    const { x0, x1, y, w, h } = this.g, x = x0 + (x1 - x0) * this.value();
    if (Math.abs(h / 24 - this.drop.o.scale) > 0.02) this.drop.set({ scale: h / 24 });
    this.drop.aim({ x, y, w, h }, h / 2, !!this.held && Math.abs(x - this.drop.goal) < JUMP);
    if (now) this.drop.jump();
    return this;
  }
  refresh() {
    return this.sync();
  }
  set({ drop, ...o } = {}) {
    Object.assign(this.o, clean(o));
    if (drop) this.drop.set(drop);
    return this.sync(true);
  }
  destroy() {
    this.dead = true;
    this.off.forEach((f) => f());
    this.size.disconnect();
    this.drop.destroy();
    this.track.remove();
    this.el.classList.remove("lg-host", "lg-switch", "lg-slider");
  }
};
var Switch = class extends Control {
  constructor(el, options = {}) {
    super(el, options, { ...knob, speed: 21 }, "lg-switch");
  }
  measure(W, H) {
    const a = H / 14, h = H - a * 2, w = Math.round(h * 1.6);
    return { x0: a, x1: W - a - w, y: a, w, h };
  }
  value() {
    const on = this.input.checked ? 1 : 0;
    return getComputedStyle(this.el).direction === "rtl" ? 1 - on : on;
  }
  paint(fill, f) {
    fill.style.opacity = getComputedStyle(this.el).direction === "rtl" ? 1 - f : f;
  }
  wire() {
    const { el, input } = this, at = (e) => {
      const r = el.getBoundingClientRect();
      return (e.clientX - r.left) / r.width * el.offsetWidth;
    };
    this.listen(el, "pointerdown", (e) => {
      if (e.button || input.disabled) return;
      this.held = { id: e.pointerId, from: at(e), x: this.drop.goal, was: this.drop.goal };
      this.drop.lift(true);
    });
    this.listen(window, "pointermove", (e) => {
      const p = this.held;
      if (!p || p.id !== e.pointerId) return;
      const d = at(e) - p.from;
      if (Math.abs(d) > 4) p.moved = true;
      if (!p.moved) return;
      const { x0, x1, y, w, h } = this.g, q = clamp2(p.was + d, x0, x1), over = p.was + d - q;
      p.x = q;
      this.drop.aim({ x: q + over / (1 + Math.abs(over) / 6), y, w, h }, void 0, true);
    }, { passive: true });
    const let_go = (e) => {
      const p = this.held;
      if (!p || p.id !== e.pointerId) return;
      this.held = null;
      this.landing = true;
      if (p.moved) {
        this.eat = performance.now();
        const { x0, x1 } = this.g, right = p.x > (x0 + x1) / 2 ? 1 : 0;
        if (right !== this.value()) input.click();
        else this.sync();
      } else if (e.type === "pointercancel") this.sync();
      else setTimeout(() => {
        if (this.landing) this.sync();
      }, 30);
    };
    this.listen(window, "pointerup", let_go);
    this.listen(window, "pointercancel", let_go);
    this.listen(el, "click", (e) => {
      if (!e.isTrusted) return;
      if (this.eat && performance.now() - this.eat < 80) {
        e.preventDefault();
        e.stopPropagation();
      }
      this.eat = 0;
    }, true);
    this.listen(input, "change", () => {
      if (!this.held) this.hop();
    });
    this.listen(input, "transitionrun", () => {
      if (!this.held) this.hop();
    });
  }
  hop() {
    if (this.drop.goal !== this.g.x0 + (this.g.x1 - this.g.x0) * this.value()) {
      this.drop.lift(true);
      this.landing = true;
    }
    this.sync();
  }
};
var Slider = class extends Control {
  constructor(el, options = {}) {
    super(el, options, { ...knob, bezel: 8, depth: 18, gap: 14, speed: 30 }, "lg-slider");
  }
  measure(W, H, scale) {
    const h = Math.min(24 * scale, H), w = Math.round(h * 1.6);
    return { x0: 0, x1: W - w, y: (H - h) / 2, w, h };
  }
  value() {
    const i = this.input, a = +(i.min || 0), b = +(i.max || 100), f = b > a ? (i.value - a) / (b - a) : 0;
    return getComputedStyle(this.el).direction === "rtl" ? 1 - f : f;
  }
  paint(fill, f) {
    const { w, x1 } = this.g, p = (w / 2 + f * x1).toFixed(2) + "px", rtl = getComputedStyle(this.el).direction === "rtl";
    fill.style.clipPath = rtl ? `inset(0 0 0 ${p})` : `inset(0 calc(100% - ${p}) 0 0)`;
  }
  wire() {
    this.listen(this.input, "pointerdown", (e) => {
      if (!e.button && !this.input.disabled) {
        this.held = { id: e.pointerId };
        this.drop.lift(true);
      }
    });
    const let_go = (e) => {
      var _a;
      if (((_a = this.held) == null ? void 0 : _a.id) === e.pointerId) {
        this.held = null;
        this.landing = true;
        this.sync();
      }
    };
    this.listen(window, "pointerup", let_go);
    this.listen(window, "pointercancel", let_go);
    this.listen(this.input, "input", () => this.sync());
    this.listen(this.input, "change", () => this.sync());
    this.seen = new MutationObserver(() => this.sync());
    this.seen.observe(this.input, { attributes: true, attributeFilter: ["min", "max", "value", "step"] });
    this.off.push(() => this.seen.disconnect(), onSet(this.input, "value", () => this.sync()));
  }
};

// src/scrubber.js
var clamp3 = (v) => Math.max(0, Math.min(1, v));
var SLOP = 3;
var GIVE = 9;
var Scrubber = class {
  constructor(el, options = {}) {
    addStyle();
    this.el = el;
    this.own = clean(options);
    const input = this.input = el.querySelector("input");
    if (!input) throw new Error("liquid-glass: lg-scrubber needs an <input> inside");
    el.classList.add("lg-host", "lg-scrubber");
    this.track = make("lg-track", el);
    this.fill = make("lg-fill", this.track);
    this.track.setAttribute("aria-hidden", "true");
    this.at = new Spring();
    this.grip = new Spring();
    this.pull = new Spring();
    this.off = [];
    this.wire(listener(this.off));
    this.size = new ResizeObserver(() => this.sync(true));
    this.size.observe(el);
    this.refresh();
  }
  get flip() {
    return getComputedStyle(this.el).direction === "rtl";
  }
  range() {
    const a = +(this.input.min || 0), b = +(this.input.max || 100);
    return [a, Math.max(b, a)];
  }
  value() {
    const [a, b] = this.range(), f = b > a ? clamp3((this.input.value - a) / (b - a)) : 0;
    return this.flip ? 1 - f : f;
  }
  wire(on) {
    const { el, input } = this, where = (e) => {
      const r = el.getBoundingClientRect();
      return (e.clientX - r.left) / (r.width || 1);
    };
    on(el, "pointerdown", (e) => {
      if (e.button || input.disabled || this.held) return;
      const touch = e.pointerType === "touch", x = where(e);
      this.held = { id: e.pointerId, x, from: clamp3(this.at.x), touch, since: e.timeStamp, was: input.value, w: el.getBoundingClientRect().width || 1 };
      el.dataset.lgHeld = el.dataset.lgHand = "";
      this.grip.to = 1;
      input.focus({ preventScroll: true });
      if (!touch) this.put(x);
      animate(this);
    });
    on(el, "mousedown", (e) => e.preventDefault());
    on(window, "pointermove", (e) => {
      const p = this.held;
      if ((p == null ? void 0 : p.id) !== e.pointerId) return;
      let d = where(e) - p.x;
      if (p.touch) {
        if (!p.moved) {
          if (Math.abs(d) * p.w < SLOP) return;
          p.moved = true;
          p.x += Math.sign(d) * (SLOP / p.w);
          d = where(e) - p.x;
        }
        this.put(p.from + d);
      } else this.put(where(e));
    }, { passive: true });
    const let_go = (e) => {
      const p = this.held;
      if ((p == null ? void 0 : p.id) !== e.pointerId) return;
      if (p.touch && !p.moved && e.type === "pointerup" && e.timeStamp - p.since < 350) this.put(p.x);
      this.held = null;
      delete el.dataset.lgHeld;
      this.grip.to = this.pull.to = 0;
      animate(this);
      if (input.value !== p.was) input.dispatchEvent(new Event("change", { bubbles: true }));
      this.sync();
    };
    on(window, "pointerup", let_go);
    on(window, "pointercancel", let_go);
    for (const n of ["keydown", "blur"]) on(input, n, () => {
      if (!this.held) delete el.dataset.lgHand;
    });
    on(input, "input", () => this.sync());
    on(input, "change", () => this.sync());
    on(document, "reset", (e) => {
      if (e.target === input.form) setTimeout(() => this.sync());
    });
    this.off.push(onSet(input, "value", () => this.sync()));
    const seen = new MutationObserver(() => this.sync());
    seen.observe(input, { attributes: true, attributeFilter: ["min", "max", "value", "step"] });
    this.off.push(() => seen.disconnect());
  }
  /** The finger is at `f` (0 left, 1 right; it may be outside). The bar follows it, the input gets the nearest step. */
  put(f) {
    var _a;
    const { input, at, pull, el } = this, [a, b] = this.range(), q = clamp3(f), was = input.value;
    at.to = q;
    if (((_a = this.held) == null ? void 0 : _a.touch) && this.held.moved) at.jump(q);
    pull.to = GIVE * Math.tanh((f - q) * el.offsetWidth / 110);
    setValue(input, a + (this.flip ? 1 - q : q) * (b - a));
    if (input.value !== was) input.dispatchEvent(new Event("input", { bubbles: true }));
    animate(this);
  }
  sync(now) {
    if (this.held || this.dead) return this;
    const f = this.value(), far = Math.abs(f - this.at.x) * this.el.offsetWidth;
    if (now || calm() || far < 2 && this.at.still(0.02)) {
      this.at.jump(f);
      this.draw();
    } else {
      this.at.to = f;
      animate(this);
    }
    return this;
  }
  tick(dt) {
    const { at, grip, pull, held } = this;
    if (calm()) {
      at.jump(at.to);
      grip.jump(grip.to);
      pull.jump(0);
    } else {
      at.step(dt, held ? 55 : 24, 1);
      grip.step(dt, held ? 24 : 17, held ? 0.7 : 0.85);
      pull.step(dt, held ? 40 : 17, held ? 1 : 0.42);
    }
    const done2 = at.still(4e-4) && grip.still(4e-3) && pull.still(0.05);
    if (done2) [at, grip, pull].forEach((s) => s.jump(s.to));
    this.draw();
    return !done2;
  }
  draw() {
    const { track, fill, at, o } = this, g = this.grip.x, p = this.pull.x, H = this.el.clientHeight, h = Math.min(H, o.bar * (1 + 0.85 * g) * (1 - Math.abs(p) * 0.011)), wide = 4 * g;
    Object.assign(track.style, { height: h.toFixed(2) + "px", top: ((H - h) / 2).toFixed(2) + "px", left: (-wide + (p < 0 ? p : p * 0.3)).toFixed(2) + "px", right: (-wide - (p > 0 ? p : p * 0.3)).toFixed(2) + "px" });
    const f = clamp3(at.x);
    fill.style.transform = `translateX(${((this.flip ? f : f - 1) * 100).toFixed(3)}%)`;
  }
  refresh() {
    this.o = { bar: 8, ...cssOptions(this.el), ...this.own };
    return this.sync(true);
  }
  set(options) {
    Object.assign(this.own, clean(options));
    return this.refresh();
  }
  destroy() {
    this.dead = true;
    stop(this);
    this.off.forEach((f) => f());
    this.size.disconnect();
    this.track.remove();
    delete this.el.dataset.lgHeld;
    delete this.el.dataset.lgHand;
    this.el.classList.remove("lg-host", "lg-scrubber");
  }
};

// src/button.js
var soft = (d, most) => most * Math.tanh(d / (most * 6));
var looks = {
  light: { shine: 0.96, side: 0.28, back: 1, glow: 0.2, shade: 0.12 },
  dark: { shine: 0.27, side: 0.4, back: 0.4, glow: 0, shade: 0.04 },
  solid: { shine: 0.5, side: 0.36, back: 0.72, glow: 0.07, shade: 0.05 }
};
var Button = class extends Pane {
  constructor(el, options = {}) {
    super(el, options);
    el.classList.add("lg-button");
    this.glow = make("lg-glow", this.pane);
    this.press = new Spring();
    this.x = new Spring();
    this.y = new Spring();
    this.down = (e) => {
      if (e.button || el.disabled || this.quiet) return;
      this.id = e.pointerId;
      this.box0 = el.getBoundingClientRect();
      this.press.to = 1;
      this.move(e);
      animate(this);
      addEventListener("pointermove", this.move, { passive: true });
      addEventListener("pointerup", this.lift);
      addEventListener("pointercancel", this.lift);
    };
    this.move = (e) => {
      if (e.pointerId !== this.id) return;
      const b = this.box0, dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
      this.glow.style.setProperty("--lg-x", (e.clientX - b.left) / b.width * 100 + "%");
      this.glow.style.setProperty("--lg-y", (e.clientY - b.top) / b.height * 100 + "%");
      const out = (d, half) => Math.sign(d) * Math.max(0, Math.abs(d) - half * 0.4);
      this.x.to = soft(out(dx, b.width / 2), 10);
      this.y.to = soft(out(dy, b.height / 2), 10);
      animate(this);
    };
    this.lift = (e) => {
      if (e.pointerId !== this.id) return;
      this.press.to = this.x.to = this.y.to = 0;
      this.unhook();
      animate(this);
    };
    el.addEventListener("pointerdown", this.down);
  }
  // A coloured button is a colour first and glass second: it keeps its background whole.
  thin([r, g, b, a]) {
    this.solid = a > 0.5 && Math.max(r, g, b) - Math.min(r, g, b) > 45;
    return this.solid ? `rgba(${r},${g},${b},${a})` : super.thin([r, g, b, a]);
  }
  paint() {
    this.solid = false;
    super.paint();
    if (!this.tint.style.background && this.tone === "dark") this.tint.style.background = "linear-gradient(rgba(255,255,255,.14),rgba(255,255,255,.08))";
  }
  looks(tone, tint) {
    return { bezel: 12, depth: 14, gap: 6, ...looks[this.solid || tint > 0.75 && tone === "dark" ? "solid" : tone] };
  }
  unhook() {
    removeEventListener("pointermove", this.move);
    removeEventListener("pointerup", this.lift);
    removeEventListener("pointercancel", this.lift);
  }
  tick(dt) {
    const { press, x, y, el } = this, held = press.to;
    press.step(dt, held ? 26 : 17, held ? 0.7 : 0.5);
    x.step(dt, 20, held ? 0.9 : 0.5);
    y.step(dt, 20, held ? 0.9 : 0.5);
    const done2 = press.still(2e-3) && x.still() && y.still();
    if (done2) [press, x, y].forEach((s) => s.jump(s.to));
    this.glow.style.opacity = Math.max(0, Math.min(1, press.x)).toFixed(3);
    if (!calm()) {
      const w = el.offsetWidth, h = el.offsetHeight, swell = 1 + Math.min(0.2, 20 / w) * press.x;
      const sx = swell + (Math.abs(x.x) * 0.9 - Math.abs(y.x) * 0.35) / w, sy = swell + (Math.abs(y.x) * 0.9 - Math.abs(x.x) * 0.35) / h;
      this.push = done2 && !held ? null : [x.x, y.x, sx, sy];
      this.pose();
    }
    return !done2;
  }
  destroy() {
    stop(this);
    this.unhook();
    this.el.removeEventListener("pointerdown", this.down);
    this.el.classList.remove("lg-button");
    super.destroy();
  }
};

// src/clear.js
var Clear = class extends Button {
  constructor(el, options = {}) {
    super(el, options);
    el.classList.add("lg-clear");
  }
  /** Only what can be pressed behaves like a button; around other things it is just glass. */
  get quiet() {
    return !this.el.matches("button,a,label,summary,[role=button],[tabindex]");
  }
  thin([r, g, b, a]) {
    return `rgba(${r},${g},${b},${Math.min(a, 0.06)})`;
  }
  paint() {
    this.solid = false;
    Pane.prototype.paint.call(this);
  }
  // Everything follows from its size, so `scale` has nothing left to do here.
  get grows() {
    return [];
  }
  looks() {
    const s = Math.min(this.pane.offsetWidth, this.pane.offsetHeight) || 60;
    return { profile: "soft", bezel: s * 0.24, depth: s * 0.3, gap: s * 0.08, blur: Math.max(1, s * 0.015), saturate: 1.1, bright: 1.25, rainbow: 0.7, shine: 0.42, side: 0.3, back: 1, light: 325, rim: 0.9, shade: 0.1, glow: 0 };
  }
  destroy() {
    this.el.classList.remove("lg-clear");
    super.destroy();
  }
};

// src/letters.js
var bead = { blur: 0.8, bezel: 0, depth: 26, gap: 8, profile: "drop", saturate: 1.3, rainbow: 1.6, light: 340, shade: 0.3, shine: 1.15, rim: 1.4 };
var JOINED = /[֐-ࣿऀ-෿฀-໿က-႟יִ-﻿]/;
function drawText(el, x, left, top, k) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  const put = (s, px, py) => {
    x.save();
    x.translate(px, py);
    x.transform(1, 5e-4, 0, 1, 0, 0);
    x.fillText(s, 0, 0);
    x.restore();
  };
  for (let n; n = walk.nextNode(); ) {
    const host = n.parentElement;
    if (!n.data.trim() || host.closest(".lg-pane")) continue;
    const cs = getComputedStyle(host);
    if (cs.visibility === "hidden") continue;
    x.font = `${cs.fontStyle} ${cs.fontWeight} ${parseFloat(cs.fontSize) * k}px ${cs.fontFamily}`;
    x.textBaseline = "alphabetic";
    x.textAlign = "left";
    x.direction = "ltr";
    const text = cs.textTransform === "uppercase" ? n.data.toUpperCase() : cs.textTransform === "lowercase" ? n.data.toLowerCase() : n.data;
    const m = x.measureText("Hg"), up = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent * 1.2, down = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent * 1.2;
    const parts = JOINED.test(text) ? /\S+/g : /\S/gu;
    for (let p; p = parts.exec(text); ) {
      range.setStart(n, p.index);
      range.setEnd(n, p.index + p[0].length);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      const mid2 = (r.top + r.height / 2 - top) * k;
      if (parts.source === "\\S+" && cs.direction === "rtl") {
        x.direction = "rtl";
        x.textAlign = "right";
        put(p[0], (r.right - left) * k, mid2 + (up - down) / 2);
      } else put(p[0], (r.left - left) * k, mid2 + (up - down) / 2);
    }
  }
}
var Letters = class extends Pane {
  constructor(el, options = {}) {
    var _a;
    super(el, options);
    const again = (ms) => {
      clearTimeout(this.soon);
      this.soon = setTimeout(() => !this.dead && this.refresh(true), ms);
    }, fonts = document.fonts;
    this.font = (e) => {
      const own = getComputedStyle(el).fontFamily;
      if ((e.fontfaces || []).some((f) => own.includes(f.family.replace(/["']/g, "")))) again(0);
    };
    (_a = fonts == null ? void 0 : fonts.addEventListener) == null ? void 0 : _a.call(fonts, "loadingdone", this.font);
    if (fonts && fonts.status !== "loaded") fonts.ready.then(() => again(0));
    this.words = new MutationObserver((l) => {
      if (l.some((m) => !this.pane.contains(m.target))) again(60);
    });
    this.words.observe(el, { subtree: true, characterData: true, childList: true });
  }
  build() {
    super.build();
    this.el.classList.add("lg-letters");
    this.light.remove();
    this.light = this.pic = make("lg-pic", this.pane, "canvas");
    this.cast = make("lg-pic", null, "canvas");
    this.pane.prepend(this.cast);
  }
  paint() {
    this.look = bead;
    this.tint.style.background = this.own.tint || getComputedStyle(this.el).getPropertyValue("--glass-tint").trim() || "";
  }
  box() {
    const size = parseFloat(getComputedStyle(this.el).fontSize), out = Math.ceil(size * 0.3);
    this.pane.style.inset = -out + "px";
    return { w: this.pane.offsetWidth, h: this.pane.offsetHeight, r: 0, size };
  }
  resized() {
    clearTimeout(this.later);
    this.later = setTimeout(() => this.refresh(), 60);
  }
  /** The text as a picture, and for every pixel of it the distance to the nearest edge. */
  outline(b, o, k) {
    const W = Math.round(b.w * k), H = Math.round(b.h * k);
    const c = canvas(W, H), x = c.getContext("2d", { willReadFrequently: true }), r = this.pane.getBoundingClientRect(), s = r.width / b.w || 1;
    x.fillStyle = "#000";
    if (s === 1) drawText(this.el, x, r.left, r.top, k);
    else {
      x.save();
      x.scale(1 / s, 1 / s);
      drawText(this.el, x, r.left, r.top, k);
      x.restore();
    }
    const img = x.getImageData(0, 0, W, H), px = img.data, alpha = new Uint8ClampedArray(W * H);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
    const wide = (o.round ?? b.size * 0.0235) * k, round = Math.sqrt(wide * wide + 0.25) - 0.5;
    let a = alpha;
    if (round >= 0.4) {
      a = smooth(alpha, W, H, round);
      const hard = Math.max(1, round * 0.9);
      for (let i = 0; i < a.length; i++) {
        alpha[i] = (a[i] - 127.5) * hard + 127.5;
        px[i * 4 + 3] = alpha[i];
      }
      x.putImageData(img, 0, 0);
    }
    const far = outlineField(a, W, H), d = new Float32Array(far.length);
    let deep = 0;
    for (let i = 0; i < d.length; i++) {
      const v = far[i] /= k;
      if (v > 0) {
        d[i] = v;
        if (v > deep) deep = v;
      }
    }
    const opt = this.opt = { ...o, bezel: o.bezel > 0 ? Math.min(o.bezel, deep) : Math.max(2, deep) };
    const soft2 = smooth(d, W, H, Math.max(1, opt.bezel * 0.16 * k));
    return this.shapeOf = { c, far, d, soft: soft2, alpha, W, H, k };
  }
  bend(b, o, dpr2) {
    const { c, d, soft: soft2, W, H, k } = this.outline(b, o, Math.min(2, dpr2, Math.sqrt(24e5 / (b.w * b.h)))), opt = this.opt;
    this.throwShadow(c, b, k);
    const mask = `url(${c.toDataURL()}) 0 0/100% 100% no-repeat`;
    for (const e of [this.view, this.tint]) {
      e.style.webkitMask = mask;
      e.style.mask = mask;
    }
    if (!this.lens) return;
    this.pad = 0;
    this.lens.set(fieldBend(d, soft2, W, H, k, opt), b.w, b.h, { turn: o.rainbow ? fieldTurn(d, soft2, W, H, k, opt.bezel * 0.5) : null, blur: config.engine === "copy" ? o.blur : null });
  }
  /** A soft shadow around the letters only: under them it would dirty the glass. */
  throwShadow(letters, b, k) {
    const s = this.cast, x = s.getContext("2d"), W = s.width = letters.width, H = s.height = letters.height;
    x.shadowColor = "rgba(0,0,0,.42)";
    x.shadowBlur = b.size * 0.085 * k;
    x.shadowOffsetX = W + 99;
    x.shadowOffsetY = b.size * 0.028 * k;
    x.drawImage(letters, -W - 99, 0);
    x.shadowColor = "transparent";
    x.globalCompositeOperation = "destination-out";
    x.drawImage(letters, 0, 0);
  }
  shine() {
    const { d, soft: soft2, alpha, W, H, k } = this.shapeOf;
    this.pic.width = W;
    this.pic.height = H;
    fieldLight(this.pic.getContext("2d"), d, soft2, alpha, W, H, k, this.opt);
  }
  refresh(force) {
    const b = this.box();
    if (!force && this.b && this.b.w === b.w && this.b.h === b.h && this.b.size === b.size && !this.touched) {
      this.o = this.resolve();
      this.apply(this.o);
      return this;
    }
    this.touched = false;
    return super.refresh(true);
  }
  set(o) {
    this.touched = Object.keys(o || {}).some((k) => k !== "amount");
    return super.set(o);
  }
  frost(f) {
    return config.engine === "live" ? f : { ...f, blur: 5 };
  }
  destroy() {
    var _a, _b;
    this.words.disconnect();
    (_b = (_a = document.fonts) == null ? void 0 : _a.removeEventListener) == null ? void 0 : _b.call(_a, "loadingdone", this.font);
    clearTimeout(this.soon);
    this.el.classList.remove("lg-letters");
    super.destroy();
  }
};

// src/beads.js
var TICK = 1 / 120;
var clamp4 = (v, a, b) => Math.max(a, Math.min(b, v));
function cutUp(depth, w, h, deep) {
  const gap = deep * 1.95, soft2 = 10 / (gap * gap), step = Math.max(1, deep / 7), edge = gap * 2, across = Math.ceil(w / edge) + 2, cells = /* @__PURE__ */ new Map(), seeds = [];
  const near = (x, y, fn) => {
    var _a;
    const c = Math.floor(x / edge), r = Math.floor(y / edge);
    for (let j = r - 1; j <= r + 1; j++) for (let i = c - 1; i <= c + 1; i++) (_a = cells.get(j * across + i)) == null ? void 0 : _a.forEach(fn);
  };
  const spots = [], noise = random(7);
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
    const d = depth(x, y);
    if (d > deep * 0.22) spots.push([x, y, Math.round(d / deep * 5) + noise()]);
  }
  spots.sort((a, b) => b[2] - a[2]);
  for (const [x, y] of spots) {
    const own = gap * (0.5 + 0.95 * noise());
    let free = true;
    near(x, y, (s2) => {
      if ((s2.x - x) ** 2 + (s2.y - y) ** 2 < own * own) free = false;
    });
    if (!free) continue;
    const s = { x, y, r: 0, reach: 0 }, key = Math.floor(y / edge) * across + Math.floor(x / edge);
    seeds.push(s);
    if (cells.has(key)) cells.get(key).push(s);
    else cells.set(key, [s]);
  }
  const every = Math.max(1, deep / 9), W = Math.max(2, Math.ceil(w / every)), H = Math.max(2, Math.ceil(h / every)), sx = w / W, sy = h / H, sum = new Float32Array(W * H), far = new Float64Array(seeds.length);
  const hoods = /* @__PURE__ */ new Map(), hood = (x, y) => {
    const key = Math.floor(y / edge) * across + Math.floor(x / edge);
    let l = hoods.get(key);
    if (!l) {
      l = [];
      near(x, y, (s) => l.push(s));
      hoods.set(key, l);
    }
    return l;
  };
  for (let j = 0, n = 0; j < H; j++) {
    const y = (j + 0.5) * sy;
    let list = null, until2 = -1;
    for (let i = 0; i < W; i++, n++) {
      const x = (i + 0.5) * sx, d = depth(x, y);
      if (d < -deep * 2.6) continue;
      if (x >= until2) {
        list = hood(x, y);
        until2 = (Math.floor(x / edge) + 1) * edge;
      }
      const m = list.length;
      if (!m) continue;
      const c = Math.min(1, Math.max(0, d / deep)), own = soft2 * Math.max(0.3, Math.sqrt(c / (2 - c)));
      let best = Infinity, all2 = 0;
      for (let k = 0; k < m; k++) {
        const s = list[k], q = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        far[k] = q;
        if (q < best) best = q;
      }
      for (let k = 0; k < m; k++) {
        const a = own * (far[k] - best);
        all2 += far[k] = a > 40 ? 0 : Math.exp(-a);
      }
      sum[n] = Math.log(all2) - own * best;
      if (d > 0) for (let k = 0; k < m; k++) {
        const share = far[k] / all2;
        if (share < 1e-6) continue;
        const s = list[k];
        s.r += share * sx * sy;
        if (share > 0.03) s.reach = Math.max(s.reach, Math.hypot(s.x - x, s.y - y));
      }
    }
  }
  for (const s of seeds) {
    s.r = Math.sqrt(s.r / Math.PI);
    s.next = seeds.flatMap((o, i) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < gap * 1.7 && [0.3, 0.5, 0.7].every((t) => depth(s.x + (o.x - s.x) * t, s.y + (o.y - s.y) * t) > deep * 0.3) ? [i] : []);
  }
  return { seeds, soft: soft2, sum, W, H };
}
function random(a) {
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var Beads = class {
  /** `size` is the height of the letters, every speed is measured in it. `room`: { x, y, w, h }, where they may roll. */
  constructor(seeds, size, room) {
    this.size = size;
    this.room = room;
    this.dice = random(99);
    this.list = seeds.map((s) => ({ ...s, hx: s.x, hy: s.y, vx: 0, vy: 0, m: 0, mv: 0, a: 0, av: 0, b: 0, bv: 0, out: false, still: true, age: 0, wait: 0, call: 1, turn: this.dice() * 1.4 - 0.7 }));
  }
  loosen(b, wait) {
    b.out = true;
    b.still = false;
    b.age = 0;
    b.call = 0;
    b.wait = wait ?? 0.65 + 0.8 * this.dice();
  }
  /** Something sweeps from (x0, y0) to (x1, y1), at (vx, vy) px/s, and takes along what it meets. */
  sweep(x0, y0, x1, y1, vx, vy, reach) {
    const { size, dice } = this, dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy || 1e-6, speed = Math.hypot(vx, vy);
    if (speed < size * 0.3) return;
    for (const b of this.list) {
      const t = clamp4(((b.x - x0) * dx + (b.y - y0) * dy) / long, 0, 1), nx = b.x - x0 - dx * t, ny = b.y - y0 - dy * t, d = Math.hypot(nx, ny) || 1e-6, lim = reach + b.r * 0.6;
      if (d > lim * 2) continue;
      if (d > lim) {
        if (!b.out) {
          b.mv += 0.5 * (2 - d / lim);
          b.still = false;
        }
        continue;
      }
      const push = Math.min(size * 4.6, speed * 0.6 + size * 0.7) * (1.1 - 0.6 * d / lim) * (0.7 + 0.6 * dice()), side = dice() - 0.5;
      const ux = vx / speed * 0.9 + nx / d * 0.75 - vy / speed * side, uy = vy / speed * 0.9 + ny / d * 0.75 + vx / speed * side, u = Math.hypot(ux, uy) || 1;
      b.vx += (ux / u * push - b.vx) * 0.65;
      b.vy += (uy / u * push - b.vy) * 0.65;
      this.loosen(b);
    }
  }
  /** A tap: everything within `reach` flies apart. */
  burst(x, y, reach, speed) {
    for (const b of this.list) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1e-6;
      if (d > reach) continue;
      const v = speed * (1 - d / reach) ** 0.6 * (0.45 + 0.9 * this.dice()), t = Math.atan2(dy, dx) + (this.dice() - 0.5) * 0.9;
      b.vx += Math.cos(t) * v;
      b.vy += Math.sin(t) * v;
      this.loosen(b);
    }
  }
  /** Starts with everything spread out, on its way home. */
  scatter() {
    const { room, size, dice } = this, w = Math.max(...this.list.map((b) => b.hx));
    for (const b of this.list) {
      const t = dice() * Math.PI * 2, far = size * (0.5 + 0.9 * dice());
      b.x = clamp4(b.hx + Math.cos(t) * far, room.x + b.r, room.x + room.w - b.r);
      b.y = clamp4(b.hy + Math.sin(t) * far, room.y + b.r, room.y + room.h - b.r);
      b.vx = b.vy = 0;
      b.m = 1;
      b.mv = 0;
      this.loosen(b, b.hx / w * 0.35 + 0.2 * dice());
    }
  }
  /** Moves everything on by dt seconds. Returns false once every bead is back in its place. */
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / TICK - 1e-6));
    let busy = false;
    for (let i = 0; i < n; i++) busy = this.tick(dt / n);
    return busy;
  }
  tick(dt) {
    const { size, room } = this, loose = this.list.filter((b) => b.out && b.call < 1);
    let busy = false;
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) this.meet(loose[i], loose[j], dt);
    for (const b of this.list) {
      let gone = 0;
      if (!b.out) {
        for (const i of b.next) if (this.list[i].out) gone++;
        if (gone) b.still = false;
      }
      if (b.still) continue;
      busy = true;
      const dx = b.hx - b.x, dy = b.hy - b.y, far = Math.hypot(dx, dy);
      if (b.out) {
        b.age += dt;
        const c = clamp4((b.age - b.wait) / 0.6, 0, 1);
        b.call = c * c * (3 - 2 * c);
        const roll = Math.exp(-1.7 * (1 - b.call) * dt);
        b.vx *= roll;
        b.vy *= roll;
        const v = Math.min(size * 4.2, far * 7.5), t = b.turn * Math.min(1, far / size), x = (dx * Math.cos(t) - dy * Math.sin(t)) / (far || 1), y = (dx * Math.sin(t) + dy * Math.cos(t)) / (far || 1), k = 1 - Math.exp(-11 * b.call * dt);
        b.vx += (x * v - b.vx) * k;
        b.vy += (y * v - b.vy) * k;
        if (b.call === 1 && far < b.r * 0.9) b.out = false;
        if (b.x < room.x + b.r && b.vx < 0 || b.x > room.x + room.w - b.r && b.vx > 0) b.vx *= -0.5;
        if (b.y < room.y + b.r && b.vy < 0 || b.y > room.y + room.h - b.r && b.vy > 0) b.vy *= -0.5;
      } else {
        b.vx += (dx * 190 - b.vx * 25) * dt;
        b.vy += (dy * 190 - b.vy * 25) * dt;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const to = b.out ? 1 : gone ? 0.72 * gone / b.next.length : 0, w = b.out ? 17 : 13;
      b.mv += ((to - b.m) * w * w - b.mv * w * (b.out ? 1 : 0.85)) * dt;
      b.m += b.mv * dt;
      const s = Math.hypot(b.vx, b.vy), e = Math.min(0.3, s / (size * 13)) * clamp4(b.m, 0, 1) / (s * s || 1);
      b.av += ((e * (b.vx * b.vx - b.vy * b.vy) - b.a) * 520 - b.av * 13) * dt;
      b.bv += ((e * 2 * b.vx * b.vy - b.b) * 520 - b.bv * 13) * dt;
      b.a = clamp4(b.a + b.av * dt, -0.45, 0.45);
      b.b = clamp4(b.b + b.bv * dt, -0.45, 0.45);
      if (!b.out && !gone && far < 0.04 && s < 1.5 && Math.abs(b.m) < 3e-3 && Math.abs(b.mv) < 0.05 && Math.abs(b.a) + Math.abs(b.b) < 3e-3) {
        b.still = true;
        b.x = b.hx;
        b.y = b.hy;
        b.vx = b.vy = b.m = b.mv = b.a = b.av = b.b = b.bv = 0;
      }
    }
    return busy;
  }
  /** Two drops side by side: they cling to each other, but there is no room for both in one place. */
  meet(p, q, dt) {
    const dx = q.x - p.x, dy = q.y - p.y, both = p.r + q.r, d = Math.hypot(dx, dy) || 1e-6, gap = d / both;
    if (gap > 1.3) return;
    const nx = dx / d, ny = dy / d, P = p.r * p.r, Q = q.r * q.r, free = (1 - p.call) * (1 - q.call), meet = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
    const f = (this.size * (gap < 0.92 ? (0.92 - gap) * 90 : (0.92 - gap) * 15) - meet * (gap < 1.05 ? 7 : 2)) * free * dt, a = f * Q / (P + Q), b = f * P / (P + Q);
    p.vx -= nx * a;
    p.vy -= ny * a;
    q.vx += nx * b;
    q.vy += ny * b;
    if (meet < 0 && gap < 1) {
      const s = meet / this.size * 14 * free * dt * 10, c2 = nx * nx - ny * ny, s2 = 2 * nx * ny;
      for (const o of [p, q]) {
        o.av += c2 * s;
        o.bv += s2 * s;
      }
    }
  }
};

// src/liquid.js
var HEAD = `#version 300 es
precision highp float;precision highp sampler2D;
`;
var MELT = [
  `${HEAD}layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in float c;
uniform vec4 area;out vec2 p;flat out vec4 va,vb;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=a.zw+q*c;va=a;vb=b;gl_Position=vec4((p-area.xy)/area.zw*2.-1.,0,1);}`,
  `${HEAD}uniform sampler2D F,S;uniform vec2 size;uniform vec3 melt;in vec2 p;flat in vec4 va,vb;out vec4 o;
void main(){
  float k=melt.x,r=vb.x,m=vb.y;vec2 q=p-va.zw,x=(va.xy+q)/size;vec3 f=texture(F,x).xyz;
  float c=clamp(f.x/melt.z,0.,1.),l=f.x-(melt.y*max(.3,sqrt(c/(2.-c)))*dot(q,q)+texture(S,x).x)/k;if(m>1.)l=max(l,-1.5*r);
  vec2 u=q-vec2(vb.z*q.x+vb.w*q.y,vb.w*q.x-vb.z*q.y);float n=length(u);
  vec2 g=n>1e-3?-u/n*smoothstep(0.,.55,n/r):vec2(0);
  o=vec4(mix(f.yz,g,m),1,0)*exp(k*clamp(mix(l,r-n,m),-70.,50.));
}`
];
var GLASS = [
  `${HEAD}void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`,
  `${HEAD}uniform sampler2D M,L,A,B;   // all beads together, the profile of the edge, the picture now and the one before
uniform vec4 view,area,pa,pb,lens,look,lamp,tint;uniform vec3 rest,melt;uniform vec2 has;uniform float fade;
out vec4 o;
vec4 at(vec2 p){return texture(M,(p-area.xy)/area.zw);}
float deep(vec4 m){return log(max(m.z,1e-7))/melt.x;}
vec4 pic(vec2 p){
  vec4 a=texture(A,(p-pa.xy)/pa.zw,look.x)*has.x;
  return fade<1.?mix(texture(B,(p-pb.xy)/pb.zw,look.x)*has.y,a,fade):a;
}
float sq(float x){return x*x;}
void main(){
  float px=view.z;vec2 p=view.xy+vec2(gl_FragCoord.x,view.w-gl_FragCoord.y)*px;
  vec4 f=at(p);float d=deep(f),dark=rest.y/(1.+exp(-1.75*deep(at(p-vec2(0,rest.z*.66)))/rest.z));
  if(d<-px){o=vec4(0,0,0,dark*look.w);return;}
  float cover=clamp(d/px+.5,0.,1.),bezel=lens.x;vec2 g=f.xy/f.z;float len=length(g),flat_=min(1.,len);vec2 n=len>1e-4?g/len:vec2(0);
  // Snell's law, as in optics.js
  vec2 h=texture(L,vec2(clamp(d/bezel,0.,1.)*(255./256.)+.5/256.,.5)).xy;
  float slope=d<bezel?h.y*lens.y/bezel:0.,a=atan(slope),b=asin(sin(a)/lens.w),bend=(h.x*lens.y+lens.z)*tan(a-b)*flat_;
  float t=clamp((d/(bezel*.5)-.68)/.32,0.,1.);vec2 q=p+n*bend,r=vec2(n.y,-n.x)*look.z*(1.-t*t*(3.-2.*t));
  vec4 c=pic(q);if(look.z>.05)c.rb=vec2(pic(q-r).r,pic(q+r).b);
  c.rgb=mix(vec3(dot(c.rgb,vec3(.213,.715,.072))),c.rgb,look.y);
  c=mix(c,vec4(tint.rgb,1),tint.a);
  // the lamp: a line on the edge and a gleam on the slope
  float lit=n.y*lamp.x-n.x*lamp.y,far=max(0.,-lit),top=max(0.,lit),k=slope*flat_,m=1.7741,z=1.5736/m,v=sqrt(k*k+1.);
  float line=exp(-sq((d/lamp.w-.6)/.62))*(.1+.9*pow(top,2.4)+.66*pow(far,2.6));
  float soft=.4*max(0.,pow(max(0.,(k*lit*.8192+1.5736)/(v*m)),26.)-pow(z,26.))+.22*max(0.,pow(max(0.,(-k*lit*.8192+1.5736)/(v*m)),34.)-pow(z,34.));
  float white=min(1.,(line+(d<bezel?soft:0.))*lamp.z),black=.5*rest.x*exp(-sq(max(d,0.)/.8))+.32*rest.x*exp(-max(d,0.)/(bezel*.3));
  float w=white+black*(1.-white);
  c=vec4(c.rgb*(1.-w)+white,c.a*(1.-w)+w)*cover;
  o=vec4(c.rgb,c.a+dark*(1.-cover))*look.w;
}`
];
var Wet = class {
  constructor(canvas2) {
    const gl = this.gl = canvas2.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("liquid-glass: no WebGL 2 with float targets");
    this.canvas = canvas2;
    this.start();
  }
  start() {
    const { gl } = this;
    this.tex = {};
    this.units = 0;
    this.most = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.side = gl.getExtension("KHR_parallel_shader_compile");
    this.able = false;
    this.melt = this.program(MELT, ["F", "S"]);
    this.glass = this.program(GLASS, ["M", "L", "A", "B"]);
    this.target = gl.createFramebuffer();
    this.sized = "";
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    [[4, 0], [4, 16], [1, 32]].forEach(([n, at], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at);
      gl.vertexAttribDivisor(i, 1);
    });
  }
  program(text, textures) {
    const { gl } = this, p = gl.createProgram();
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text[i]);
      gl.compileShader(s);
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    for (const n of textures) {
      const t = this.tex[n] = { id: gl.createTexture(), unit: this.units++ };
      gl.activeTexture(gl.TEXTURE0 + t.unit);
      gl.bindTexture(gl.TEXTURE_2D, t.id);
      for (const [k, w] of [["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"], ["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"]]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl[w]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    return { p, textures, at: {} };
  }
  /** Shaders are compiled beside the page, and whoever asks how it went has to wait for them. So the first question is only whether they are done. */
  get ready() {
    const { gl, side, melt, glass: glass2 } = this;
    if (this.able) return true;
    if (gl.isContextLost() || side && [melt, glass2].some(({ p }) => !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR))) return false;
    for (const { p, textures, at } of [melt, glass2]) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("") || gl.getProgramInfoLog(p) || "link");
      gl.useProgram(p);
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
        const { name } = gl.getActiveUniform(p, i);
        at[name] = gl.getUniformLocation(p, name);
      }
      for (const n of textures) gl.uniform1i(at[n], this.tex[n].unit);
    }
    return this.able = true;
  }
  /** Numbers, as half floats: those can be smoothed by any WebGL 2. */
  floats(name, w, h, data) {
    const { gl } = this, t = this.tex[name];
    gl.activeTexture(gl.TEXTURE0 + t.unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  }
  /** Takes a picture in. False: the browser does not hand it over, not yet or not at all. */
  picture(el, moving, name = "A") {
    const { gl } = this, t = this.tex[name], ask = !moving && config.engine !== "live";
    if (ask) gl.getError();
    gl.activeTexture(gl.TEXTURE0 + t.unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    if (ask && gl.getError()) return false;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, moving ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (!moving) gl.generateMipmap(gl.TEXTURE_2D);
    return true;
  }
  /** The picture in use becomes the previous one, and the one that was taken in beside it is used. */
  turn() {
    const { gl, tex } = this, a = tex.A.id;
    tex.A.id = tex.B.id;
    tex.B.id = a;
    for (const n of ["A", "B"]) {
      gl.activeTexture(gl.TEXTURE0 + tex[n].unit);
      gl.bindTexture(gl.TEXTURE_2D, tex[n].id);
    }
  }
  set({ at }, values) {
    for (const n in values) {
      const v = [].concat(values[n]);
      if (at[n]) this.gl[`uniform${v.length}fv`](at[n], v);
    }
  }
  /** rows: 9 numbers for every bead. W, H: how finely the beads are added up. */
  draw(rows, values, W, H) {
    const { gl, canvas: c, melt, glass: glass2, tex: { M } } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    if (this.sized !== W + "x" + H) {
      this.sized = W + "x" + H;
      this.floats("M", W, H, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, M.id, 0);
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(melt.p);
    this.set(melt, values);
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.DYNAMIC_DRAW);
    gl.activeTexture(gl.TEXTURE0 + M.unit);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rows.length / 9);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, M.id);
    gl.viewport(0, 0, c.width, c.height);
    gl.useProgram(glass2.p);
    this.set(glass2, values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
};
var smaller = (el, w, h) => {
  const k = Math.min(1, 4096 / Math.max(w, h)), c = make("", null, "canvas");
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
  return c;
};
var Liquid = class extends Letters {
  build() {
    super.build();
    const c = this.canvas = make("lg-wet", null, "canvas");
    this.off = [];
    this.fade = 1;
    this.sharp = 1;
    this.late = 0;
    try {
      this.wet = new Wet(c);
    } catch {
      this.wet = null;
      return;
    }
    this.pane.appendChild(c);
    this.on(c, "webglcontextlost", (e) => e.preventDefault());
    this.on(c, "webglcontextrestored", () => {
      this.wet.start();
      this.taken = this.asked = null;
      this.refresh(true);
    });
    this.wire();
  }
  on(t, n, f, o) {
    t.addEventListener(n, f, o);
    this.off.push(() => t.removeEventListener(n, f, o));
  }
  /** The picture behind the letters, if there is one a shader can read. */
  get picture() {
    const s = this.wet && !this.blind && sourceOf(this.el, this.own.source);
    return s && PICTURES[s.tagName] ? s : null;
  }
  bend(b, o, dpr2) {
    const source = this.picture;
    for (const e2 of [this.view, this.tint, this.pic, this.cast]) e2.style.display = source ? "none" : "";
    this.canvas.style.display = source ? "" : "none";
    this.el.classList.toggle("lg-liquid", !!source);
    if (!source) {
      this.beads = null;
      float.delete(this);
      return super.bend(b, o, dpr2);
    }
    const k = Math.min(2, dpr2, 140 / b.size, Math.sqrt(9e5 / (b.w * b.h))), { W, H, far, soft: soft2 } = this.outline(b, o, k), data = new Float32Array(W * H * 4);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      data[i * 4] = far[i];
      data[i * 4 + 1] = (soft2[x < W - 1 ? i + 1 : i] - soft2[x ? i - 1 : i]) * k / 2;
      data[i * 4 + 2] = (soft2[y < H - 1 ? i + W : i] - soft2[y ? i - W : i]) * k / 2;
    }
    const deep = this.opt.bezel, cut2 = this.cut = cutUp((x, y) => data[(Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))) * 4], b.w, b.h, deep);
    const sum = new Float32Array(cut2.sum.length * 4);
    cut2.sum.forEach((v, i) => {
      sum[i * 4] = v;
    });
    const h = profiles[o.profile] || profiles.drop, table = new Float32Array(1024), e = 1e-3;
    for (let i = 0; i < 256; i++) {
      const t = Math.min(1 - e, Math.max(e, i / 255));
      table[i * 4] = h(i / 255);
      table[i * 4 + 1] = (h(t + e) - h(t - e)) / (2 * e);
    }
    this.wet.floats("F", W, H, data);
    this.wet.floats("S", cut2.W, cut2.H, sum);
    this.wet.floats("L", 256, 1, table);
    this.b0 = b;
    this.beads = new Beads(cut2.seeds, b.size, { x: 0, y: 0, w: b.w, h: b.h });
    this.place(true);
    this.take(source);
    if (!this.blind) float.add(this);
  }
  shine(...a) {
    if (!this.beads) super.shine(...a);
  }
  apply(o) {
    if (!this.beads) return super.apply(o);
    this.opt = { ...o, bezel: this.opt.bezel };
    this.draw();
  }
  /** The canvas is larger than the text, so there is room to roll about, but no larger than the picture. */
  place(force) {
    const s = this.picture;
    if (!s || !this.b0) return;
    const b = this.b0, p = this.pane.getBoundingClientRect(), r = s.getBoundingClientRect(), k = p.width / b.w || 1, room = b.size * 2.4;
    const box = { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k }, was = this.over;
    if (!force && was && ["x", "y", "w", "h"].every((n) => Math.abs(was[n] - box[n]) < 0.3)) return;
    this.over = box;
    const x = Math.floor(Math.max(-room, Math.min(0, box.x))), y = Math.floor(Math.max(-room, Math.min(0, box.y)));
    const w = Math.ceil(Math.min(b.w + room, Math.max(b.w, box.x + box.w)) - x), h = Math.ceil(Math.min(b.h + room, Math.max(b.h, box.y + box.h)) - y), was2 = this.area;
    if (force || !was2 || was2.x !== x || was2.y !== y || was2.w !== w || was2.h !== h) {
      const q = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(5e6 / (w * h))) * this.sharp, c = this.canvas;
      c.width = Math.round(w * q);
      c.height = Math.round(h * q);
      this.area = { x, y, w, h, q: c.width / w, m: Math.min(q, Math.sqrt(14e5 / (w * h))) };
      Object.assign(c.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
      Object.assign(this.beads.room, { x: Math.max(x, box.x), y: Math.max(y, box.y), w: Math.min(w, box.w), h: Math.min(h, box.h) });
    }
    if (!force) this.draw();
  }
  /** Takes the picture in; if another one was there, the new one fades in over it. */
  take(source) {
    var _a, _b, _c, _d;
    if (this.source !== source) {
      (_a = this.source) == null ? void 0 : _a.removeEventListener("load", this.fresh);
      (_b = this.source) == null ? void 0 : _b.removeEventListener("loadeddata", this.fresh);
      (_c = this.reel) == null ? void 0 : _c.call(this);
      this.reel = this.lent = null;
      this.source = source;
      this.taken = null;
      this.fresh = () => {
        if (!this.dead) {
          this.take(this.source);
          this.draw();
        }
      };
      source.addEventListener("load", this.fresh);
      source.addEventListener("loadeddata", this.fresh);
      (_d = this.box2) == null ? void 0 : _d.disconnect();
      this.box2 = new ResizeObserver(() => this.place());
      this.box2.observe(source);
    }
    if (source.tagName === "VIDEO") {
      this.reel ||= follow(source, () => {
        if (this.dead || !this.beads) return;
        if (this.lent || !this.taken || source.readyState < 2) this.take(source);
        else this.wet.picture(source, true);
        if (!this.busy) this.draw();
      });
      const still2 = shownOf(source);
      if (!still2 || still2 !== source && this.lent === still2) return;
      this.lent = still2 === source ? null : still2;
    }
    const pic = this.lent || source, key = pic.currentSrc || pic.src || "canvas", [w, h] = PICTURES[pic.tagName](pic), film = pic.tagName === "VIDEO";
    let ok;
    if (!w || key === this.taken && pic.tagName === "IMG") return;
    if (pic.complete === false) return;
    const large = Math.max(w, h) > this.wet.most, bits = pic.tagName === "IMG" && !large ? this.unpacked(key) : null;
    if (bits === void 0) return;
    try {
      ok = !large && this.wet.picture(bits || pic, film, "B");
      if (!ok && !large && pic.decode) {
        this.tries = this.asked === key ? this.tries + 1 : 1;
        this.asked = key;
        if (this.tries < 7) {
          pic.decode().catch(() => {
          }).then(() => setTimeout(this.fresh, 40 * this.tries));
          return;
        }
      }
      ok ||= this.wet.picture(smaller(pic, w, h), film, "B");
    } catch {
    }
    if (!ok) {
      this.blind = true;
      this.refresh(true);
      return;
    }
    bits == null ? void 0 : bits.close();
    this.bits = null;
    this.wet.turn();
    if (this.taken || this.bare) {
      this.before = this.now;
      this.fade = 0;
      animate(this);
    }
    this.taken = key;
    this.asked = null;
    this.now = {};
    this.bare = false;
  }
  /**
   * Unpacking a large photo takes fifty milliseconds, and the page stands still meanwhile. Chromium does it beside the
   * page if it gets the file itself, which is in its cache by now. undefined: not done yet, null: not possible.
   */
  unpacked(key) {
    var _a;
    if (config.engine !== "live" || !window.createImageBitmap) return null;
    if (((_a = this.bits) == null ? void 0 : _a.key) === key) return this.bits.map;
    const bits = this.bits = { key };
    fetch(key, { mode: "same-origin", cache: "only-if-cached" }).then((r) => r.ok ? r.blob() : null).then((b) => b && createImageBitmap(b, { premultiplyAlpha: "none" })).catch(() => null).then((map) => {
      if (this.bits !== bits || this.dead) map == null ? void 0 : map.close();
      else {
        bits.map = map;
        this.fresh();
      }
    });
  }
  /** Is there anything to draw with yet? If not, it is asked again in the next frame. */
  get compiled() {
    let ok;
    try {
      ok = this.wet.ready;
    } catch {
      this.blind = true;
      this.refresh(true);
      return false;
    }
    if (!ok) this.wait ||= requestAnimationFrame(() => {
      this.wait = 0;
      this.draw();
    });
    return ok;
  }
  draw() {
    var _a, _b, _c, _d, _e;
    const { beads, wet, area: a, opt: o, over, source: s } = this;
    if (!beads || this.dead || !this.compiled) return;
    this.where = this.pane.getBoundingClientRect();
    this.bare ||= !this.now;
    const at = s && fitted(s, over.w, over.h, this.lent || s);
    if (this.now && at) this.now.box = [over.x + at.x, over.y + at.y, at.w, at.h];
    const { size } = this.b0, { list } = beads, blur = size * 0.045, rows = ((_a = this.rows) == null ? void 0 : _a.length) === list.length * 9 ? this.rows : this.rows = new Float32Array(list.length * 9);
    list.forEach((b, i) => rows.set([b.hx, b.hy, b.x, b.y, b.r, b.m, b.a, b.b, Math.max(b.reach, b.r * 1.6) + blur * 3.4], i * 9));
    const r = o.light * Math.PI / 180, t = rgba(getComputedStyle(this.tint).backgroundColor);
    wet.draw(rows, {
      area: [a.x, a.y, a.w, a.h],
      view: [a.x, a.y, 1 / a.q, this.canvas.height],
      size: [this.b0.w, this.b0.h],
      melt: [30 / size, this.cut.soft, o.bezel],
      pa: ((_b = this.now) == null ? void 0 : _b.box) || [0, 0, 1, 1],
      pb: ((_c = this.before) == null ? void 0 : _c.box) || [0, 0, 1, 1],
      has: [((_d = this.now) == null ? void 0 : _d.box) ? 1 : 0, ((_e = this.before) == null ? void 0 : _e.box) ? 1 : 0],
      fade: this.fade,
      lens: [o.bezel, o.depth, o.gap, o.ior],
      look: [Math.log2(1 + o.blur), o.saturate, o.rainbow, Math.max(0, Math.min(1, o.amount * (this.seen ?? 1)))],
      lamp: [Math.cos(r), Math.sin(r), o.shine, o.rim],
      tint: [t[0] / 255, t[1] / 255, t[2] / 255, t[3]],
      rest: [o.shade, 0.42, blur]
    }, Math.round(a.w * a.m), Math.round(a.h * a.m));
    spill(this);
  }
  /** Is there any of this glass in that part of the window? */
  covers(f) {
    const { where: p, b0: { w, size } } = this, k = p.width / w || 1;
    return this.beads.list.some((b) => {
      const r = (Math.max(b.reach, b.r * 1.6) + size * 0.12) * k, x = p.left + b.x * k, y = p.top + b.y * k;
      return x + r > f.left && x - r < f.right && y + r > f.top && y - r < f.bottom;
    });
  }
  /** Where drawing takes too long it gets coarser, and where that does not help the letters lie still. */
  keepUp() {
    const now = performance.now(), gap = now - this.then;
    this.then = now;
    this.late = Math.max(0, this.late + (gap > 150 ? 2 : gap > 45 ? 1 : -1));
    if (this.late < 16) return true;
    this.late = 0;
    if (gap < 150 && this.sharp > 0.55) {
      this.sharp *= 0.72;
      this.place(true);
      return true;
    }
    this.blind = true;
    this.refresh(true);
    return false;
  }
  /* ---- hands ---- */
  /** From the window to px of the text box. */
  point(e) {
    var _a;
    const p = this.pane.getBoundingClientRect(), k = p.width / (((_a = this.b0) == null ? void 0 : _a.w) || p.width) || 1;
    return { x: (e.clientX - p.left) / k, y: (e.clientY - p.top) / k };
  }
  wire() {
    const { el } = this, mine = ({ target: t }) => t instanceof Node && (t === this.source || el.contains(t) || t.contains(el));
    this.on(el, "pointerdown", (e) => {
      if (e.button || this.grip || !this.beads || calm()) return;
      this.grip = { id: e.pointerId, at: this.point(e), from: this.point(e), slow: e.pointerType === "touch" };
      if (this.grip.slow) this.grip.timer = setTimeout(() => {
        if (this.grip) {
          this.grip.slow = false;
          this.tap(this.grip.at);
        }
      }, 160);
      else {
        e.preventDefault();
        this.tap(this.grip.at);
      }
      el.dataset.lgHeld = "";
    });
    this.on(window, "pointermove", (e) => {
      var _a;
      const g = this.grip;
      if (!this.beads || calm() || (g ? e.pointerId !== g.id : e.pointerType === "touch")) return;
      const p = this.point(e);
      if (g) {
        g.at = p;
        if (Math.abs(p.x - g.from.x) > 6 && Math.abs(p.x - g.from.x) > Math.abs(p.y - g.from.y)) g.slow = false;
        if (g.slow) return;
      }
      if (!g && !mine(e)) {
        this.last = null;
        return;
      }
      if (this.last) {
        this.pass = { x: p.x, y: p.y, from: ((_a = this.pass) == null ? void 0 : _a.from) || this.last };
        animate(this);
      }
      this.last = p;
    }, { passive: true });
    const up = (e) => {
      const g = this.grip;
      if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.timer);
      this.grip = null;
      delete el.dataset.lgHeld;
      if (e.pointerType === "touch") this.last = null;
      if (g.slow && e.type === "pointerup") this.tap(g.at);
    };
    this.on(window, "pointerup", up);
    this.on(window, "pointercancel", up);
    this.on(el, "touchmove", (e) => {
      if (this.grip && !this.grip.slow && e.cancelable) e.preventDefault();
    }, { passive: false });
    this.on(window, "scroll", () => this.place(), { passive: true, capture: true });
  }
  tap({ x, y }) {
    this.splash(x, y);
  }
  /** The letters around (x, y), in px from the top left corner of the text, fly apart into drops. */
  splash(x, y, reach = 1.1, power = 5.2) {
    if (this.beads && !calm()) {
      const s = this.b0.size;
      this.beads.burst(x, y, s * reach, s * power);
      animate(this);
    }
    return this;
  }
  /** The word starts as scattered drops and comes together. */
  gather() {
    if (this.beads && !calm()) {
      this.beads.scatter();
      this.draw();
      animate(this);
    }
    return this;
  }
  tick(dt) {
    const { beads, pass } = this;
    if (!beads || this.dead) return false;
    if (!this.compiled) return !!this.beads;
    if (!this.keepUp()) return false;
    if (pass) beads.sweep(pass.from.x, pass.from.y, pass.x, pass.y, (pass.x - pass.from.x) / dt, (pass.y - pass.from.y) / dt, this.b0.size * (this.grip ? 0.2 : 0.1));
    this.pass = null;
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / 0.5);
    const more = beads.step(dt);
    this.draw();
    this.busy = more || this.fade < 1;
    if (!this.busy) this.then = void 0;
    return this.busy;
  }
  destroy() {
    var _a, _b, _c, _d, _e, _f, _g;
    stop(this);
    float.delete(this);
    this.off.forEach((f) => f());
    (_a = this.box2) == null ? void 0 : _a.disconnect();
    clearTimeout((_b = this.grip) == null ? void 0 : _b.timer);
    cancelAnimationFrame(this.wait);
    (_c = this.reel) == null ? void 0 : _c.call(this);
    (_d = this.source) == null ? void 0 : _d.removeEventListener("load", this.fresh);
    (_e = this.source) == null ? void 0 : _e.removeEventListener("loadeddata", this.fresh);
    (_g = (_f = this.wet) == null ? void 0 : _f.gl.getExtension("WEBGL_lose_context")) == null ? void 0 : _g.loseContext();
    this.el.classList.remove("lg-liquid");
    delete this.el.dataset.lgHeld;
    super.destroy();
  }
};

// src/index.js
var kinds = { panel: Pane, tabs: Tabs, switch: Switch, slider: Slider, scrubber: Scrubber, button: Button, clear: Clear, text: Liquid };
var made = /* @__PURE__ */ new WeakMap();
var waiting = /* @__PURE__ */ new Set();
function glass(target, options = {}) {
  if (typeof document === "undefined") return null;
  const list = typeof target === "string" ? [...document.querySelectorAll(target)] : target instanceof Element ? [target] : [...target || []];
  const out = list.map((el) => {
    const { type = el.dataset.glass || "panel", ...o } = options, late = waiting.delete(el), old = !late && glass.get(el);
    if (old) return old.set(o);
    const Kind = kinds[type];
    if (!Kind) throw new Error(`liquid-glass: unknown type "${type}"`);
    const it = new Kind(el, o);
    made.set(el, it);
    return it;
  });
  return list.length === 1 ? out[0] : out;
}
glass.get = (el) => {
  if (waiting.has(el)) return glass(el);
  const it = made.get(el);
  return it && !it.dead ? it : null;
};
glass.remove = (el) => {
  var _a;
  if (!waiting.delete(el)) (_a = glass.get(el)) == null ? void 0 : _a.destroy();
  made.delete(el);
};
var all = (n) => n.nodeType === 1 ? [n, ...n.querySelectorAll("[data-glass]")].filter((e) => !e.closest(".lg-space,.lg-bent")) : [];
function later(list) {
  const make2 = (el) => {
    if (!waiting.has(el) || !el.isConnected) return waiting.delete(el);
    if (el.dataset.glass === "text" && document.fonts && document.fonts.status !== "loaded") return document.fonts.ready.then(() => {
      if (waiting.has(el)) glass(el);
    });
    glass(el);
  };
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 30)), far = [], first = [];
  const near = new IntersectionObserver((seen) => seen.forEach((e) => {
    if (e.isIntersecting) {
      near.unobserve(e.target);
      make2(e.target);
    }
  }), { rootMargin: "50% 0px" });
  list.forEach((el) => {
    const r = el.getBoundingClientRect();
    waiting.add(el);
    (r.top > innerHeight || r.bottom < 0 ? far : first).push(el);
  });
  first.sort((a, b) => (a.dataset.glass === "text") - (b.dataset.glass === "text"));
  const rest = () => {
    const el = far.shift();
    if (!el) return near.disconnect();
    idle(() => {
      try {
        make2(el);
      } finally {
        rest();
      }
    }, { timeout: 400 });
  };
  (function next() {
    const until2 = performance.now() + 14;
    try {
      while (first.length && performance.now() < until2) make2(first.shift());
    } finally {
      if (first.length) setTimeout(next);
      else {
        far.forEach((el) => near.observe(el));
        rest();
      }
    }
  })();
}
function auto(root = document) {
  const add = (e) => {
    if (e.hasAttribute("data-glass") && !glass.get(e)) glass(e);
  };
  const drop = (e) => {
    if ((made.has(e) || waiting.has(e)) && !e.isConnected) glass.remove(e);
  };
  const top = root === document ? document.documentElement : root;
  later(all(top).filter((e) => e.hasAttribute("data-glass") && !glass.get(e)));
  const seen = new MutationObserver((list) => list.forEach((m) => {
    if (m.type === "attributes") {
      const e = m.target;
      if (m.oldValue === e.getAttribute("data-glass")) return;
      if (made.has(e) || waiting.has(e)) glass.remove(e);
      if (!e.closest(".lg-space,.lg-bent")) add(e);
      return;
    }
    m.removedNodes.forEach((n) => all(n).forEach(drop));
    m.addedNodes.forEach((n) => all(n).forEach(add));
  }));
  seen.observe(top, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-glass"], attributeOldValue: true });
  return () => seen.disconnect();
}
export {
  auto,
  config,
  defaults,
  glass
};
