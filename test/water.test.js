// The drop's movement, without a browser: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Water } from '../src/water.js';

const SPEED = 16.6, close = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what || 'value'}: ${a} is not ${b} ± ${eps}`);

/** Carries a drop by hand: at(t) is where the hand is after t seconds. Returns every box on the way. */
function carry(at, seconds, fps = 60, stretch = 1) {
  const w = new Water(), out = []; w.jump(...at(0));
  for (let i = 1; i <= seconds * fps; i++) { w.aim(...at(i / fps), true); w.step(1 / fps, SPEED, stretch); out.push(w.box(100, 100)); }
  return out;
}

test('a drop that speeds up gets long and flat, one that brakes gets short and tall', () => {
  const run = carry((t) => [Math.min(t, 0.3) * 900, 0], 1), start = run[10], after = run[26];
  assert.ok(start.w > 110 && start.h < 85, `speeding up: ${start.w} x ${start.h}`);
  assert.ok(after.w < 90 && after.h > 108, `braking: ${after.w} x ${after.h}`);
});

test('it never gets longer than a quarter, however hard it is pulled', () => {
  for (const speed of [500, 2000, 9000]) assert.ok(Math.max(...carry((t) => [t * speed, 0], 0.5).map((b) => b.w)) < 125);
});

test('at an even pace it is round again, however fast it goes', () => {
  for (const speed of [300, 1500]) { const b = carry((t) => [t * speed, 0], 2).at(-1); close(b.w, 100, 0.5, 'width'); close(b.h, 100, 0.5, 'height'); }
});

test('carried, it stays under the hand', () => {
  carry((t) => [t * 600, 0], 1).forEach((b, i) => close(b.x, (i + 1) * 10, 14, `middle in frame ${i}`));
});

test('it comes to rest where it should be, round and still', () => {
  const w = new Water(); w.jump(0, 0); w.aim(250, 40);
  let n = 0; while (!w.still() && n++ < 600) w.step(1 / 60, SPEED);
  assert.ok(n < 90, `${n} frames`); const b = w.box(100, 60);
  close(b.x, 250, 0.2); close(b.y, 40, 0.2); close(b.w, 100, 0.5); close(b.h, 60, 0.5);
});

test('up and down it behaves as it does sideways', () => {
  const a = carry((t) => [Math.min(t, 0.3) * 900, 0], 0.6), b = carry((t) => [0, Math.min(t, 0.3) * 900], 0.6);
  a.forEach((p, i) => { close(p.w, b[i].h, 0.01); close(p.h, b[i].w, 0.01); close(p.x, b[i].y, 0.01); });
});

test('a thrown drop flies on and comes back', () => {
  const w = new Water(); w.jump(0, 0);
  for (let i = 1; i <= 8; i++) { w.aim(i * 20, 0, true); w.step(1 / 60, SPEED); }
  w.aim(160, 0); let far = 0; for (let i = 0; i < 90; i++) { w.step(1 / 60, SPEED); far = Math.max(far, w.x.x); }
  assert.ok(far > 165 && far < 220, `${far}`); close(w.x.x, 160, 0.2);
});

test('the screen may be slow or fast, the drop does the same', () => {
  const at = (t) => [Math.min(t, 0.3) * 900, 0], a = carry(at, 1, 60), b = carry(at, 1, 120);
  a.forEach((p, i) => { const q = b[i * 2 + 1]; close(p.w, q.w, 4, `width in frame ${i}`); close(p.h, q.h, 6, `height in frame ${i}`); });
});

test('a wide drop gives as many px as a small one', () => {
  const w = new Water(); w.jump(0, 0); for (let i = 1; i <= 9; i++) { w.aim(i * 15, 0, true); w.step(1 / 60, SPEED); }
  const small = w.box(130, 60).w - 130, wide = w.box(400, 60).w - 400;
  assert.ok(small > 15); close(wide, small, 1e-9);
});

test('without stretch it is a stone', () => {
  for (const b of carry((t) => [Math.min(t, 0.3) * 900, 0], 0.6, 60, 0)) { close(b.w, 100, 1e-9); close(b.h, 100, 1e-9); }
});
