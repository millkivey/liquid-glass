// Safari and Firefox: the knob of a switch or a slider in the hand. What it bends is nothing but the track it runs in, a
// plain shape in one colour or in two. That needs no copy and no filter, see mirror.js: a shader works out where the
// glass looks in every place, and which colour lies there.
import { Shader, HEAD, LENS, QUAD, grid, px } from './shader.js';
import { atRest } from './rest.js';
import { make, pocket, rgba } from './base.js';

const KNOB = [QUAD, `${HEAD}${LENS}uniform Glass g;
uniform vec4 view,bar,base,on; // the canvas, and how fine it is; the track: its middle and half its size; its two colours
uniform vec2 end;          // where the second colour ends, and on which side of that it is
in vec2 p;out vec4 o;
vec4 track(vec2 q){vec2 n;if(rim(q-bar.xy,bar.zw,min(bar.z,bar.w),n)<0.)return vec4(0);return (end.x-q.x)*end.y>0.?on+base*(1.-on.a):base;}
// Along the rim the track is drawn out into a thread. So every pixel looks in eight places, a little further apart than it is wide
const vec2 at[8]=vec2[8](vec2(1,-3),vec2(-1,3),vec2(5,1),vec2(-3,-5),vec2(-5,5),vec2(-7,-1),vec2(3,7),vec2(7,-7));
void main(){
  vec4 c=vec4(0);vec2 to,aside;for(int i=0;i<8;i++)if(through(g,p+at[i]/(8.*view.z),to,aside)>0.)c+=track(to);
  o=c/8.;
}`];

const MOST = pocket ? 1 : 3;      // so many knobs can be in the hand, or on their way home, at the same time
const idle = [];
let able = typeof WebGL2RenderingContext !== 'undefined', made = 0;

class Sheet extends Shader {
  constructor() {
    const el = make('lg-groove'), c = make('', el, 'canvas'); super(c); this.el = el; el.setAttribute('aria-hidden', 'true'); made++;
    c.addEventListener('webglcontextlost', (e) => e.preventDefault());
    c.addEventListener('webglcontextrestored', () => { this.start(); this.user?.drop.draw(); });
    this.start();
  }
  start() { super.start(); this.knob = this.program(KNOB, ['T']); }
}
const fails = () => { able = false; return null; };
function lend() { try { return idle.pop() || (made < MOST ? new Sheet() : null); } catch { return fails(); } }

/** One lies ready before anybody takes hold of a knob. */
let asked = false;
export function groovesAhead() {
  if (asked || !able) return; asked = true;
  atRest(() => { const s = made ? null : lend(); let n = 0; if (s) { idle.push(s); (function look() { try { if (!s.ready && n++ < 60) requestAnimationFrame(look); } catch { fails(); } })(); } });
}

const plain = (e) => getComputedStyle(e).backgroundImage === 'none';

export class Groove {
  constructor(drop, track, fill) { this.drop = drop; this.track = track; this.fill = fill; }
  /** Can it be drawn at all? A track may have more in it than colours. */
  get able() { return able && plain(this.track) && plain(this.fill); }

  /**
   * box: where the knob is, k: how far it is up. much: how much there is of the second colour, end: where that ends, px, and
   * on which side of it it lies. Returns whether it is drawn: as long as it is not, the track itself has to be seen.
   */
  draw(box, k, { much, end, side }) {
    if (k <= 0.004) { this.rest(); return false; }
    const { drop, track: t } = this, s = this.sheet ||= lend(), { now } = drop; if (!s) return false;
    s.user = this; let ok = false; try { ok = s.ready; } catch { fails(); }
    if (!ok) { if (able) this.later ||= requestAnimationFrame(() => { this.later = 0; drop.draw(); }); return false; }
    this.lay(s);
    // the knob itself, white, is still there under the glass and fades: so much of the track is covered by it
    const over = rgba(getComputedStyle(drop.rest).backgroundColor), ink = (e, m) => { const c = rgba(getComputedStyle(e).backgroundColor), a = c[3] * m; return [0, 1, 2].map((i) => ((c[i] * k + over[i] * (1 - k)) / 255) * a).concat(a); };
    const { gl, canvas: c, knob } = s, { x: X, y: Y, dpr } = this.at, w = c.width / dpr, h = c.height / dpr, x = box.x + box.w / 2 + X, y = box.y + box.h / 2 + Y;
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(knob.p);
    s.glass(knob, 'g', { x, y, sx: box.w / now.W, sy: box.h / now.H, w: now.W, h: now.H, r: now.R, k, pull: 0, hue: 0, band: now.band, o: now.o });
    s.set(knob, {
      view: [w, h, dpr, 0], box: [x - box.w / 2 - 1, y - box.h / 2 - 1, x + box.w / 2 + 1, y + box.h / 2 + 1], base: ink(t, 1), on: ink(this.fill, much), end: [end + X, side],
      bar: [t.offsetLeft + t.offsetWidth / 2 + X, t.offsetTop + t.offsetHeight / 2 + Y, t.offsetWidth / 2, t.offsetHeight / 2],
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  /** The canvas covers the whole control, with room for a knob that reaches over it. */
  lay({ el, canvas: c }) {
    const { host, el: before, h: { to: room } } = this.drop, dpr = Math.min(3, window.devicePixelRatio || 1), r = host.getBoundingClientRect(), W = host.clientWidth, H = host.clientHeight;
    if (el.parentNode === host && this.at?.key === [W, H, room, dpr].join()) return;
    const { fine: n, left, top } = grid(host), snap = (v) => Math.round((v - room) * n) / n - (v - room), x = snap(r.left + host.clientLeft - left), y = snap(r.top + host.clientTop - top), w = Math.ceil((W + room * 2) * n) / n, h = Math.ceil((H + room * 2) * n) / n, cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    this.at = { key: [W, H, room, dpr].join(), x: room - x, y: room - y, dpr };
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    Object.assign(el.style, { left: px(x - room), top: px(y - room), width: px(w), height: px(h) });
    if (el.parentNode !== host) before.before(el);
  }

  /** The knob is back. Another one may have the canvas. */
  rest() { cancelAnimationFrame(this.later); this.later = 0; const s = this.sheet; if (!s) return; this.sheet = s.user = null; s.el.remove(); idle.push(s); }
}
