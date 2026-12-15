import { Rays } from './rays.js';
import { paint, snippets } from './code.js';
import { $, $$, ru, loose, copyButtons } from './ui.js';

const { glass, config } = window.LiquidGlass;
/* ---- the menu follows the page ---- */
const menu = $('[data-spy]'), links = $$('a', menu), parts = links.map((a) => $(a.hash));
let jump = 0;
menu.addEventListener('click', (e) => { if (e.target.closest('a')) jump = performance.now(); });
function spy() {
  if (performance.now() - jump < 900) return;
  const y = innerHeight * 0.45, at = parts.findLastIndex((p) => p.getBoundingClientRect().top < y), on = links.findIndex((a) => a.classList.contains('active'));
  if (at >= 0 && at !== on) links.forEach((a, i) => a.classList.toggle('active', i === at));
}
addEventListener('scroll', () => requestAnimationFrame(spy), { passive: true }); spy();

/* ---- things that can be picked up ---- */
loose($('#lens'), $('.hero')); loose($('#slab'), $('#bench'));

/* ---- the letters ---- */
// The page opens with the word still in drops; they run together into letters.
const word = $('h1'); word.style.opacity = 0;
Promise.race([Promise.all([document.fonts.ready, $('#heroWall').decode().catch(() => {})]), new Promise((f) => setTimeout(f, 2500))])
  .then(() => new Promise((f) => setTimeout(f, 120))).then(() => { glass.get(word)?.gather?.(); word.style.opacity = ''; });

/* ---- wallpaper ---- */
const wall = $('#heroWall');
async function paper(img, name) {
  const next = new Image(); next.sizes = img.sizes; next.srcset = `img/${name}-1280.webp 1280w, img/${name}.webp 2560w`; next.src = `img/${name}.webp`;
  img.dataset.want = name;
  try { await next.decode(); } catch { /* shown when it arrives */ }
  if (img.dataset.want !== name) return;
  const old = img.cloneNode(); old.removeAttribute('id'); old.className = 'was';
  old.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity .5s';
  img.after(old); img.srcset = next.srcset; img.src = next.src;
  requestAnimationFrame(() => requestAnimationFrame(() => { old.style.opacity = 0; })); setTimeout(() => old.remove(), 560);
}
$('.walls').addEventListener('glass:change', (e) => paper(wall, e.detail.item.dataset.wall));

/* ---- one attribute ---- */
const bar = $('#plain'), attr = $('#attr'), line = $('#line');
attr.addEventListener('change', () => { line.classList.toggle('on', attr.checked); if (attr.checked) bar.setAttribute('data-glass', 'tabs'); else bar.removeAttribute('data-glass'); });
bar.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) $$('a', bar).forEach((b) => b.classList.toggle('active', a === b)); });
document.addEventListener('click', (e) => { if (e.target.closest?.('.bar a')) e.preventDefault(); });
new IntersectionObserver((l, o) => { if (!l[0].isIntersecting) return; o.disconnect(); setTimeout(() => { if (!attr.checked) attr.click(); }, 900); }, { threshold: 0.7 }).observe(bar.parentElement);

/* ---- the room with everything in it ---- */
const room = $('#room'), seek = $('#seek'), play = $('#play');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const show = () => { const s = (seek.value / 100) * 221; $('#t0').textContent = clock(s); $('#t1').textContent = '−' + clock(221 - s); };
seek.step = 0.1; seek.addEventListener('input', show); show();
let playing = 0;
play.addEventListener('click', () => {
  const on = !playing; $('use', play).setAttribute('href', on ? 'img/icons.svg#i-pause' : 'img/icons.svg#i-play'); play.setAttribute('aria-label', on ? 'Pause' : 'Play');
  clearInterval(playing); playing = on ? setInterval(() => { seek.value = (+seek.value + 0.45) % 100; seek.dispatchEvent(new Event('input')); }, 1000) : 0;
});
const panes = () => $$('.card,.bar,.seg', room).map((el) => glass.get(el));
$('#night').addEventListener('change', (e) => { room.classList.toggle('dark', e.target.checked); paper($('.wall', room), e.target.checked ? 'koi' : 'blossom'); panes().forEach((g) => g.refresh()); });
$('#frost').addEventListener('change', (e) => { room.style.setProperty('--glass-blur', e.target.checked ? 7 : ''); panes().forEach((g) => g.refresh()); });
$('#slow').addEventListener('change', (e) => { config.speed = e.target.checked ? 0.16 : 1; });

/* ---- settings ---- */
const knobs = $('#knobs'), slab = $('#slab'), result = $('#result code');
const start = { depth: 24, bezel: 21, ior: 1.5, profile: 'soft', blur: 0, rainbow: 0, zoom: 1, light: 0 };      // what the library begins with
const state = { depth: 46, bezel: 44, ior: 1.5, profile: 'soft', blur: 0, rainbow: 1.5, zoom: 1, light: 340 };
const units = { depth: 'px', bezel: 'px', blur: 'px', rainbow: 'px', light: '°' };
glass(slab, { type: 'panel', gap: 22, shine: 0.9, glow: 0.3, side: 0.2, back: 0.8, saturate: 1.1, shade: 0.26, ...state });
let due = 0;
function turn(name, value) {
  state[name] = value;
  if (!due) due = requestAnimationFrame(() => { due = 0; glass(slab, state); });
  tell();
}
function tell() {
  for (const i of $$('input', knobs)) { const v = +i.value; i.closest('.knob').querySelector('output').textContent = i.name === 'zoom' ? `×${v.toFixed(2)}` : `${v} ${units[i.name]}`.replace(' °', '°'); }
  const css = Object.entries(state).filter(([k, v]) => start[k] !== v).map(([k, v]) => `--glass-${k}: ${v}`).join('; ');
  result.innerHTML = paint(`<div data-glass style="${css}">…</div>`, 'html');
}
knobs.addEventListener('input', (e) => { if (e.target.name) turn(e.target.name, +e.target.value); });
knobs.addEventListener('glass:change', (e) => { const k = e.target.dataset.set, v = e.detail.item.value; turn(k, k === 'ior' ? +v : v); });
tell();

/* ---- the drawing ---- */
new Rays($('#rays'), { photo: 'img/fields-1280.webp' });

/* ---- code ---- */
const out = $('#snippet code'), how = $('#how');
let shown = 'html';
const tellHow = () => { const [lang, text] = snippets(ru())[shown]; out.innerHTML = paint(text, lang); };
how.addEventListener('glass:change', (e) => { shown = e.detail.item.value; tellHow(); });
document.addEventListener('lang', tellHow); tellHow();
copyButtons();
