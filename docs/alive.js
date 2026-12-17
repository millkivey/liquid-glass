// What moves on this page by itself: pictures that are alive, and a hand that shows what can be done here.
import { $, $$ } from './ui.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const idle = window.requestIdleCallback || ((f) => setTimeout(f, 120));

/** When the page has settled. */
export const soon = (fn) => { const go = () => idle(() => fn(), { timeout: 900 }); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); };

/** When nothing has been going on for a moment: nobody scrolls, points or types, no hand is at work and no letter flies. */
const flying = () => window.LiquidGlass?.glass.get($('h1'))?.busy;
export function quiet(fn, ms = 800) {
  let t = 0, n = 0; const kinds = ['scroll', 'wheel', 'pointermove', 'pointerdown', 'touchmove', 'keydown'], how = { passive: true, capture: true };
  const go = () => { if (flying()) { t = setTimeout(go, 60); return; } const at = n; idle(() => { if (at === n) { kinds.forEach((k) => removeEventListener(k, again, how)); fn(); } }); };      // something may have begun in the meantime
  const again = () => { n++; clearTimeout(t); t = setTimeout(go, ms); };
  kinds.forEach((k) => addEventListener(k, again, how)); again();
}

// A press in the menu takes the page through thousands of px in a second. Glass that formed and films that started on the
// way would cost the most just where nobody can look at them, so whatever comes into view waits until the page slows down.
const SLOW = 1.5, waiting = new Set();                                          // window heights a second
let top = scrollY, when = 0, fast = false, timer = 0;
const land = () => { fast = false; const all = [...waiting]; waiting.clear(); all.forEach((fn) => fn()); };
addEventListener('scroll', () => {
  const now = performance.now(), dt = now - when, way = Math.abs(scrollY - top);
  when = now; top = scrollY; clearTimeout(timer);
  fast = way / innerHeight > (SLOW * Math.min(100, dt)) / 1000;
  if (fast || waiting.size) timer = setTimeout(land, !fast ? 0 : 'onscrollend' in window ? 600 : 130);
}, { passive: true });
addEventListener('scrollend', () => { clearTimeout(timer); timer = setTimeout(land); });
/** Calls fn at once, or when the page has stopped flying. Asked for again before that, it is still called once. */
export const landed = (fn) => { if (fast) waiting.add(fn); else fn(); };

/** fn(true) once a good part of the element can be seen, fn(false) when nothing of it can. */
export function watch(el, fn, part = 0.55) {
  let on = false, here = false; const come = () => { if (here && !on) fn((on = true)); };
  new IntersectionObserver((list) => {
    const e = list[list.length - 1], seen = e.intersectionRect.height, all = Math.min(e.boundingClientRect.height, innerHeight);
    here = all > 0 && seen >= all * part;
    if (here && !on) landed(come); else if (on && !e.isIntersecting) fn((on = false));
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }).observe(el);
}

/* ---- pictures that are alive: short films without an end ---- */

const kinds = [['webm', 'video/webm; codecs="av01.0.08M.08"', '(min-width: 721px)'], ['mp4', 'video/mp4']];

/** Fetched when the reader comes near, and played only while it can be seen. */
export function alive(video) {
  const path = `video/${video.dataset.loop}`, still = calm.matches || navigator.connection?.saveData, poster = () => { if (!video.poster) video.poster = path + '.webp'; };
  let wanted = !video.hasAttribute('data-wait'), seen = false, ready = false;
  const run = () => { if (ready && seen && wanted) video.play().catch(() => {}); };
  const go = () => { if (still) return; if (ready && seen && wanted) landed(run); else video.pause(); };
  // The first picture of a film takes the browser a tenth of a second, so it is fetched while nothing moves.
  if (!still) soon(() => setTimeout(() => quiet(() => { poster(); if (ready) video.preload = 'auto'; }), 2400));
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect(); poster();
    if (!still) { for (const [end, type, media] of kinds) { const s = document.createElement('source'); s.src = `${path}.${end}`; s.type = type; if (media) s.media = media; video.append(s); } ready = true; go(); }
  }, { rootMargin: '90% 0px' });
  near.observe(video);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(video);
  video.want = (on) => { wanted = on; go(); };
}
$$('video[data-loop]').forEach(alive);

/* ---- the hand ---- */

const STOP = Symbol('stop'), ease = (f) => (f < 0.5 ? 4 * f ** 3 : 1 - (2 - 2 * f) ** 3 / 2);

/** It presses and drags the way a person would, and lets go the moment somebody takes over. */
export class Hand {
  constructor(stage) {
    this.run = 0; this.at = null; this.held = null;
    for (const n of ['pointerdown', 'keydown']) stage.addEventListener(n, (e) => { if (e.isTrusted) this.stop(); }, true);
  }
  /** Somebody else takes over: whatever is being held is put down, and nothing is chosen by that. */
  stop() { this.run++; this.up('pointercancel'); }

  /** A script made of wait, down, to, up, tap and slide. It ends where it is when stop() is called. */
  async play(script) {
    const id = ++this.run, frames = (ms, each) => new Promise((done, no) => {
      const from = performance.now(), next = (now) => { if (this.run !== id) return no(STOP); const f = Math.min(1, Math.max(0, (now - from) / ms)); each(f); if (f < 1) requestAnimationFrame(next); else done(); };
      requestAnimationFrame(next);
    });
    const hand = {
      wait: (ms) => frames(ms, () => {}),
      down: (el) => { this.at = [el]; this.held = el; this.fire('pointerdown', el); },
      to: (el, ms, on = this.held || document.body) => { const a = this.at, b = [el].flat(); return frames(ms, (f) => { const p = this.spot(a), q = this.spot(b), e = ease(f); this.at = f < 1 ? [null, p.x + (q.x - p.x) * e, p.y + (q.y - p.y) * e] : b; this.fire('pointermove', on); }); },
      put: (el) => { this.at = [el].flat(); },
      up: () => this.up(),
      tap: async (el, box = el) => { hand.down(box); await hand.wait(130); this.up(); el.click(); },
      slide: (input, to, ms) => { const from = +input.value; return frames(ms, (f) => { input.value = from + (to - from) * ease(f); input.dispatchEvent(new Event('input', { bubbles: true })); }); },
    };
    try { await script(hand); } catch (e) { if (e !== STOP) throw e; } finally { if (this.run === id) this.up(); }
  }
  up(how = 'pointerup') { const el = this.held; if (!el) return; this.held = null; this.fire(how, el); }

  /** [element, how far across, how far down]; without an element these are px in the window. */
  spot([el, x = 0.5, y = 0.5]) { if (!el) return { x, y }; const r = el.getBoundingClientRect(); return { x: r.left + r.width * x, y: r.top + r.height * y }; }
  fire(type, on) {
    const { x, y } = this.spot(this.at);
    on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7001, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: this.held ? 1 : 0, clientX: x, clientY: y }));
  }
}
