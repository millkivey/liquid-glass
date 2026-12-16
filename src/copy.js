// Copies of parts of the page. A copy is only a picture: no ids, no focus, no events.
// Styles are copied as computed, so it looks right wherever it is put, even when the
// page styles things by id or by where they stand.

import { make, rgba } from './base.js';
import { SPILL } from './print.js';

const KEEP = `display position top right bottom left float box-sizing width height min-width min-height max-width max-height aspect-ratio
margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left
border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style
border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius
flex-direction flex-wrap flex-grow flex-shrink flex-basis order align-items align-self align-content justify-content justify-items justify-self row-gap column-gap
grid-template-columns grid-template-rows grid-auto-flow grid-column-start grid-column-end grid-row-start grid-row-end column-count
font-family font-size font-weight font-style font-stretch font-variation-settings font-feature-settings line-height letter-spacing word-spacing
text-align text-transform text-decoration-line text-indent text-shadow white-space overflow-x overflow-y text-overflow vertical-align direction writing-mode
transform transform-origin translate rotate scale opacity visibility object-fit object-position z-index list-style-type box-shadow filter mix-blend-mode clip-path
background-image background-size background-position background-repeat background-clip background-origin mask-image mask-size mask-position mask-repeat
stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset fill-opacity stroke-opacity fill-rule`.split(/\s+/);
const COLOURS = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'fill', 'stroke'];
const DROP = new Set(['id', 'name', 'role', 'tabindex', 'for', 'href', 'autofocus', 'autoplay']);

/** Writes `from`'s computed look into `to`. `ink`, if given, is a colour that gives way to the parent's. */
function print(from, to, ink) {
  const cs = getComputedStyle(from), s = to.style;
  if (!s) return;
  for (const p of KEEP) { const v = cs.getPropertyValue(p); if (v) s.setProperty(p, v); }
  // Whoever hides or shows the glass does the same to the copy in it, so only what differs from the parent is written down.
  if (cs.visibility === (from.parentElement ? getComputedStyle(from.parentElement).visibility : 'visible')) s.removeProperty('visibility');
  for (const p of COLOURS) {
    const v = cs.getPropertyValue(p);
    if (v) s.setProperty(p, v === ink ? (p === 'color' ? 'inherit' : 'currentColor') : v);
  }
  s.setProperty('transition', 'none'); s.setProperty('animation', 'none');
}
const strip = (el) => { for (const a of [...el.attributes]) if ((DROP.has(a.name) && !(a.name === 'href' && el instanceof SVGElement)) || /^(aria-|data-|on)/.test(a.name)) el.removeAttribute(a.name); };
const family = (el) => [el, ...el.querySelectorAll('*')];
const painted = (el) => { const cs = getComputedStyle(el); return cs.backgroundImage !== 'none' || rgba(cs.backgroundColor)[3] > 0; };

/** items: [{ el, x, y, w, h }] -> one layer with every item printed in its place, all in one colour. */
export function inkOf(items) {
  const layer = make('lg-ink'); layer.setAttribute('aria-hidden', 'true'); layer.inert = true;
  for (const it of items) {
    const copy = it.el.cloneNode(true), from = family(it.el), to = family(copy), ink = getComputedStyle(it.el).color;
    const own = new Set();                                                 // a badge or a round picture stands on a colour of its own and keeps it
    from.forEach((el, i) => { if (i && (own.has(el.parentElement) || painted(el))) own.add(el); print(el, to[i], own.has(el) ? null : ink); strip(to[i]); });
    Object.assign(copy.style, {
      position: 'absolute', left: it.x + SPILL + 'px', top: it.y + SPILL + 'px', right: 'auto', bottom: 'auto', width: it.w + 'px', height: it.h + 'px', boxSizing: 'border-box',
      margin: 0, transform: 'none', background: 'none', boxShadow: 'none', borderColor: 'transparent', color: 'inherit', clipPath: 'none', maxWidth: 'none', minWidth: 0,
    });
    layer.appendChild(copy);
  }
  return layer;
}

/** A still copy of a part of the page. Glass inside it is left out: it would only show a copy of a copy. */
export function pageOf(source) {
  const copy = source.cloneNode(true), from = family(source), to = family(copy), all = from.length <= 700, films = [];
  from.forEach((el, i) => {
    const c = to[i], tag = c.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') { c.remove(); return; }
    if (!c.isConnected && i && !copy.contains(c)) return;                  // already thrown out with its parent
    if (i && (el.hasAttribute('data-glass') || el.classList.contains('lg-host'))) { c.replaceChildren(); c.removeAttribute('class'); print(el, c); c.style.visibility = 'hidden'; strip(c); return; }
    if (all || !i) print(el, c);
    if (!i && getComputedStyle(el).visibility !== 'visible') c.style.visibility = 'hidden';      // the copy is going to stand somewhere else
    if (!i && el.getAnimations?.().length) c.style.opacity = 1;                                  // it is just fading in
    strip(c);
    if (tag === 'CANVAS') { try { c.getContext('2d').drawImage(el, 0, 0); } catch { /* tainted or webgl */ } }
    if (tag === 'VIDEO') { const still = make('lg-film', null, 'canvas'); still.style.cssText = c.style.cssText; c.replaceWith(still); films.push(el); }
  });
  copy.setAttribute('aria-hidden', 'true'); copy.inert = true;
  return { copy, films };
}
