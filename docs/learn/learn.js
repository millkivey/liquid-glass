import { Rays } from '../rays.js';
import { paint } from '../code.js';
import { $, $$, ru, clamp, loose, copyButtons } from '../ui.js';

const { glass } = window.LiquidGlass;
const say = (en, rus) => (ru() ? rus : en);
const out = (input, text) => { input.closest('.knob').querySelector('output').textContent = text; };
const knob = (id, fn) => { const i = $(id), go = () => fn(+i.value, i); i.addEventListener('input', go); go(); return i; };

/* ---- the same maths as in minimal.html ---- */
const height = (t) => (1 - (1 - t) ** 4) ** 0.25;
function optics({ edge, thick, gap, index }) {
  const bend = (d) => {
    const t = d / edge; if (t >= 1) return 0;
    const slope = (height(t + 0.01) - height(t)) / 0.01 * thick / edge, a = Math.atan(slope), b = Math.asin(Math.sin(a) / index);
    return (height(t) * thick + gap) * Math.tan(a - b);
  };
  return { bend, most: Math.max(...Array.from({ length: edge * 2 }, (_, i) => bend(i / 2))) };
}
function makeMap(w, h, radius, o) {
  const { bend, most } = optics(o);
  const shift = (x, y) => {                                      // from the middle of the box
    const cx = Math.max(Math.abs(x) - w / 2 + radius, 0) * Math.sign(x), cy = Math.max(Math.abs(y) - h / 2 + radius, 0) * Math.sign(y), far = Math.hypot(cx, cy) || 1;
    if (Math.abs(x) > w / 2 || Math.abs(y) > h / 2 || far > radius) return null;
    const v = bend(radius - far); return { x: -v * cx / far, y: -v * cy / far };
  };
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const s = shift(i % w + 0.5 - w / 2, Math.floor(i / w) + 0.5 - h / 2);
    if (s) img.data.set([128 + 127 * s.x / most, 128 + 127 * s.y / most, 0, 255], i * 4);
  }
  x.putImageData(img, 0, 0);
  return { canvas: c, shift, most };
}

/* ---- code ---- */
const code = {
  bend: () => ['js', `// ${say('how high the glass is: t = 0 at the rim,', 'высота стекла: t = 0 у самого края,')}
// ${say('1 where the flat top begins', '1 там, где начинается плоский верх')}
const height = (t) => (1 - (1 - t) ** 4) ** 0.25;

// ${say('how far aside we see at d px from the rim', 'насколько вбок мы смотрим в d px от края')}
function bend(d) {
  const t = d / EDGE;
  if (t >= 1) return 0;
  const slope = (height(t + 0.01) - height(t))
    / 0.01 * THICK / EDGE;
  const a = Math.atan(slope);
  const b = Math.asin(Math.sin(a) / 1.5);
  return (height(t) * THICK + GAP) * Math.tan(a - b);
}`],
  map: () => ['js', `// ${say('in short; the working version is in the last step', 'коротко; рабочая версия в последнем шаге')}
for (const p of pixels) {
  const d = distanceToRim(p);         // ${say('px, inwards', 'в px, внутрь')}
  const n = directionToMiddle(p);     // ${say('its length is 1', 'длина равна 1')}
  const k = bend(d) / most;           // 0…1

  p.red   = 128 + 127 * k * n.x;
  p.green = 128 + 127 * k * n.y;
}`],
  filter: () => ['html', `<filter id="bend" color-interpolation-filters="sRGB">
  <feImage href="map.png" result="map"/>
  <feDisplacementMap in="SourceGraphic" in2="map"
    scale="${scale}"
    xChannelSelector="R" yChannelSelector="G"/>
</filter>

<style>
  .glass { backdrop-filter: url(#bend) }
</style>`],
  light: () => ['js', `// ${say('n: from the rim to the middle, lamp: to the lamp', 'n: от края к середине, lamp: в сторону лампы')}
const facing = -(n.x * lamp.x + n.y * lamp.y);

const lit = Math.max(0, facing) ** 2.4;    // ${say('this side', 'этот край')}
const far = Math.max(0, -facing) ** 2.6;   // ${say('the opposite one', 'и противоположный')}

// ${say('a line about one pixel wide, right at the rim', 'линия шириной около пикселя, у самого края')}
const line = Math.exp(-(((d - 0.6) / 0.62) ** 2));

const white = line * (0.1 + 0.9 * lit + 0.66 * far);`],
  spring: () => ['js', `function step(s, dt, speed, damping) {
  const pull = speed * speed * (s.to - s.x);
  s.v += (pull - 2 * damping * speed * s.v) * dt;
  s.x += s.v * dt;
}

// ${say('every frame: one spring for each end', 'каждый кадр: по пружине на каждый конец')}
const [front, back] = goesRight
  ? [right, left] : [left, right];
step(front, dt, 25, 0.8);
step(back, dt, 14, 0.86);`],
  ink: () => ['js', `const box = roundedBox(x, y, w, h);   // "M… a… z"

// ${say('only what is inside the drop', 'только то, что внутри капли')}
blue.style.clipPath = \`path("\${box}")\`;

// ${say('the same outline inside a big one is a hole', 'тот же контур внутри большого даёт дырку')}
dark.style.clipPath =
  \`path(evenodd, "M0 0H9999V999H0Z\${box}")\`;`],
  file: () => ['html', whole],
};
let scale = 0, whole = '…';
const tell = (...names) => names.forEach((n) => { const [lang, text] = code[n](); $(`[data-code=${n}]`).innerHTML = paint(text, lang); });
const tellAll = () => tell(...Object.keys(code));
fetch('minimal.html').then((r) => r.text()).then((t) => { whole = t.trim(); tell('file'); });

/* ---- the edge ---- */
const edge = { type: 'panel', depth: 48, gap: 22, saturate: 1, shine: 0, shade: 0, bezel: 46, blur: 0 };
glass($('#edgePane'), edge); loose($('#edgePane'), $('#edgePane').parentElement);
knob('#e-bezel', (v, i) => { out(i, `${v} px`); glass($('#edgePane'), { bezel: v }); });
knob('#e-blur', (v, i) => { out(i, `${v} px`); glass($('#edgePane'), { blur: v }); });

/* ---- the slice ---- */
const rays = new Rays($('#rays'), { photo: '../img/fields-1280.webp' });
const names = [[1, 'air', 'воздух'], [1.33, 'water', 'вода'], [1.5, 'glass', 'стекло'], [2.4, 'diamond', 'алмаз']];
const index = (v) => { const n = names.find(([a]) => Math.abs(a - v) < 0.04); return v.toFixed(2) + (n ? `, ${say(n[1], n[2])}` : ''); };
knob('#r-depth', (v, i) => { out(i, `${v} px`); rays.set({ depth: v }); });
knob('#r-bezel', (v, i) => { out(i, `${v} px`); rays.set({ bezel: v }); });
const ior = knob('#r-ior', (v, i) => { out(i, index(v)); rays.set({ ior: v }); });

/* ---- the map ---- */
(() => {
  const view = $('#mapView'), stage = $('#mapStage'), pane = $('#mapPane'), over = $('#mapOver'), o = { edge: 62, thick: 70, gap: 30, index: 1.5 };
  let map, at = null, W, H, w, h, r;
  const build = () => {
    W = view.clientWidth; H = view.clientHeight; if (!W) return;
    w = Math.min(380, Math.round(W * 0.74)); h = Math.min(250, Math.round(H * 0.62)); r = Math.min(88, h / 2 - 1);
    Object.assign(pane.style, { width: w + 'px', height: h + 'px', margin: `${-h / 2}px 0 0 ${-w / 2}px`, borderRadius: r + 'px' });
    glass(pane, { type: 'panel', bezel: o.edge, depth: o.thick, gap: o.gap, saturate: 1, shine: 0, shade: 0, blur: 0 });
    map = makeMap(w, h, r, o); at ||= { x: -w / 2 + 16, y: -h / 8 }; draw();
  };
  const pen = (c) => { const k = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(W * k)) c.width = Math.round(W * k); if (c.height !== Math.round(H * k)) c.height = Math.round(H * k); const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); return x; };
  const arrow = (x, s) => {
    const a = W / 2 + at.x, b = H / 2 + at.y, c = a + s.x, d = b + s.y, len = Math.hypot(s.x, s.y);
    x.lineWidth = 2.5; x.lineCap = 'round'; x.strokeStyle = x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 6;
    if (len > 3) { const q = Math.atan2(s.y, s.x); x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.moveTo(c - 8 * Math.cos(q - 0.5), d - 8 * Math.sin(q - 0.5)); x.lineTo(c, d); x.lineTo(c - 8 * Math.cos(q + 0.5), d - 8 * Math.sin(q + 0.5)); x.stroke(); }
    x.beginPath(); x.arc(a, b, 5.5, 0, 7); x.fill(); x.shadowBlur = 0;
  };
  const draw = () => {
    const x = pen(view); x.fillStyle = 'rgb(128,128,0)'; x.fillRect(0, 0, W, H); x.drawImage(map.canvas, W / 2 - w / 2, H / 2 - h / 2);
    const s = map.shift(at.x, at.y) || { x: 0, y: 0 }, n = (v) => Math.round(128 + 127 * v / map.most), m = (v) => Math.round(Math.abs(v));
    arrow(x, s); arrow(pen(over), s);
    const way = [m(s.x) && `${m(s.x)} px ${s.x > 0 ? say('right', 'вправо') : say('left', 'влево')}`, m(s.y) && `${m(s.y)} px ${s.y > 0 ? say('down', 'вниз') : say('up', 'вверх')}`].filter(Boolean).join(', ') || say('stays', 'на месте');
    x.font = `560 ${W < 420 ? 14 : 16}px Inter, sans-serif`; x.textAlign = 'center'; x.fillStyle = '#fff';
    const colour = say(`red ${n(s.x)}, green ${n(s.y)}`, `красный ${n(s.x)}, зелёный ${n(s.y)}`);
    if (W < 420) { x.fillText(colour, W / 2, H - 36); x.fillText(way, W / 2, H - 16); } else x.fillText(`${colour}: ${way}`, W / 2, H - 22);
  };
  const point = (e) => { const b = e.currentTarget.getBoundingClientRect(); at = { x: e.clientX - b.left - W / 2, y: e.clientY - b.top - H / 2 }; draw(); };
  for (const el of [view, stage]) { el.addEventListener('pointermove', point); el.addEventListener('pointerdown', point); }
  document.addEventListener('lang', () => map && draw());
  new ResizeObserver(build).observe(view);
})();

/* ---- strength ---- */
const movePane = $('#movePane');
glass(movePane, { type: 'panel', bezel: 50, depth: 60, gap: 26, blur: 0, saturate: 1, shine: 0, shade: 0 }); loose(movePane, movePane.parentElement);
knob('#m-scale', (v, i) => { const g = glass(movePane, { amount: v }); scale = Math.round(g.map.scale * v); out(i, String(scale)); tell('filter'); });

/* ---- the lamp ---- */
(() => {
  const stage = $('#lamp'), pane = $('#lightPane'), bulb = $('#bulb'); let angle = 322, held = false, due = 0;
  glass(pane, { type: 'panel', bezel: 34, depth: 40, gap: 18, blur: 1, saturate: 1.2, shine: 1.3, rim: 1.3, shade: 0.3, light: angle });
  const put = () => {
    const a = angle * Math.PI / 180, rx = Math.min(pane.offsetWidth / 2 + 96, stage.clientWidth / 2 - 26), ry = Math.min(pane.offsetHeight / 2 + 82, stage.clientHeight / 2 - 26);
    const k = 1 / Math.hypot(Math.sin(a) / rx, Math.cos(a) / ry);                // on the ellipse, at the same angle as the light
    bulb.style.left = stage.clientWidth / 2 + Math.sin(a) * k + 'px'; bulb.style.top = stage.clientHeight / 2 - Math.cos(a) * k + 'px';
    if (!due) due = requestAnimationFrame(() => { due = 0; glass(pane, { light: angle }); });
  };
  const turn = (e) => { const b = stage.getBoundingClientRect(); angle = (Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) * 180 / Math.PI + 360) % 360; put(); };
  stage.addEventListener('pointerdown', (e) => { held = true; stage.setPointerCapture(e.pointerId); turn(e); });
  stage.addEventListener('pointermove', (e) => { if (held) turn(e); });
  for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => { held = false; });
  bulb.addEventListener('keydown', (e) => { const d = { ArrowRight: 8, ArrowDown: 8, ArrowLeft: -8, ArrowUp: -8 }[e.key]; if (d) { e.preventDefault(); angle = (angle + d + 360) % 360; put(); } });
  stage.style.touchAction = 'pan-y'; new ResizeObserver(put).observe(stage);
})();

/* ---- the drop and its springs ---- */
(() => {
  const bar = $('#dropBar'), stage = $('#springs'), coils = $('#coils'), slow = $('#d-slow');
  const { drop } = glass(bar, { type: 'tabs', blur: 1 }), tick = drop.tick, draw = drop.draw;
  bar.addEventListener('click', (e) => e.preventDefault());
  drop.tick = (dt) => tick.call(drop, dt * (slow.checked ? 0.14 : 1));
  drop.draw = () => { draw.call(drop); paintCoils(); };
  function paintCoils() {
    const k = Math.min(2, devicePixelRatio || 1), W = stage.clientWidth, H = stage.clientHeight; if (!W) return;
    if (coils.width !== Math.round(W * k) || coils.height !== Math.round(H * k)) { coils.width = Math.round(W * k); coils.height = Math.round(H * k); }
    const x = coils.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H);
    const s = stage.getBoundingClientRect(), b = bar.getBoundingClientRect(), ox = b.left - s.left + bar.clientLeft, under = b.bottom - s.top;
    const rows = [[drop.l, under + (H - under) * 0.36, say('left end', 'левый конец')], [drop.r, under + (H - under) * 0.68, say('right end', 'правый конец')]];
    for (const [spring, y, name] of rows) {
      const a = ox + spring.to, c = ox + spring.x, n = 13, gap = c - a;
      x.strokeStyle = 'rgba(20,32,46,.13)'; x.lineWidth = 1; x.beginPath(); x.moveTo(ox, y); x.lineTo(ox + b.width, y); x.stroke();
      x.setLineDash([2, 5]); x.strokeStyle = 'rgba(10,92,255,.5)'; x.beginPath(); x.moveTo(c, under + 2); x.lineTo(c, y); x.stroke(); x.setLineDash([]);
      x.strokeStyle = '#14202e'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, y - 11); x.lineTo(a, y + 11); x.stroke();
      if (Math.abs(gap) > 3) { x.strokeStyle = 'rgba(20,32,46,.5)'; x.lineWidth = 1.6; x.lineJoin = 'round'; x.beginPath(); x.moveTo(a, y); for (let i = 1; i < n; i++) x.lineTo(a + gap * i / n, y + (i % 2 ? -7 : 7)); x.lineTo(c, y); x.stroke(); }
      x.fillStyle = '#0a5cff'; x.beginPath(); x.arc(c, y, 7, 0, 7); x.fill();
      if (W > 760) { x.fillStyle = '#5c6672'; x.font = '500 15px Inter, sans-serif'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(name, ox - 24, y); }
    }
  }
  // until somebody touches it, it shows by itself
  let mine = true, timer = 0; const items = $$('a', bar), order = [2, 0, 3, 1]; let n = 0;
  for (const t of ['pointerdown', 'keydown']) bar.addEventListener(t, () => { mine = false; clearInterval(timer); });
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && mine && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => items[order[n++ % 4]].click(), slow.checked ? 4200 : 2200); }, { threshold: 0.6 }).observe(stage);
  new ResizeObserver(paintCoils).observe(stage); document.addEventListener('lang', () => setTimeout(paintCoils, 60)); document.fonts?.ready.then(paintCoils);
})();

/* ---- two prints ---- */
(() => {
  const root = $('#layers'), boxes = $$('.words', root); let p = 0.43;
  const words = () => [say('Home', 'Главная'), say('Search', 'Поиск'), say('Profile', 'Профиль')].map((w) => `<span>${w}</span>`).join('');
  const fill = () => {
    boxes.forEach((b) => { b.innerHTML = (b.matches('.blue') ? '' : `<b class="d">${words()}</b>`) + (b.matches('.dark') ? '' : `<b class="b" aria-hidden="true">${words()}</b>`); });
    put();
  };
  const put = () => boxes.forEach((b) => {
    const W = b.clientWidth, H = b.clientHeight, w = W * 0.4, h = H * 0.66, r = h / 2, x = (W - w - 20) * p + 10, y = (H - h) / 2, n = (v) => v.toFixed(1);
    const box = `M${n(x + r)} ${n(y)}h${n(w - h)}a${n(r)} ${n(r)} 0 0 1 0 ${n(h)}h${n(h - w)}a${n(r)} ${n(r)} 0 0 1 0 ${n(-h)}z`;
    const d = $('.d', b), c = $('.b', b); if (d) d.style.clipPath = `path(evenodd,"M0 0H9999V999H0Z${box}")`; if (c) c.style.clipPath = `path("${box}")`;
  });
  let held = false;
  const move = (e) => { const b = e.target.closest('.words') || (e.target.closest('.layers>div')?.querySelector('.words')); if (!b) return; const r = b.getBoundingClientRect(); p = clamp((e.clientX - r.left - r.width * 0.2) / (r.width * 0.6), 0, 1); put(); };
  root.addEventListener('pointerdown', (e) => { held = true; move(e); }); root.addEventListener('pointermove', (e) => { if (held || e.pointerType === 'mouse') move(e); }); addEventListener('pointerup', () => { held = false; });
  root.addEventListener('keydown', (e) => { const d = { ArrowRight: 0.05, ArrowLeft: -0.05 }[e.key]; if (d) { e.preventDefault(); p = clamp(p + d, 0, 1); put(); } });
  document.addEventListener('lang', fill); new ResizeObserver(put).observe(root); fill();
})();

/* ---- the copy, made by hand, the way Safari and Firefox need it ---- */
(() => {
  const stage = $('#carry'), pane = $('#carried'), bent = $('.bent', pane), wall = $('.wall', stage), copy = wall.cloneNode(); let off = 0;
  copy.removeAttribute('loading'); copy.className = ''; copy.alt = ''; bent.append(copy);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute'; document.body.append(svg);
  const put = () => {
    const s = stage.getBoundingClientRect(), p = pane.getBoundingClientRect();
    copy.style.cssText = `position:absolute;max-width:none;object-fit:cover;width:${s.width}px;height:${s.height}px;left:${s.left - p.left + off}px;top:${s.top - p.top}px`;
  };
  const build = () => {
    const w = pane.offsetWidth, h = pane.offsetHeight, m = makeMap(w, h, Math.min(82, h / 2 - 1), { edge: 48, thick: 56, gap: 24, index: 1.5 });
    svg.innerHTML = `<filter id="carry-bend" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${m.canvas.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${(2 * m.most).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="moved"/><feGaussianBlur in="moved" stdDeviation="0.4"/></filter>`;
    bent.style.filter = 'url(#carry-bend)'; put();
  };
  loose(pane, stage, put); new ResizeObserver(build).observe(stage);
  knob('#c-off', (v, i) => { off = v; out(i, `${v} px`); put(); });
})();

/* ---- the rest ---- */
tellAll(); copyButtons();
document.addEventListener('lang', () => { tellAll(); out(ior, index(+ior.value)); });
