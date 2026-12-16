// A film under the glass. Safari and Firefox bend a copy of the page, and a copied <video> would be a second
// film, out of step with the first. So the copy holds a canvas, and every new picture of the film is drawn into it.
const films = new WeakMap();

function open(video) {
  const users = new Set(), all = (shown) => users.forEach((draw) => draw(shown));
  const f = { users, still: null }, frames = 'requestVideoFrameCallback' in video;
  let running = false;
  const next = () => (frames ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step));
  const step = () => { all(frames || video.readyState > 1); if (users.size && (frames || !video.paused)) next(); else running = false; };
  f.run = () => { if (!running && users.size && (frames || !video.paused)) { running = true; next(); } };
  for (const n of ['loadeddata', 'seeked', 'playing', 'resize', 'emptied']) video.addEventListener(n, () => { if (users.size) { all(); f.run(); } });
  // before it starts there is its poster, which a page may also hang up later
  const lend = () => {
    if (!video.poster) return;
    const p = new Image(), there = () => { f.still = p; all(); }; p.src = video.poster;
    p.decode().then(there, () => { if (p.complete && p.naturalWidth) there(); else p.onload = there; });      // unpacked beside the page
  };
  lend(); new MutationObserver(lend).observe(video, { attributes: true, attributeFilter: ['poster'] });
  films.set(video, f);
  return f;
}

/** Calls draw() whenever the film shows another picture, draw(true) if that picture is on the screen for sure. Returns the function that ends it. */
export function follow(video, draw) {
  const f = films.get(video) || open(video);
  f.users.add(draw); f.run();
  return () => f.users.delete(draw);
}

export const PICTURES = { IMG: (e) => [e.naturalWidth, e.naturalHeight], VIDEO: (e) => [e.videoWidth, e.videoHeight], CANVAS: (e) => [e.width, e.height] };

/** Where a picture's own pixels lie inside its box: object-fit and object-position. `as` may lend its size, as a poster does. */
export function fitted(el, w, h, as = el) {
  const [iw, ih] = PICTURES[as.tagName](as); if (!iw || !ih) return null;
  const cs = getComputedStyle(el), fit = cs.objectFit, a = w / iw, b = h / ih;
  let kx = a, ky = b;
  if (fit === 'cover') kx = ky = Math.max(a, b); else if (fit === 'contain') kx = ky = Math.min(a, b); else if (fit === 'none') kx = ky = 1; else if (fit === 'scale-down') kx = ky = Math.min(1, a, b);
  const at = cs.objectPosition.split(' ').map((v, i) => { const n = parseFloat(v); return v.includes('%') ? ((i ? h - ih * ky : w - iw * kx) * n) / 100 : n; });
  return { x: at[0], y: at[1] ?? at[0], w: iw * kx, h: ih * ky };
}

/** What can be seen of a film right now: the film, or its poster. */
export const shownOf = (video) => (video.readyState > 1 ? video : films.get(video)?.still);

/** Draws the film into a canvas, where it would lie if its box were at x, y and w by h large (in canvas px). */
export function shoot(video, pen, x, y, w, h) {
  const what = shownOf(video), at = what && fitted(video, w, h, what);
  if (at) pen.drawImage(what, x + at.x, y + at.y, at.w, at.h);
}
