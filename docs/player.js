// A player the way a phone has it: the controls lie on the film as clear glass, melt away while it
// plays, and gather again at a touch. The library only makes the glass; what the keys do is here.
import { $, $$, clamp } from './ui.js';
import { landed, soon } from './alive.js';

const { glass } = window.LiquidGlass, STEP = 5, REST = 2400;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function player(stage) {
  const video = $('video', stage), seek = $('input', stage), [gone, left] = $$('time', stage), key = (n) => $(`[data-do=${n}]`, stage);
  const bar = $('.clock', stage), aside = [...$$('.keys button', stage), $('.corner', stage)], calm = matchMedia('(prefers-reduced-motion: reduce)');
  video.controls = false; stage.classList.add('ready');
  let up = true, outside = false, inView = false, used = false, closed = false, timer = 0, drag = null, want = null, keys = false, wish = !calm.matches;

  /* ---- glass on and off ---- */
  const turn = (list, on, now) => list.forEach((el) => { const g = glass.get(el); if (on) g?.show(now); else g?.hide(now); });
  const show = (now) => { up = true; stage.classList.add('on'); turn(asleep.splice(0), false, true); turn([...aside, bar], true, now); rest(); };
  const hide = (now) => { up = false; clearTimeout(timer); stage.classList.remove('on'); turn([...aside, bar], false, now); };
  const rest = () => { clearTimeout(timer); if (used && up && !drag) timer = setTimeout(() => { if (!video.paused && !(keys && stage.contains(document.activeElement))) hide(); }, outside ? 120 : REST); };

  /* ---- time ---- */
  const length = () => video.duration || +seek.max;
  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const tell = (t = video.currentTime) => { const n = length(); write(gone, clock(t)); write(left, '−' + clock(Math.max(0, n - t))); };
  const go = (t) => { want = clamp(t, 0, length() - 0.04); if (!video.seeking) { video.currentTime = want; want = null; } };       // the next jump waits until the last one is drawn
  video.addEventListener('seeked', () => { if (want !== null) go(want); });
  video.addEventListener('loadedmetadata', () => { seek.max = video.duration; tell(); });
  // The bar moves on with every picture of the film, and not more often: each time, all the glass around it is drawn anew.
  const next = video.requestVideoFrameCallback ? (f) => video.requestVideoFrameCallback(f) : requestAnimationFrame; let round = 0;
  const follow = (n) => { if (n !== round) return; if (!drag && !video.seeking) { seek.value = video.currentTime; tell(); } if (!video.paused) next(() => follow(n)); };
  const state = () => { stage.classList.toggle('still', video.paused); key('play').setAttribute('aria-label', video.paused ? 'Play' : 'Pause'); };
  video.addEventListener('play', () => { state(); follow(++round); rest(); }); video.addEventListener('pause', state); state();
  const run = () => video.play().catch(() => {});

  /* ---- the bar: while it is dragged everything else makes room for the picture ---- */
  seek.addEventListener('input', () => {
    used = true;
    if (drag && !drag.away && Math.abs(drag.x - drag.from) > 5) { drag.away = true; turn(aside, false); }
    go(+seek.value); tell(+seek.value); rest();
  });
  bar.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-glass=scrubber]')) return; drag = { id: e.pointerId, from: e.clientX, x: e.clientX, ran: !video.paused }; video.pause(); clearTimeout(timer); });
  addEventListener('pointermove', (e) => { if (drag?.id === e.pointerId) drag.x = e.clientX; }, { capture: true, passive: true });
  const drop = (e) => { if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (d.away) turn(aside, true); if (d.ran) run(); rest(); };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  /* ---- the keys ---- */
  const spin = (n, deg) => { if (!calm.matches) $('.ring', key(n)).animate([{ rotate: '0deg' }, { rotate: deg + 'deg', easing: 'cubic-bezier(.3,0,.3,1)', offset: 0.35 }, { rotate: '0deg' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.3,1)' }); };
  const jump = (s) => { go((want ?? video.currentTime) + s); tell(want ?? video.currentTime); };
  const act = {
    play() { if (video.paused) { wish = true; run(); } else { wish = false; video.pause(); } },
    back() { spin('back', -42); jump(-STEP); }, on() { spin('on', 42); jump(STEP); },
    full() { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen().catch(() => {}); },
    pip() { if (document.pictureInPictureElement) document.exitPictureInPicture(); else video.requestPictureInPicture().catch(() => {}); },
  };
  const can = { full: !!document.fullscreenEnabled, pip: !!document.pictureInPictureEnabled };
  for (const n in can) key(n).hidden = !can[n];
  if (!can.full && !can.pip) { aside.pop(); $('.corner', stage).hidden = true; }

  stage.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); used = true;
    if (b) { act[b.dataset.do](); rest(); return; }
    if (e.target.closest('.clock,.corner')) return rest();
    if (up) { closed = true; hide(); } else { closed = false; show(); }
  });
  stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; outside = false; if (!up && !closed) show(); else rest(); }, { passive: true });
  stage.addEventListener('pointerdown', () => { outside = false; }, true);
  stage.addEventListener('pointerleave', (e) => { closed = false; if (e.pointerType === 'mouse') { used = outside = true; rest(); } });      // whoever leaves with the mouse takes the keys along
  addEventListener('keydown', (e) => { keys = true; if (e.key === 'Tab' && inView && !up) show(); rest(); }, true);      // whoever walks through the page with the keyboard keeps the keys in sight
  addEventListener('pointerdown', () => { keys = false; }, true);

  /* ---- it plays while it can be seen, and every time it comes into view the glass gathers anew ---- */
  const come = () => { if (!inView) return; used = closed = false; if (wish) run(); show(); };
  new IntersectionObserver(([e]) => {
    const now = e.intersectionRatio > 0.4;
    if (now === inView) return;
    inView = now;
    if (now) landed(come); else if (document.pictureInPictureElement !== video) video.pause();
  }, { threshold: [0, 0.4, 0.8] }).observe(stage);
  // until then it is gone; one pane after the other, so that nobody has to wait for all of them
  const asleep = calm.matches ? [] : [...aside, bar];
  if (asleep.length) { up = false; stage.classList.remove('on'); (function next() { if (asleep.length) { turn([asleep.shift()], false, true); soon(next); } })(); }
}
