import { Pane, defaults } from './pane.js';
import { Tabs } from './tabs.js';
import { Switch, Slider } from './controls.js';
import { Scrubber } from './scrubber.js';
import { Button } from './button.js';
import { Clear } from './clear.js';
import { Liquid } from './liquid.js';
import { config } from './base.js';

const kinds = { panel: Pane, tabs: Tabs, switch: Switch, slider: Slider, scrubber: Scrubber, button: Button, clear: Clear, text: Liquid };
const made = new WeakMap();

/**
 * glass('.card')                        a pane behind every match
 * glass(nav, { type: 'tabs' })          a bar with a drop that moves
 * glass(el, { blur: 8 })                called again: changes what is already there
 *
 * Returns the controller, or an array of them when several elements match.
 */
export function glass(target, options = {}) {
  if (typeof document === 'undefined') return null;
  const list = typeof target === 'string' ? [...document.querySelectorAll(target)] : target instanceof Element ? [target] : [...(target || [])];
  const out = list.map((el) => {
    const { type = el.dataset.glass || 'panel', ...o } = options, old = glass.get(el);
    if (old) return old.set(o);
    const Kind = kinds[type];
    if (!Kind) throw new Error(`liquid-glass: unknown type "${type}"`);
    const it = new Kind(el, o);
    made.set(el, it);
    return it;
  });
  return list.length === 1 ? out[0] : out;
}

/** The controller of an element, if it has one. */
glass.get = (el) => { const it = made.get(el); return it && !it.dead ? it : null; };

/** Takes the glass off and leaves the element as it was. */
glass.remove = (el) => { glass.get(el)?.destroy(); made.delete(el); };

const all = (n) => (n.nodeType === 1 ? [n, ...n.querySelectorAll('[data-glass]')].filter((e) => !e.closest('.lg-space,.lg-bent')) : []);

/** Turns every [data-glass] on the page into glass, now and whenever the attribute comes, goes or changes. */
export function auto(root = document) {
  const add = (e) => { if (e.hasAttribute('data-glass') && !glass.get(e)) glass(e); };
  const drop = (e) => { if (made.has(e) && !e.isConnected) glass.remove(e); };
  const top = root === document ? document.documentElement : root;
  all(top).forEach(add);
  const seen = new MutationObserver((list) => list.forEach((m) => {
    if (m.type === 'attributes') {
      const e = m.target;
      if (m.oldValue === e.getAttribute('data-glass')) return;
      if (made.has(e)) glass.remove(e);
      if (!e.closest('.lg-space,.lg-bent')) add(e);
      return;
    }
    m.removedNodes.forEach((n) => all(n).forEach(drop)); m.addedNodes.forEach((n) => all(n).forEach(add));
  }));
  seen.observe(top, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-glass'], attributeOldValue: true });
  return () => seen.disconnect();
}

export { config, defaults };
