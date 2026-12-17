// The loupe in Safari and Firefox, see loupe.js. There a shader draws all that lies under it, once, the way it is seen through
// the lens: the page, the bar with its edge, and the labels, which are a picture here, see stamp.js.
//
// Into how many colours the light is taken apart is from AndroidLiquidGlass by Kyant (Copyright 2025 Kyant, Apache License 2.0), see NOTICE.
import { Shader, HEAD, LENS, QUAD, grid, px } from './shader.js';
import { atRest } from './rest.js';
import { make } from './base.js';

const ITEMS = 4;           // so many labels can be in sight at once
/**
 * What every reading gives to red, green and blue. The first number says where along the rim it looks from green. Seven of
 * them, because three would be three hard copies of a label, and not a rainbow.
 */
export const READINGS = [[1, 2 / 7, 0, 0], [2 / 3, 2 / 7, 1 / 7, 0], [1 / 3, 2 / 7, 2 / 7, 0], [0, 0, 2 / 7, 0], [-1 / 3, 0, 2 / 7, 1 / 3], [-2 / 3, 0, 0, 1 / 3], [-1, 1 / 7, 0, 1 / 3]];

export const EYE = [QUAD, `${HEAD}${LENS}uniform Glass g,b; // the loupe, and the bar as it is seen in it
uniform sampler2D A,L;     // the picture behind, and the labels
uniform vec4 view,at,area; // the canvas and how fine it is, whether there is a picture; where it lies; the middle and half the size of the box it is seen in
uniform vec2 edge;         // how round that box is, and whether the picture ends before the box does
uniform mat4 dye;          // what CSS does to its colours
uniform vec4 look,tint,pill; // the bar's frost, colour and brightness, and how much there is of all this; the colour over it; the place the loupe has left
uniform vec4 lit,lamp;     // the light on its edge: line, glow, thickness, hairline; how much comes out at the far side, how much goes all round, where the lamp is
uniform vec4 ink,tab[${ITEMS}]; // where the picture of the labels lies; the middle of every label and half the room it has
uniform float even;        // the bar's contrast
uniform vec4 big;          // how much larger the labels are, how many there are, px of the bar per px, how wide the ring is in which they bend
in vec2 p;out vec4 o;
float base;
// One of the smaller copies, without the corners that come out when it is simply enlarged: sixteen of its pixels, looked up in four places
vec4 even4(vec2 u,float l){
  vec2 n=vec2(textureSize(A,int(l))),t=u*n-.5,i=floor(t),f=t-i,e=1.-f,a=e*e*e,b=4.+f*f*(3.*f-6.),d=f*f*f,s=a+b,x=(i-.5+b/s)/n,y=(i+1.5+d/(6.-s))/n;s/=6.;
  return mix(mix(textureLod(A,y,l),textureLod(A,vec2(x.x,y.y),l),s.x),mix(textureLod(A,vec2(y.x,x.y),l),textureLod(A,x,l),s.x),s.y);
}
// far: of so many halvings. fog: as frosted glass shows it
vec4 pic(vec2 q,float far,bool fog){
  if(view.w<.5)return vec4(0);
  vec2 u=(q-at.xy)/at.zw,i=step(0.,u)*step(u,vec2(1));far+=base;float l=floor(far);vec4 c=fog?mix(even4(u,l),even4(u,l+1.),far-l):textureLod(A,u,far);c.a*=mix(1.,i.x*i.y,edge.y);
  c.rgb=clamp((dye*vec4(c.rgb,1)).rgb,0.,1.);return c;
}
// What is printed at q
vec4 print(vec2 q,float wide){
  vec4 c=vec4(0);float fine=log2(max(1.,wide/big.x*float(textureSize(L,0).x)/ink.z));
  for(int i=0;i<${ITEMS};i++){
    if(float(i)>=big.y)break;
    vec2 u=(q-tab[i].xy)/big.x;if(abs(u.x)>tab[i].z||abs(u.y)>tab[i].w)continue;
    vec4 t=textureLod(L,(tab[i].xy+u-ink.xy)/ink.zw,fine);c=t+c*(1.-t.a);
  }
  return c;
}
// What lies at q, smeared over so many px. All colours are already multiplied by how much of them there is. bare: the same without the print
vec4 scene(vec2 q,float wide,bool inked,out vec4 bare){
  float soft=log2(clamp(wide*view.z,1.,16.));vec4 c=pic(q,soft,false);c.rgb*=c.a;
  vec2 n,to,aside;float e=rim((q-b.spot.xy)/b.spot.zw,b.form.xy,b.form.z,n);
  if(e>-max(1.5,wide*.6)){
    through(b,q,to,aside);float frost=look.x*1.55*view.z;vec4 f=pic(to,max(soft,log2(max(1.,frost))),frost>1.6);
    f.rgb=(f.rgb-.5)*even+.5;f.rgb=clamp(mix(vec3(dot(f.rgb,vec3(.213,.715,.072))),f.rgb,look.y),0.,1.)*look.z;f.rgb=min(f.rgb,1.)*f.a;
    f=tint+f*(1.-tint.a);c=mix(c,f,clamp(e*b.spot.w/max(wide,1./view.z)+.5,0.,1.));
    // the light on the edge, the same as in paint.js
    float d=e/big.z,s=dot(n,lamp.zw),far=(s>0.?1.:lamp.x)*pow(abs(s),1.6),fat=length(vec2(.62*lit.z*big.z,wide*.6)),a=(e-.75*lit.z*big.z)/fat,y=max(0.,d-.8)/2.8,h=(e+.2)/.55;
    float l=lit.x*(.62*lit.z*big.z/fat)*exp(-a*a)*(lamp.y+(1.-lamp.y)*far),m=lit.y*exp(-y*y)*far,w=(l+m-l*m)*clamp(e/max(wide,1.)+.5,0.,1.),k=lit.w*exp(-h*h)/max(wide*1.4,1.);
    c=vec4(w)+(1.-w)*(vec4(0,0,0,k)+c*(1.-k));
  }
  bare=pill+c*(1.-pill.a);if(!inked)return bare;
  vec4 t=print(q,wide);return t+bare*(1.-t.a);
}
const vec4 way[7]=vec4[7](${READINGS.map((r) => `vec4(${r.map((v) => v.toFixed(5)).join()})`).join()});
void main(){
  base=view.w<.5?0.:log2(max(1.,max(float(textureSize(A,0).x)/at.z,float(textureSize(A,0).y)/at.w)/view.z));
  vec2 to,aside;float d=through(g,p,to,aside),wide=max(length(dFdx(to)),length(dFdy(to)));o=vec4(0);
  if(d*view.z<-.5)return;
  // in the ring the print bends like everything else, and further in it lies still on top
  vec2 n;float part=length(aside),still=clamp((rim((p-g.spot.xy)/g.spot.zw,g.form.xy,g.form.z,n)-big.w)*view.z+.5,0.,1.);vec4 c=vec4(0),bare=c,b1;bool inked=still<1.;
  if(part*view.z<.05)c=scene(to,length(to-p)*view.z<.05?0.:wide,inked,bare);
  else{
    // every reading is as wide as the step to the next one: so the colours run into each other
    wide=max(wide,part*.3);
    for(int i=0;i<7;i++){vec4 s=scene(to-aside*way[i].x,wide,inked,b1),w=vec4(way[i].yzw,1./7.);c+=s*w;bare+=b1*w;}
  }
  if(still>0.){vec4 t=print(p,0.);c=mix(c,t+bare*(1.-t.a),still);}
  float cover=clamp(d*view.z+.5,0.,1.)*look.w;
  if(view.w>.5)cover*=clamp(rim(p-area.xy,area.zw,edge.x,n)*view.z+.5,0.,1.);
  o=min(c,1.)*cover;
}`];
export const EYE_TEXTURES = ['A', 'T', 'L'];

const rad = Math.PI / 180;
/**
 * Draws the loupe g on a sheet that has this program. g is what bed.js draws, and g.sight what is seen in it:
 * { bar: the glass of the bar, like g itself, blur, saturate, bright, tint, pill: colours times their alpha, 0..1, light: the options of its light,
 *   ink: { x, y, w, h, canvas }, tabs: [{ x, y, w, h }], big, fine, ring }. Everything in px of the canvas.
 */
export function drawEye(sheet, eye, g, values) {
  const { gl } = sheet, { sight: s } = g, l = s.light, x = (g.w / 2) * g.sx + 1, y = (g.h / 2) * g.sy + 1, tabs = s.tabs.slice(0, ITEMS), list = new Float32Array(ITEMS * 4);
  tabs.forEach((t, i) => list.set([t.x, t.y, t.w / 2, t.h / 2], i * 4));
  stamped(sheet, s.ink);
  gl.useProgram(eye.p); sheet.set(eye, values); sheet.glass(eye, 'g', g); sheet.glass(eye, 'b', s.bar);
  sheet.set(eye, {
    box: [g.x - x, g.y - y, g.x + x, g.y + y], look: [s.blur, s.saturate, s.bright, g.seen], even: s.contrast, tint: s.tint, pill: s.pill,
    lit: [Math.min(1, l.shine), Math.min(1, l.glow), l.rim, l.shade], lamp: [l.back, l.side, -Math.sin(l.light * rad), Math.cos(l.light * rad)],
    ink: [s.ink.x, s.ink.y, s.ink.w, s.ink.h], big: [s.big, s.ink.canvas ? tabs.length : 0, s.fine, s.ring],
  });
  gl.uniform4fv(eye.at['tab[0]'], list);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

/** The same sight from somewhere else: everything in it is stretched by sx and sy first, and then lies x and y further. */
export function moved(s, x, y, sx = 1, sy = 1) {
  const at = (e) => ({ ...e, x: x + e.x * sx, y: y + e.y * sy }), box = (e) => ({ ...at(e), w: e.w * sx, h: e.h * sy });
  return { ...s, bar: { ...at(s.bar), sx: s.bar.sx * sx, sy: s.bar.sy * sy }, ink: box(s.ink), tabs: s.tabs.map(box), blur: s.blur * sx };
}

/** Hands the labels over, if they are not there yet. */
export function stamped(sheet, { canvas }) {
  const { gl, tex: { L } } = sheet; if (!canvas || L.holds === canvas) return; L.holds = canvas;
  gl.activeTexture(gl.TEXTURE0 + L.unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
}

/* ---- a bar with no picture behind it ---- */

const MOST = 2, PLAIN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], idle = [];
let able = typeof WebGL2RenderingContext !== 'undefined', made = 0;

class Sheet extends Shader {
  constructor() {
    const el = make('lg-eye'), c = make('', el, 'canvas'); super(c); this.el = el; el.setAttribute('aria-hidden', 'true'); made++;
    c.addEventListener('webglcontextlost', (e) => e.preventDefault());
    c.addEventListener('webglcontextrestored', () => { this.start(); this.user?.draw(); });
    this.start();
  }
  start() { super.start(); this.eye = this.program(EYE, EYE_TEXTURES); }
}

/** The loupe's own canvas. It covers the whole bar, and the loupe moves about in it: so nothing has to be laid out again. */
export class Eyepiece {
  constructor(drop) { this.drop = drop; }
  /** Gets a canvas, if there is one to be had, and returns whether something can be drawn on it. */
  get ready() {
    try {
      const s = this.sheet ||= able ? idle.pop() || (made < MOST ? new Sheet() : null) : null; if (!s) return false;
      s.user = this.drop; if (s.ready) return true;
    } catch { able = false; this.rest(); return false; }
    this.later ||= requestAnimationFrame(() => { this.later = 0; this.drop.draw(); });
    return false;
  }
  draw(g) {
    const { sheet: s } = this, { el, canvas: c, gl } = s; this.lay(s); const { x, y, dpr } = this.at;
    el.style.display = ''; gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    drawEye(s, s.eye, { ...g, x: g.x + x, y: g.y + y, sight: moved(g.sight, x, y) }, { view: [c.width / dpr, c.height / dpr, dpr, 0], at: [0, 0, 1, 1], area: [0, 0, 1, 1], edge: [0, 0], dye: PLAIN });
  }
  lay({ el, canvas: c }) {
    const { host, el: before } = this.drop, dpr = Math.min(3, window.devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight, g = this.drop.gain, room = Math.ceil(Math.max(g.x, g.y) * 1.8 + 6), key = [W, H, room, dpr].join();
    if (el.parentNode === host && this.at?.key === key) return;
    const r = host.getBoundingClientRect(), { fine: n, left, top } = grid(host), snap = (v) => Math.round((v - room) * n) / n - (v - room), x = snap(r.left + host.clientLeft - left), y = snap(r.top + host.clientTop - top), w = Math.ceil((W + room * 2) * n) / n, h = Math.ceil((H + room * 2) * n) / n, cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    this.at = { key, x: room - x, y: room - y, dpr };
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    Object.assign(el.style, { left: px(x - room), top: px(y - room), width: px(w), height: px(h) });
    if (el.parentNode !== host) before.before(el);
  }
  hide() { if (this.sheet) this.sheet.el.style.display = 'none'; }
  /** Another one may have the canvas. */
  rest() { cancelAnimationFrame(this.later); this.later = 0; const s = this.sheet; this.sheet = this.at = null; if (!s) return; s.user = null; s.el.remove(); idle.push(s); }
}

/** One lies ready before anybody takes hold of a loupe. */
let asked = false;
export function eyesAhead() {
  if (asked || !able) return; asked = true;
  atRest(() => { let s = null, n = 0; try { s = made ? null : new Sheet(); } catch { able = false; } if (!s) return; idle.push(s); (function look() { try { if (s.ready) s.dry(s.eye); else if (n++ < 90) requestAnimationFrame(look); } catch { able = false; } })(); });
}
