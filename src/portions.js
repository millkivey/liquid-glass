// Cutting a word into beads is a lot of arithmetic: on a phone a third of a second of it. Done in one
// go, the page would stand still for as long. So these sums are written as generators that stop every
// now and then, and here is what keeps them going.

/** All of it, at once. */
export function run(job) { let r; do r = job.next(); while (!r.done); return r.value; }

let bell = null; const waiting = [];
/** In a moment, after whatever else the page has to do. A timeout would wait at least four milliseconds, a message does not. */
function soon(fn) {
  if (!bell) { bell = new MessageChannel(); bell.port1.onmessage = () => waiting.shift()(); }
  waiting.push(fn); bell.port2.postMessage(0);
}

/**
 * A few milliseconds at a time, with room for the page in between. `yield true` says that something large has just been
 * done: then the page draws its next picture before the job goes on. Returns what calls it off.
 */
export function inPortions(job, ms = 7) {
  let on = true;
  soon(function next() {
    if (!on) return;
    const until = performance.now() + ms; let r; do r = job.next(); while (on && !r.done && !r.value && performance.now() < until);
    if (on && !r.done) { if (r.value && !document.hidden) requestAnimationFrame(() => soon(next)); else soon(next); }
  });
  return () => { on = false; };
}
