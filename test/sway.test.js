// How the page sways in glass that is carried about: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sway, reachOf } from '../src/sway.js';

/** Carries it for `on` s at speed v and lets it be. Returns where the middle of the page was in every frame. */
function carried(v, on, much = 1, side = 120, fps = 60, all = 4) {
  const s = new Sway(), out = []; for (let i = 0; i < all * fps; i++) out.push([...s.step(1 / fps, i / fps < on ? v : 0, 0, side, much)]); return { s, out };
}

test('it goes along, runs on when the glass stops, and is calm again', () => {
  const { s, out } = carried(600, 0.4), mid = out.map((a) => a[2]), stop = Math.round(0.4 * 60);
  assert.ok(Math.max(...mid.slice(0, stop)) > 3, 'it goes along'); assert.ok(Math.min(...mid.slice(stop)) < -1, 'and swings back over its place');
  assert.deepEqual(out.at(-1), [0, 0, 0, 0]); assert.ok(s.still());
});

test('the middle comes a moment after what lies further out', () => {
  const { out } = carried(600, 1), top = (k) => out.map((a) => a[k]).indexOf(Math.max(...out.slice(0, 30).map((a) => a[k])));
  assert.ok(top(2) > top(0), `${top(2)} after ${top(0)}`);
});

test('it never gets further than it may, however hard it is pulled', () => {
  for (const v of [300, 2000, 20000]) for (const much of [0.5, 1]) { const most = reachOf(120, much); for (const a of carried(v, 0.5, much).out) assert.ok(Math.hypot(a[2], a[3]) <= most + 1e-6 && Math.hypot(a[0], a[1]) <= most + 1e-6); }
});

test('in a stone nothing sways', () => { for (const a of carried(900, 0.5, 0).out) assert.ok(a.every((v) => Math.abs(v) < 1e-9)); });

test('it looks the same at 60 and at 240 frames a second', () => {
  const a = carried(700, 0.3, 1, 160, 60, 1).out, b = carried(700, 0.3, 1, 160, 240, 1).out;
  for (const i of [6, 12, 24, 40]) assert.ok(Math.abs(a[i][2] - b[i * 4 + 3][2]) < 1.2, `frame ${i}: ${a[i][2]} and ${b[i * 4 + 3][2]}`);
});

test('a small piece sways quicker than a large one, and less', () => {
  const back = (side) => carried(600, 0.4, 1, side, 240).out.findIndex((a, i) => i > 96 && a[2] < 0); assert.ok(back(60) < back(300)); assert.ok(reachOf(60, 1) < reachOf(300, 1));
});
