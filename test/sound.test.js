import test from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, fade, pour, tiles, play } from '../src/sound.js';
import { config } from '../src/base.js';

const any = (a, b) => a + (b - a) * Math.random(), many = (name) => Array.from({ length: 200 }, () => SOUNDS[name](any));
/** Enough of a loudspeaker to be poured into. */
function tank() {
  const heard = [], dial = (o, k) => ({ setValueAtTime: (v, t) => o[k].push([v, t]), setTargetAtTime: (v, t, s) => o[k].push([v, t, s]), linearRampToValueAtTime: (v, t) => o[k].push([v, t]), value: 0 });
  return { heard, currentTime: 0, sampleRate: 8000,
    createOscillator() { const o = { hz: [], cents: [] }; o.frequency = dial(o, 'hz'); o.detune = dial(o, 'cents'); o.connect = (x) => x; o.start = (t) => { o.from = t; }; o.stop = (t) => { o.to = t; heard.push(o); }; return o; },
    createGain() { const g = { level: [] }; g.gain = dial(g, 'level'); g.connect = (x) => x; g.disconnect = () => {}; heard.gains ??= []; heard.gains.push(g); return g; },
    createBuffer: (n, length) => { const ears = Array.from({ length: n }, () => new Float32Array(length)); return { getChannelData: (i) => ears[i], length }; } };
}

test('a small bubble is gone sooner than a large one, and all of them within a moment', () => {
  for (let hz = 300; hz < 6000; hz += 100) assert.ok(fade(hz + 100) < fade(hz));
  assert.ok(fade(350) < 0.06 && fade(350) > 0.02, String(fade(350)));
});

for (const [name, longest] of [['drop', 0.4], ['splash', 1], ['trickle', 0.15]]) {
  test(`${name}: water and nothing else. No deep boom, no hiss, and it does not ring on`, () => {
    for (const list of many(name)) for (const b of list) {
      assert.ok(b.hz >= 250 && b.hz * (1 + b.jump) < 6600, `${b.hz} Hz`); assert.ok(b.jump >= 0 && b.loud > 0 && b.loud <= 1);
      assert.ok(b.at + fade(b.hz) * 8 < longest, `${b.at + fade(b.hz) * 8} s`);
    }
  });
}

test('no two drops sound quite the same', () => {
  const heard = new Set(many('drop').map((l) => l.map((b) => b.hz.toFixed(2)).join())); assert.ok(heard.size > 190);
});

test('every bubble starts and ends in silence, so nothing clicks', () => {
  const deck = tank(), n = pour(deck, {}, SOUNDS.splash(any), 2, { loud: 0.5, pitch: 1.1 });
  assert.equal(n, deck.heard.length); assert.equal(deck.heard.gains.length, n);
  deck.heard.forEach((o, i) => {
    const l = deck.heard.gains[i].level; assert.deepEqual(l[0], [0, o.from]); assert.equal(l.at(-1)[0], 0);
    assert.ok(Math.exp(-(o.to - l.at(-1)[1]) / l.at(-1)[2]) < 1e-3, 'it has died away before it is stopped'); assert.ok(o.from >= 2 && Math.max(...l.map((x) => x[0])) <= 0.5);
  });
});

test('the room around it is small: its echo dies away, and first of all the high tones', () => {
  const b = tiles(tank()), x = b.getChannelData(0), part = (a, z) => { let s = 0, d = 0; for (let i = Math.floor(a * x.length); i < z * x.length - 1; i++) { s += x[i] ** 2; d += (x[i + 1] - x[i]) ** 2; } return [Math.sqrt(s), d / s]; };
  const [early, crisp] = part(0.1, 0.3), [late, dull] = part(0.7, 0.9);
  assert.ok(late < early * 0.06, `${late / early}`); assert.ok(dull < crisp * 0.5);
});

test('a page is silent until it asks for sound, and gets no more than there is', () => {
  assert.equal(config.sound, 0); play('drop');
  for (const [set, get] of [[0.6, 0.6], [7, 1], [-1, 0], ['nonsense', 0], [null, 0]]) { config.sound = set; assert.equal(config.sound, get); }
  assert.ok(Object.keys(config).includes('sound'));
});
