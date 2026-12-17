import { Rays } from './rays.js';
import { paint, snippets } from './code.js';
import { $, $$, ru, loose, copyButtons } from './ui.js';
import { player } from './player.js';
import { Hand, calm, quiet, soon, watch } from './alive.js';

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
addEventListener('load', () => { if (glass.get($('#lens'))?.way === 'live') $('#lens').style.zIndex = 1; });      // glass over glass; a copy of the wallpaper would hide what is written there
if (config.engine === 'live') {
  // Chromium hands a bare film to a layer of the screen itself, only to take it back when glass comes over it. Each change is a stumble.
  $$('video.wall').forEach((v) => { v.style.filter = 'brightness(1)'; });
}

/* ---- scenes: the glass forms when the reader arrives, and a hand shows what it can do until somebody takes over ---- */
function scene(stage, names, show) {
  if (calm.matches) return;
  const list = () => names.flatMap((n) => $$(n, stage)).map((el) => glass.get(el)), hand = new Hand(stage);
  stage.classList.add('dormant');
  watch(stage, (here) => {
    hand.stop();
    if (!here) { list().forEach((g) => g.hide(true)); return; }
    list().forEach((g) => g.hide(true)); stage.classList.remove('dormant'); list().forEach((g) => g.show());
    if (show) hand.play(show);
  });
}

/* ---- the letters ---- */
// The page opens with the word still in drops; they run together into letters, and then something sweeps through them.
const hero = $('.hero'), word = $('h1'), finger = new Hand(hero);
const sweep = async (hand) => {
  const two = word.offsetHeight > parseFloat(getComputedStyle(word).fontSize) * 1.9, off = () => hand.to([hero, 0, 1], 1, document.body);
  hand.put([word, 1, 0.62]);
  if (two) { await hand.to([word, 0.06, 0.5], 900, word); await hand.to([word, 0.95, 0.82], 900, word); } else await hand.to([word, 0.03, 0.56], 1150, word);
  await off();
};
// Safari shows what a canvas got a picture later than everything else, so the word is let in only when its drops are there.
const gather = (el) => { el.style.opacity = 0; glass.get(el)?.gather?.(); requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = ''; })); };
word.style.opacity = 0;
Promise.race([Promise.all([document.fonts.ready, $('#heroWall').decode().catch(() => {})]), new Promise((f) => setTimeout(f, 2500))])
  .then(() => new Promise((f) => setTimeout(f, 120))).then(() => {
    gather(word);
    if (!calm.matches) { const foot = $$('.walls,.ear').map((el) => glass.get(el)); foot.forEach((g) => g.hide(true)); setTimeout(() => foot.forEach((g) => g.show()), 1250); }
    if (!calm.matches) watch(hero, (here) => { if (here) finger.play(async (hand) => { await hand.wait(4800); if (!word.matches(':hover')) await sweep(hand); }); else finger.stop(); }, 0.6);
  });

/* ---- wallpaper ---- */
// Unpacking such a photo takes as long as ten pictures of an animation, so nothing is shown before it is ready, and that
// begins while the button is still being pressed. Every photo is an element of its own and stays one: with a new address
// in the same <img>, or with a copy of the old one, the browser would have to unpack it all over again.
function album(stage, pane) {
  let wall = $('.wall', stage), wanted = wall, covered; const all = new Map([[stage.dataset.wall, wall]]);
  const photo = (name) => {
    let img = all.get(name);
    if (!img) { all.set(name, img = new Image()); img.alt = ''; img.fetchPriority = 'low'; img.sizes = wall.sizes; img.srcset = `img/${name}-1280.webp 1280w, img/${name}.webp 2560w`; img.src = `img/${name}.webp`; }
    return img;
  };
  // The browser keeps what it has unpacked for a quarter of a second only.
  const unpack = (img) => (img.ready ||= (glass.get(pane)?.ahead?.(img) || img.decode().catch(() => {})).then(() => { setTimeout(() => { img.ready = null; }, 200); }));
  return {
    photo, unpack, get wall() { return wall; },
    async show(name) {
      const img = wanted = photo(name);
      if (img !== wall && img.isConnected) await covered;                        // it is still lying at the bottom, under the one that has just come
      if (wanted === img) await unpack(img);
      if (wanted !== img || wall === img) return;
      const under = $$(':scope > :is(.wall,.was)', stage);                     // not the copies that lie in the glass in Safari and Firefox
      wall.className = 'was'; img.className = 'wall'; wall = img; stage.dataset.wall = name;
      under.at(-1).after(img);
      covered = img.animate({ opacity: [0, 1] }, { duration: 500, easing: 'ease' }).finished.then(() => under.forEach((e) => e.remove()));
    },
  };
}
const papers = album(hero, word), walls = $('.walls');
const near = (e) => { const b = e.target.closest('button'); return b && papers.photo(b.dataset.wall); };
walls.addEventListener('pointerover', near);                                     // it may have to be fetched first
walls.addEventListener('pointerdown', (e) => { const img = near(e); if (img && img !== papers.wall) papers.unpack(img); });
walls.addEventListener('glass:change', (e) => papers.show(e.detail.item.dataset.wall));

/* ---- the pond: the drop is carried along the bar ---- */
document.addEventListener('click', (e) => { if (e.target.closest?.('.bar a')) e.preventDefault(); });
soon(() => scene($('.pond'), ['.bar'], async (hand) => {
  const tabs = $$('.bar a', $('.pond')), carry = async (from, over, to) => {
    hand.down(tabs[from]); await hand.wait(280); await hand.to(tabs[over], 1250); await hand.wait(160); await hand.to(tabs[to], 850); await hand.wait(90); hand.up();
  };
  await hand.wait(1000);
  if (!tabs[0].matches('.active')) { await hand.tap(tabs[0]); await hand.wait(1100); }
  for (;;) { await carry(0, 3, 1); await hand.wait(3600); await carry(1, 3, 2); await hand.wait(3000); await hand.tap(tabs[0]); await hand.wait(3600); }
}));

/* ---- a button that turns into a menu ---- */
const app = $('#app'), dots = $('#dots'), loupe = $('#loupe'), does = (name) => $(`[data-do=${name}]`, dots), tick = (name, on) => does(name).setAttribute('aria-checked', on);
const views = album(app, loupe), order = ['parasols', 'tiles', 'pool', 'houses'], slowly = $('#slow');
const following = () => order[(order.indexOf(app.dataset.wall) + 1) % order.length];
const pace = (on) => { config.speed = on ? 0.16 : 1; if (slowly.checked !== on) slowly.checked = on; tick('slow', on); };
dots.addEventListener('glass:open', () => views.photo(following()));            // it may have to be fetched first
dots.addEventListener('click', (e) => {
  const what = e.target.closest('[data-do]')?.dataset.do;
  if (what === 'photo') views.show(following());
  else if (what === 'slow') pace(config.speed === 1);
  else if (what === 'dark') { const on = app.classList.toggle('dark'); tick('dark', on); [dots, loupe].forEach((el) => glass.get(el).refresh()); }
});
soon(() => scene(app, ['.more', '.bar'], async (hand) => {
  const key = dots.firstElementChild, tabs = $$('a', loupe);
  // Pressed, and without letting go on to an item
  const choose = async (name, late) => { hand.down(key); await hand.wait(late); await hand.to(does(name), 560); await hand.wait(240); hand.up(); };
  const carry = async (from, to) => { hand.down(tabs[from]); await hand.wait(260); await hand.to(tabs[to], 1150); await hand.wait(140); hand.up(); };
  await hand.wait(900);
  for (;;) {
    await choose('dark', 620); await hand.wait(2000);
    await carry(tabs.findIndex((a) => a.matches('.active')), 2); await hand.wait(1800);
    await choose('photo', 620); await hand.wait(2600);
    await choose('dark', 620); await hand.wait(2000);
    await carry(2, 0); await hand.wait(2600);
  }
}));

/* ---- one attribute: it is typed, and the bar is glass ---- */
const bar = $('#plain'), attr = $('#attr'), typed = $('#typed'), caret = $('#caret'), TEXT = ' data-glass="tabs"';
let typing = 0;
const pause = (ms) => new Promise((f) => setTimeout(f, ms));
async function write(on) {
  const id = ++typing, mine = () => id === typing, set = (n) => { typed.textContent = TEXT.slice(0, n); };
  caret.classList.add('on');
  if (!on) bar.removeAttribute('data-glass');
  if (calm.matches) set(on ? TEXT.length : 0);
  while (mine() && typed.textContent.length !== (on ? TEXT.length : 0)) {
    const n = typed.textContent.length + (on ? 1 : -1); set(n);
    await pause(on ? (' ="'.includes(TEXT[n - 1]) ? 75 : 50) : 16);
  }
  if (!mine()) return;
  if (on) {
    await pause(220); if (!mine()) return;
    bar.style.setProperty('--glass-tint', 'rgb(250,251,253)'); bar.dataset.glass = 'tabs';      // first still white, then the white drains away
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.removeProperty('--glass-tint'); glass.get(bar)?.refresh(); }));
  }
  caret.classList.remove('on');
}
attr.addEventListener('change', () => write(attr.checked));
bar.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) $$('a', bar).forEach((b) => b.classList.toggle('active', a === b)); });
watch(bar.parentElement, (here) => { if (here && !typing) { caret.classList.add('on'); setTimeout(() => { if (!typing) attr.click(); }, 800); } }, 0.75);

/* ---- the film ---- */
soon(() => player($('#film')));

/* ---- the room with everything in it, by day and by night ---- */
const room = $('#room'), day = $('#day'), dusk = $('#dusk'), night = $('#night'), lamp = $('#lamp');
const panes = () => $$('.card,.seg', room).map((el) => glass.get(el));
let sunset = 0, toured = false;
night.addEventListener('change', () => {
  const on = night.checked; room.classList.toggle('dark', on); room.dataset.glassSource = on ? '#dusk' : '#day';
  clearTimeout(sunset); (on ? dusk : day).want(true); sunset = setTimeout(() => (on ? day : dusk).want(false), 700);      // the other one rests once it cannot be seen
  panes().forEach((g) => g.refresh());
});
$('#frost').addEventListener('change', (e) => { room.style.setProperty('--glass-blur', e.target.checked ? 9 : ''); panes().forEach((g) => g.refresh()); });
lamp.addEventListener('input', () => { day.style.filter = dusk.style.filter = `brightness(${(+lamp.value).toFixed(3)})`; });
slowly.addEventListener('change', () => pace(slowly.checked));
soon(() => scene(room, ['.seg', '.card'], async (hand) => {
  if (toured) return; toured = true;
  await hand.wait(1100); await hand.tap($$('.seg button', room)[2]);
  await hand.wait(1000); await hand.tap(night, night.parentElement);
  await hand.wait(1100); hand.down(lamp); await hand.wait(180); await hand.slide(lamp, 0.5, 800); await hand.wait(60); await hand.slide(lamp, 1, 640); hand.up();
}));

/* ---- the end: the word comes together once more ---- */
// Letters take a moment to make, and that moment is not to fall into somebody's scrolling. So they are made while the
// first word lies still, or, for a reader in a hurry, shortly before they are needed.
const last = $('#last'), ready = () => { if (!last.dataset.glass) { last.style.opacity = 0; last.dataset.glass = 'text'; } };
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); ready(); } }, { rootMargin: '60% 0px' }).observe(last);
soon(() => setTimeout(() => quiet(ready), 3200));
// The same goes for pictures: the browser gets them ready to be shown while nothing moves.
const line = navigator.connection;
if (!line?.saveData) soon(() => setTimeout(() => quiet(() => {
  $$('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
  if (!/[23]g/.test(line?.effectiveType)) $$('[data-wall]', walls).forEach((b) => papers.photo(b.dataset.wall));
  papers.wall.animate({ opacity: [1, 0.99, 1] }, 90);                                   // nobody sees it, but after that the graphics card knows how to fade a picture
}), 2400));
watch($('#end'), (here) => { if (here) gather(last); else last.style.opacity = 0; }, 0.45);

/* ---- settings ---- */
const knobs = $('#knobs'), slab = $('#slab'), result = $('#result code');
const start = { depth: 24, bezel: 21, ior: 1.5, profile: 'soft', blur: 1, rainbow: 0, zoom: 1, light: 0 };      // what the library begins with
const state = { depth: 46, bezel: 44, ior: 1.5, profile: 'soft', blur: 0, rainbow: 1.5, zoom: 1, light: 340 };
const units = { depth: 'px', bezel: 'px', blur: 'px', rainbow: 'px', light: '°' };
const cast = () => glass(slab, { type: 'panel', gap: 22, shine: 0.9, glow: 0.3, side: 0.2, back: 0.8, saturate: 1.1, shade: 0.26, ...state });
soon(cast);
let due = 0;
function turn(name, value) {
  state[name] = value;
  if (!due) due = requestAnimationFrame(() => { due = 0; cast(); });
  tell();
}
function tell() {
  for (const i of $$('input', knobs)) { const v = +i.value; i.closest('.knob').querySelector('output').textContent = i.name === 'zoom' ? `×${v.toFixed(2)}` : `${v} ${units[i.name]}`.replace(' °', '°'); }
  const css = Object.entries(state).filter(([k, v]) => start[k] !== v).map(([k, v]) => `--glass-${k}: ${v}`).join('; ');
  result.innerHTML = paint(`<div data-glass style="${css}">…</div>`, 'html').replace(/--glass-[^;"]+;?/g, '<span class="w">$&</span>');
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

if (/[?&]fps\b/.test(location.search)) import('./meter.js').then((m) => m.meter());
