import { Rays } from '../rays.js';
import { paint } from '../code.js';
import { $, $$, ru, clamp, loose, copyButtons } from '../ui.js';

const { glass } = window.LiquidGlass;
const say = (en, rus) => (ru() ? rus : en);
const out = (input, text) => { input.closest('.knob').querySelector('output').textContent = text; };
const still = { blur: 0, saturate: 1, shine: 0, shade: 0 };          // nothing but the bend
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
const height = (t) => ${shape === 'lip' ? '1 + 0.15 * (1 + Math.cos(Math.PI * t))' : '(1 - (1 - t) ** 4) ** 0.25'};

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
  rainbow: () => ['html', `${way === 'turn' ? `<!-- turn: ${say('the same map, but its arrows', 'та же карта, но стрелки')}
     ${say('are turned by 90° and follow the rim', 'повёрнуты на 90° и идут вдоль края')} -->` : `<!-- ${say('the same map again, red bent a little', 'ещё раз та же карта: красный изогнут')}
     ${say('less than green, blue a little more', 'чуть слабее зелёного, синий чуть сильнее')} -->`}
<feDisplacementMap in2="${way}"
  in="${way === 'turn' ? 'bent' : 'SourceGraphic'}"
  scale="${bent(-1)}" … result="a"/>
<feDisplacementMap in2="${way}"
  in="${way === 'turn' ? 'bent' : 'SourceGraphic'}"
  scale="${bent(1)}" … result="b"/>

<!-- ${say('red from a, green from bent, blue from b', 'красный из a, зелёный из bent, синий из b')} -->
<feColorMatrix in="a" values="1 0 0 0 0
  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
…
<feComposite in="red" in2="green"
  operator="arithmetic" k2="1" k3="1"/>`],
  light: () => ['js', `// ${say('n: from the rim to the middle, lamp: to the lamp', 'n: от края к середине, lamp: в сторону лампы')}
const facing = -(n.x * lamp.x + n.y * lamp.y);

// ${say('bright where it faces the lamp, and again', 'ярко там, где край смотрит на лампу,')}
// ${say('where the light leaves on the far side', 'и там, где свет выходит с другой стороны')}
const lit = Math.abs(facing) ** 1.6
  * (facing > 0 ? 1 : ${(back / 100).toFixed(2)});

const line = Math.exp(-(((d - 0.75) / 0.62) ** 2));
const glow = Math.exp(-((d / 2.8) ** 2)) * ${(glow / 100).toFixed(2)};
const white = (line + glow - line * glow) * lit;`],
  spring: () => ['js', `// ${say('its speed, and its speed a moment ago', 'скорость сейчас и скорость мгновение назад')}
const f = 1 - Math.exp(-dt / 0.039);
now += (speed - now) * f;
before += (now - before) * f;

// ${say('only the difference bends it: -1…1', 'форму меняет только разница: -1…1')}
const pull = Math.tanh((now - before) / 107);
wide.to = pull * (pull > 0 ? 0.21 : 0.26);
tall.to = pull * (pull > 0 ? -0.35 : -0.24);

step(wide, dt, 15, 0.9);
step(tall, dt, 15, 0.9);
drop.style.scale = \`\${1 + wide.x} \${1 + tall.x}\`;

// ${say('a spring', 'пружина')}
function step(s, dt, speed, damping) {
  const force = speed * speed * (s.to - s.x);
  s.v += (force - 2 * damping * speed * s.v) * dt;
  s.x += s.v * dt;
}`],
  ink: () => ['js', `const box = roundedBox(x, y, w, h);   // "M… a… z"

// ${say('only what is inside the drop', 'только то, что внутри капли')}
blue.style.clipPath = \`path("\${box}")\`;

// ${say('the same outline inside a big one is a hole', 'тот же контур внутри большого даёт дырку')}
dark.style.clipPath =
  \`path(evenodd, "M0 0H9999V999H0Z\${box}")\`;

// ${say('and the one inside is seen through a lens', 'а тот, что внутри, виден сквозь линзу')}
for (const word of blue.children)
  word.style.scale = 1 + 0.13 * lifted;   // 0…1`],
  form: () => ['js', `// ${say('three springs; the sign starts 0.1 s later', 'три пружины; значок начинает на 0,1 с позже')}
glass.to = size.to = 1;
setTimeout(() => { sign.to = 1; }, 100);

// ${say('every frame', 'каждый кадр')}
bend.scale = most * 2 * glass.x;          // ${say('0: flat, nothing to see', '0: плоское, его не видно')}
key.style.scale = 1 + 0.16 * (1 - size.x);

// ${say('the sign goes through a lens of its own', 'значок идёт через свою собственную линзу')}
const away = 1 - sign.x;
lens.scale = signMost * 2 * away;
blur.stdDeviation = 6 * away ** 1.6;`],
  melt: () => ['js', `// ${say('first shader: every bead adds itself up', 'первый шейдер: каждая бусина прибавляет себя')}
float piece = shareOfTheLetter(p);      // ${say('its own corner', 'свой кусочек')}
float drop  = r - length(p - bead);     // ${say('a round drop', 'круглая капля')}
o.z = exp(K * mix(piece, drop, loose)); // blendFunc(ONE, ONE)

// ${say('second shader: one rim for all of them', 'второй шейдер: один край на всех')}
float d = log(texture(sum, p).z) / K;   // ${say('px to the rim', 'px до края')}`],
  file: () => ['html', whole],
};
const bent = (at) => Math.round((way === 'map' ? glass.get($('#bowPane'))?.lens?.map.scale || 0 : 0) + 2 * bow * at);
let scale = 0, whole = '…', shape = 'soft', way = 'turn', bow = 2.5, back = 80, glow = 45;
const tell = (...names) => names.forEach((n) => { const [lang, text] = code[n](); $(`[data-code=${n}]`).innerHTML = paint(text, lang); });
const tellAll = () => tell(...Object.keys(code));
fetch('minimal.html').then((r) => r.text()).then((t) => { whole = t.trim(); tell('file'); });

/* ---- the edge ---- */
glass($('#edgePane'), { type: 'panel', depth: 48, gap: 22, bezel: 46, ...still }); loose($('#edgePane'), $('#edgePane').parentElement);
knob('#e-bezel', (v, i) => { out(i, `${v} px`); glass($('#edgePane'), { bezel: v }); });
knob('#e-blur', (v, i) => { out(i, `${v} px`); glass($('#edgePane'), { blur: v }); });

/* ---- the slice ---- */
const rays = new Rays($('#rays'), { photo: '../img/fields-1280.webp' });
const names = [[1, 'air', 'воздух'], [1.33, 'water', 'вода'], [1.5, 'glass', 'стекло'], [2.4, 'diamond', 'алмаз']];
const index = (v) => { const n = names.find(([a]) => Math.abs(a - v) < 0.04); return v.toFixed(2) + (n ? `, ${say(n[1], n[2])}` : ''); };
knob('#r-depth', (v, i) => { out(i, `${v} px`); rays.set({ depth: v }); });
knob('#r-bezel', (v, i) => { out(i, `${v} px`); rays.set({ bezel: v }); });
const ior = knob('#r-ior', (v, i) => { out(i, index(v)); rays.set({ ior: v }); });
$('#shape').addEventListener('glass:change', (e) => { shape = e.detail.item.value; rays.set({ profile: shape }); tell('bend'); });

/* ---- the map ---- */
(() => {
  const view = $('#mapView'), stage = $('#mapStage'), pane = $('#mapPane'), over = $('#mapOver'), o = { edge: 62, thick: 70, gap: 30, index: 1.5 };
  let map, at = null, W, H, w, h, r;
  const build = () => {
    W = view.clientWidth; H = view.clientHeight; if (!W) return;
    w = Math.min(380, Math.round(W * 0.74)); h = Math.min(250, Math.round(H * 0.62)); r = Math.min(88, h / 2 - 1);
    Object.assign(pane.style, { width: w + 'px', height: h + 'px', margin: `${-h / 2}px 0 0 ${-w / 2}px`, borderRadius: r + 'px' });
    glass(pane, { type: 'panel', bezel: o.edge, depth: o.thick, gap: o.gap, ...still });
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
const movePane = $('#movePane'), filter = { canvas: false };      // these two steps are about the filter, so Safari and Firefox shall use it as well
glass(movePane, { type: 'panel', bezel: 50, depth: 60, gap: 26, ...still, ...filter }); loose(movePane, movePane.parentElement);
knob('#m-scale', (v, i) => { const { lens } = glass(movePane, { amount: v }); scale = Math.round((lens?.map.scale || 0) * v); out(i, String(scale)); tell('filter'); });

/* ---- the rainbow ---- */
(() => {
  const pane = $('#bowPane');
  const put = () => {
    const { lens } = glass(pane, { type: 'panel', bezel: 44, depth: 46, gap: 20, ...still, saturate: 1.2, rainbow: bow, ...filter });
    // the library always parts them along the rim; across it means bending red a little less and blue a little more
    if (way === 'map') for (const [at, tap] of lens?.taps || []) for (const [k, v] of [['in', lens.fog ? 'page' : 'SourceGraphic'], ['in2', 'map'], ['scale', lens.map.scale + 2 * bow * at]]) tap.setAttribute(k, v);
    tell('rainbow');
  };
  knob('#b-px', (v, i) => { bow = v; out(i, `${v} px`); put(); }); loose(pane, pane.parentElement);
  $('#way').addEventListener('glass:change', (e) => { way = e.detail.item.value; put(); });
})();

/* ---- the lamp ---- */
(() => {
  const stage = $('#lamp'), pane = $('#lightPane'), bulb = $('#bulb'); let angle = 322, held = false, due = 0;
  glass(pane, { type: 'panel', bezel: 34, depth: 40, gap: 18, saturate: 1.2, shine: 1, side: 0.06, rim: 1.2, shade: 0.3, light: angle });
  const put = () => {
    const a = angle * Math.PI / 180, rx = Math.min(pane.offsetWidth / 2 + 96, stage.clientWidth / 2 - 26), ry = Math.min(pane.offsetHeight / 2 + 82, stage.clientHeight / 2 - 26);
    const k = 1 / Math.hypot(Math.sin(a) / rx, Math.cos(a) / ry);                // on the ellipse, at the same angle as the light
    bulb.style.left = stage.clientWidth / 2 + Math.sin(a) * k + 'px'; bulb.style.top = stage.clientHeight / 2 - Math.cos(a) * k + 'px';
    if (!due) due = requestAnimationFrame(() => { due = 0; glass(pane, { light: angle }); });
  };
  knob('#l-back', (v, i) => { back = v; out(i, `${v}%`); glass(pane, { back: v / 100 }); tell('light'); });
  knob('#l-glow', (v, i) => { glow = v; out(i, `${v}%`); glass(pane, { glow: v / 100 }); tell('light'); });
  const turn = (e) => { const b = stage.getBoundingClientRect(); angle = (Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) * 180 / Math.PI + 360) % 360; put(); };
  stage.addEventListener('pointerdown', (e) => { held = true; stage.setPointerCapture(e.pointerId); turn(e); });
  stage.addEventListener('pointermove', (e) => { if (held) turn(e); });
  for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => { held = false; });
  bulb.addEventListener('keydown', (e) => { const d = { ArrowRight: 8, ArrowDown: 8, ArrowLeft: -8, ArrowUp: -8 }[e.key]; if (d) { e.preventDefault(); angle = (angle + d + 360) % 360; put(); } });
  stage.style.touchAction = 'pan-y'; new ResizeObserver(put).observe(stage);
})();

/* ---- the drop, its speed, and its speed a moment ago ---- */
(() => {
  const bar = $('#dropBar'), stage = $('#speeds'), view = $('#arrows'), slow = $('#d-slow');
  const { drop } = glass(bar, { type: 'tabs' }), tick = drop.tick, draw = drop.draw;
  bar.addEventListener('click', (e) => e.preventDefault());
  drop.tick = (dt) => tick.call(drop, dt * (slow.checked ? 0.14 : 1));
  drop.draw = () => { draw.call(drop); paint(); };
  function paint() {
    const k = Math.min(2, devicePixelRatio || 1), W = stage.clientWidth, H = stage.clientHeight; if (!W) return;
    if (view.width !== Math.round(W * k) || view.height !== Math.round(H * k)) { view.width = Math.round(W * k); view.height = Math.round(H * k); }
    const x = view.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H);
    const s = stage.getBoundingClientRect(), b = bar.getBoundingClientRect(), ox = b.left - s.left, under = b.bottom - s.top, wide = W > 760, { m } = drop;
    const cx = ox + bar.clientLeft + m.x.x, way = Math.sign(m.wx) || 1;
    const rows = [[m.v1, 0.36, '#2f74e6', say('speed now', 'скорость сейчас')], [m.v2, 0.66, '#9aa5b3', say('a moment ago', 'мгновение назад')]];
    for (const [v, at, colour, name] of rows) {
      const y = under + (H - under) * at, len = Math.min(150, W * 0.2) * Math.tanh(v / 900) * way, tip = cx + len;
      x.fillStyle = x.strokeStyle = colour; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round';
      if (Math.abs(len) > 12) { x.beginPath(); x.moveTo(cx, y); x.lineTo(tip - 3 * way, y); x.stroke(); x.beginPath(); x.moveTo(tip - 10 * way, y - 9); x.lineTo(tip, y); x.lineTo(tip - 10 * way, y + 9); x.stroke(); }
      x.beginPath(); x.arc(cx, y, 6, 0, 7); x.fill();
      x.fillStyle = '#5c6672'; x.font = `500 ${wide ? 15 : 13}px Inter, sans-serif`; x.textAlign = wide ? 'right' : 'left'; x.textBaseline = 'middle'; x.fillText(name, wide ? ox - 24 : ox + 6, wide ? y : y - 22);
    }
  }
  // until somebody touches it, it shows by itself
  let mine = true, timer = 0; const items = $$('a', bar), order = [2, 0, 3, 1]; let n = 0;
  for (const t of ['pointerdown', 'keydown']) bar.addEventListener(t, () => { mine = false; clearInterval(timer); });
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && mine && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => items[order[n++ % 4]].click(), slow.checked ? 4200 : 2200); }, { threshold: 0.6 }).observe(stage);
  new ResizeObserver(paint).observe(stage); document.addEventListener('lang', () => setTimeout(paint, 60)); document.fonts?.ready.then(paint);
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

/* ---- glass that forms ---- */
(() => {
  const stage = $('#forms'), keys = $$('button', stage).map((k) => glass(k, { type: 'clear' })), slow = $('#f-slow'); let on = true, mine = true, timer = 0;
  for (const k of keys) { k.show(true); const { come } = k, tick = come.tick; come.tick = (dt) => tick.call(come, dt * (slow.checked ? 0.16 : 1)); }
  const turn = () => { on = !on; stage.classList.toggle('on', on); keys.forEach((k) => (on ? k.show() : k.hide())); };
  stage.addEventListener('click', (e) => { mine = false; clearInterval(timer); if (!e.target.closest('button')) turn(); });
  // until somebody touches it, it comes and goes by itself
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting && mine && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(turn, 4600); }, { threshold: 0.6 }).observe(stage);
})();

/* ---- letters, and the beads they are made of ---- */
(() => {
  const stage = $('#soup'), see = $('#beads'), on = $('#m-beads'), g = glass($('#word'), { type: 'text' }), draw = g.draw;
  const xray = () => {
    const k = Math.min(2, devicePixelRatio || 1), W = stage.clientWidth, H = stage.clientHeight, x = see.getContext('2d'); if (!W) return;
    if (see.width !== Math.round(W * k) || see.height !== Math.round(H * k)) { see.width = Math.round(W * k); see.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); if (!on.checked || !g.beads) return;
    const s = stage.getBoundingClientRect(), p = g.pane.getBoundingClientRect(), q = p.width / g.b0.w || 1, X = (v) => p.left - s.left + v * q, Y = (v) => p.top - s.top + v * q;
    x.lineWidth = 1.2; x.strokeStyle = 'rgba(255,255,255,.42)'; x.beginPath();
    for (const b of g.beads.list) if (Math.hypot(b.x - b.hx, b.y - b.hy) > 2) { x.moveTo(X(b.hx), Y(b.hy)); x.lineTo(X(b.x), Y(b.y)); } x.stroke();
    x.fillStyle = '#fff'; for (const b of g.beads.list) { x.beginPath(); x.arc(X(b.hx), Y(b.hy), 2, 0, 7); x.fill(); }
    x.lineWidth = 2; x.strokeStyle = '#fff'; for (const b of g.beads.list) { x.beginPath(); x.arc(X(b.x), Y(b.y), b.r * q, 0, 7); x.stroke(); }
  };
  g.draw = () => { draw.call(g); xray(); };
  on.addEventListener('change', xray); new ResizeObserver(xray).observe(stage);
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
    const w = pane.offsetWidth, h = pane.offsetHeight; if (!w) return;       // a window that is folded away has no size
    const m = makeMap(w, h, Math.min(82, h / 2 - 1), { edge: 48, thick: 56, gap: 24, index: 1.5 });
    svg.innerHTML = `<filter id="carry-bend" x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox" color-interpolation-filters="sRGB"><feImage href="${m.canvas.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${(2 * m.most).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="moved"/><feGaussianBlur in="moved" stdDeviation="0.4"/></filter>`;
    bent.style.filter = 'url(#carry-bend)'; put();
  };
  loose(pane, stage, put); new ResizeObserver(build).observe(stage);
  knob('#c-off', (v, i) => { off = v; out(i, `${v} px`); put(); });
})();

/* ---- the rest ---- */
tellAll(); copyButtons();
document.addEventListener('lang', () => { tellAll(); out(ior, index(+ior.value)); });
