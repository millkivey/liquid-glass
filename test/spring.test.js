import test from 'node:test';
import assert from 'node:assert/strict';
import { Spring, animate, stop } from '../src/spring.js';

// a clock in place of the screen
const queue = []; let now = 0;
globalThis.requestAnimationFrame = (fn) => queue.push(fn);
const frames = (n) => { for (; n > 0 && queue.length; n--) { now += 16; queue.splice(0).forEach((fn) => fn(now)); } };

test('a spring arrives and lies still, whatever the frame rate', () => {
  for (const fps of [30, 60, 240]) {
    const s = new Spring(0); s.to = 100; for (let i = 0; i < fps; i++) s.step(1 / fps, 20, 1);
    assert.ok(Math.abs(s.x - 100) < 0.1 && s.still(), `${fps} fps: ${s.x}`);
  }
});

test('a task runs until it says that it is done', () => {
  let n = 0; animate({ tick: () => ++n < 3 }); frames(50);
  assert.equal(n, 3); assert.equal(queue.length, 0, 'and then nothing is left running');
});

test('a task that asks for more while it is drawn is not forgotten', () => {
  let n = 0, asked = false;
  const task = { tick() { n++; if (!asked) { asked = true; animate(task); return false; } return n < 5; } };      // at rest, and in the same breath told to go on
  animate(task); frames(50);
  assert.equal(n, 5); assert.equal(queue.length, 0);
});

test('a stopped task stays stopped', () => {
  let n = 0; const task = { tick: () => { n++; return true; } };
  animate(task); frames(2); stop(task); frames(50);
  assert.equal(n, 2);
});
