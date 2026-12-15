// Clear glass, for things that float over photos and video. No colour of its own: a thick lens, a hair of
// light round the rim, and whatever is behind it, a little soft and a little brighter. A button made of it
// swells under a finger and lights up from the spot that was touched.
import { Pane } from './pane.js';
import { Button } from './button.js';

export class Clear extends Button {
  constructor(el, options = {}) {
    super(el, options);
    el.classList.add('lg-clear');
  }
  /** Only what can be pressed behaves like a button; around other things it is just glass. */
  get quiet() { return !this.el.matches('button,a,label,summary,[role=button],[tabindex]'); }

  thin([r, g, b, a]) { return `rgba(${r},${g},${b},${Math.min(a, 0.06)})`; }
  paint() { this.solid = false; Pane.prototype.paint.call(this); }
  looks() {
    const s = Math.min(this.pane.offsetWidth, this.pane.offsetHeight) || 60;
    return { profile: 'soft', bezel: s * 0.3, depth: s * 0.5, gap: s * 0.16, blur: s * 0.026, saturate: 1.3, rainbow: 0.7, shine: 0.46, side: 0.5, back: 1, light: 325, rim: 0.8, shade: 0.12, glow: 0 };
  }
  destroy() { this.el.classList.remove('lg-clear'); super.destroy(); }
}
