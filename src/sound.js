// What liquid glass sounds like: water. And what is heard of water are the bubbles in it. A bubble sings
// one clean tone, the smaller the higher, climbs while it rises to the surface, and is gone within a few
// hundredths of a second. A drop that falls in pulls one bubble under, and often throws up a droplet that
// falls in after it. A splash is a large bubble with a handful of small ones behind it. So there are no
// recordings in here, no two drops sound quite the same, and nothing hisses or rings.
//
// How high it sings and how soon it fades: M. Minnaert, "On musical air-bubbles and the sounds of running
// water" (1933), and K. van den Doel, "Physically based models for liquid sounds" (2005).
//
// All of it is silent until the page asks for it: config.sound = 0.6.
import { config } from './base.js';
import { atRest, piecesAtRest } from './rest.js';

/** Seconds until a third of a bubble's tone is left. */
export const fade = (hz) => 1 / (0.043 * hz + 0.0014 * hz ** 1.5);
// at: seconds; hz: its tone; jump: how far that climbs at once, in `soon` seconds; loud: its share; side: -1 left, 1 right
const bubble = (at, hz, jump, soon, loud, side = 0) => ({ at, hz, jump, soon, loud, side });

/** The bubbles of a sound. any(a, b) is a number somewhere between a and b, and every time another one. */
export const SOUNDS = {
  // one drop: it comes loose, it comes home, it lands under another tab. First it touches the water, then it pulls a bubble under
  drop: (any) => {
    const all = [bubble(0, any(3400, 4200), 0, 0.01, 0.05), bubble(0.011, any(570, 690), any(0.45, 0.65), 0.012, 1)];
    if (any(0, 1) < 0.65) all.push(bubble(any(0.08, 0.16), any(1500, 2300), any(0.4, 0.8), 0.006, any(0.1, 0.24), any(-0.5, 0.5)));
    return all;
  },
  // the letters are struck and fly apart
  splash: (any) => {
    const all = [bubble(0, any(330, 380), 0.35, 0.03, 1), bubble(any(0.04, 0.065), any(470, 550), 0.35, 0.018, 0.6, any(-0.3, 0)), bubble(any(0.085, 0.12), any(640, 740), 0.4, 0.013, 0.42, any(0, 0.3))];
    for (let i = 0, t = 0.015; i < 9; i++) { t += any(0.018, 0.055); all.push(bubble(t, 950 * any(1, 1.7) ** 2, any(0.4, 0.9), 0.006, any(0.2, 0.5) * 0.9 ** i, any(-0.8, 0.8))); }
    return all;
  },
  // water on its way: one small bubble, and it takes many of them
  trickle: (any) => [bubble(0, 820 * any(1, 1.75) ** 2, any(0.3, 0.8), 0.007, any(0.35, 1) ** 2)],
};

/** Puts bubbles where they can be heard. `to`: what they are poured into; `when`: on the clock of `deck`. Returns how many are under way. */
export function pour(deck, to, list, when, { loud = 1, pitch = 1, pan = 0 } = {}, gone = () => {}) {
  for (const b of list) {
    const at = when + b.at, hz = b.hz * pitch, dies = fade(hz), o = deck.createOscillator(), g = deck.createGain(), p = deck.createStereoPanner?.(), end = p ? g.connect(p) : g;
    o.frequency.setValueAtTime(hz, at); o.frequency.setTargetAtTime(hz * (1 + b.jump), at, b.soon);
    o.detune.setValueAtTime(0, at); o.detune.linearRampToValueAtTime(3000, at + dies * 8);      // the last of its way up
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(b.loud * loud, at + 0.001); g.gain.setTargetAtTime(0, at + 0.001, dies);
    if (p) p.pan.value = Math.max(-1, Math.min(1, pan + b.side));
    o.connect(g); end.connect(to); o.onended = () => { end.disconnect(); gone(); };
    o.start(at); o.stop(at + dies * 8);
  }
  return list.length;
}

const echoes = new Map();
/** A small tiled room around it. Its echo dies away within half a second, the high tones first. This is what one ear hears of it. */
function echo(rate, ear) {
  const key = rate + '/' + ear, n = Math.round(rate * 0.55); let x = echoes.get(key), soft = 0; if (x) return x;
  echoes.set(key, (x = new Float32Array(n)));
  for (let i = Math.round(rate * 0.004); i < n; i++) { const t = i / n; soft += (Math.random() * 2 - 1 - soft) * (0.05 + 0.5 * (1 - t) ** 3); x[i] = soft * Math.exp(-7 * t); }
  for (const [ms, much] of ear ? [[9, 0.5], [17, -0.34], [31, 0.2]] : [[6, 0.5], [21, -0.34], [27, 0.2]]) x[Math.round((ms / 1000) * rate)] += much * 4;
  return x;
}
export function tiles(deck) {
  const rate = deck.sampleRate, b = deck.createBuffer(2, echo(rate, 0).length, rate);
  for (const ear of [0, 1]) b.getChannelData(ear).set(echo(rate, ear));
  return b;
}

/** Everything goes to the ears as it is, and once more by way of the room. Returns where to pour. */
export function room(deck, out, echo = 0.5) {
  const tub = deck.createGain(), walls = deck.createConvolver(), far = deck.createGain();
  walls.buffer = tiles(deck); far.gain.value = echo; tub.connect(out); tub.connect(walls).connect(far).connect(out);
  return tub;
}

/* ---- the loudspeaker ---- */

const USUAL = 48000;                                           // Hz: what nearly every loudspeaker runs at
const TOP = 0.75, LATE = 300, MANY = 48;                       // how loud a page may be at most; after so many ms a sound no longer belongs to what is seen; no more bubbles at a time
let level = 0, deck = null, master = null, tub = null, voices = 0, rest = 0, wired = false; const early = [];

// It may be changed at any time, and what is sounding at that moment follows.
Object.defineProperty(config, 'sound', { enumerable: true, get: () => level, set(v) {
  level = Math.max(0, Math.min(1, +v || 0));
  master?.gain.setTargetAtTime(level * TOP, deck.currentTime, 0.03);
  if (!level || wired || typeof window === 'undefined') return;
  wired = true; for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, wake, { capture: true, passive: true });
  // Opening it takes fifty milliseconds. Chromium allows that before anybody has touched the page, so there it is done while nothing moves.
  if (config.engine === 'live') atRest(() => { if (level) open(true); });
  else { let ear = 0; piecesAtRest(() => { echo(USUAL, ear); return ++ear < 2; }); }      // the others open it at the first tap, and that has enough to do already
} });

const touched = () => navigator.userActivation?.hasBeenActive ?? true;

/** The loudspeaker, once it may be used. `ahead`: only open it. */
function open(ahead) {
  const Deck = window.AudioContext || window.webkitAudioContext;
  if (!deck && Deck && (ahead || touched())) {
    deck = new Deck(); master = deck.createGain(); master.gain.value = level * TOP; master.connect(deck.destination);
    tub = room(deck, master);
  }
  // an open loudspeaker uses up the battery even while there is nothing to be heard
  clearTimeout(rest); if (deck) rest = setTimeout(() => deck.suspend(), 2e4);
  return touched() ? deck : null;
}

/** Browsers keep a page quiet until its reader has tapped, clicked or typed something, and Safari wants to be asked during that very tap. */
function wake() {
  if (!level || !open()) return;
  if (deck.state !== 'running') deck.resume().catch(() => {});
  early.splice(0).forEach(sound);
}

const any = (a, b) => a + (b - a) * Math.random();
function sound({ name, after, asked, ...how }) {
  const go = () => { if (level && voices < MANY && performance.now() - asked < LATE) voices += pour(deck, tub, SOUNDS[name](any), deck.currentTime + after, how, () => { voices--; }); };
  if (deck.state === 'running') go(); else deck.resume().then(go, () => {});      // it has been asleep, that takes a moment
}

/**
 * Plays 'drop', 'splash' or 'trickle', if the page wants any sound. loud: 0..1; pitch: 2 is an octave higher, and so
 * a much smaller drop; pan: -1 left, 1 right; after: in so many seconds.
 */
export function play(name, { loud = 1, pitch = 1, pan = 0, after = 0 } = {}) {
  if (!level || !SOUNDS[name] || document.hidden) return;
  const it = { name, loud, pitch, pan, after, asked: performance.now() };
  if (open()) sound(it); else if (early.push(it) > 6) early.shift();      // the reader's very first tap may not be over yet
}
