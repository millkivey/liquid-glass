// Glass letters that break up into drops when they are touched and flow together again.
//
// An SVG filter cannot be redrawn sixty times a second, a shader can. The letters are cut into
// beads (beads.js). First all beads are added up into one field, in which neighbours melt into
// each other; then a second shader does the same optics as everywhere else for every pixel.
// A shader cannot see the page, only pictures: data-glass-source has to name an <img>,
// a <video> or a <canvas>. Without one these are ordinary glass letters that lie still.
import { Letters } from './letters.js';
import { Beads, cutUp } from './beads.js';
import { profiles } from './optics.js';
import { maskField } from './field.js';
import { make, rgba, sourceOf } from './base.js';
import { animate, stop, calm } from './spring.js';
import { float, spill } from './mirror.js';

const HEAD = `#version 300 es
precision highp float;precision highp sampler2D;
`;

// One bead. Its distance field is a mix of two: its own share of the letters, and a round drop.
// exp() of a distance can simply be added up, and the logarithm of the sum is the distance to all of them together.
const MELT = [`${HEAD}layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in float c;
uniform vec4 area;out vec2 p;flat out vec4 va,vb;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=a.zw+q*c;va=a;vb=b;gl_Position=vec4((p-area.xy)/area.zw*2.-1.,0,1);}`,
`${HEAD}uniform sampler2D F,S;uniform vec2 size;uniform vec3 melt;in vec2 p;flat in vec4 va,vb;out vec4 o;
void main(){
  float k=melt.x,r=vb.x,m=vb.y;vec2 q=p-va.zw,x=(va.xy+q)/size;vec3 f=texture(F,x).xyz;
  float c=clamp(f.x/melt.z,0.,1.),l=f.x-(melt.y*max(.3,sqrt(c/(2.-c)))*dot(q,q)+texture(S,x).x)/k;if(m>1.)l=max(l,-1.5*r);
  vec2 u=q-vec2(vb.z*q.x+vb.w*q.y,vb.w*q.x-vb.z*q.y);float n=length(u);
  vec2 g=n>1e-3?-u/n*smoothstep(0.,.55,n/r):vec2(0);
  o=vec4(mix(f.yz,g,m),1,0)*exp(k*clamp(mix(l,r-n,m),-70.,50.));
}`];

const GLASS = [`${HEAD}void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`,
`${HEAD}uniform sampler2D M,L,A,B;   // all beads together, the profile of the edge, the picture now and the one before
uniform vec4 view,area,pa,pb,lens,look,lamp,tint;uniform vec3 rest,melt;uniform vec2 has;uniform float fade;
out vec4 o;
vec4 at(vec2 p){return texture(M,(p-area.xy)/area.zw);}
float deep(vec4 m){return log(max(m.z,1e-7))/melt.x;}
vec4 pic(vec2 p){
  vec4 a=texture(A,(p-pa.xy)/pa.zw,look.x)*has.x;
  return fade<1.?mix(texture(B,(p-pb.xy)/pb.zw,look.x)*has.y,a,fade):a;
}
float sq(float x){return x*x;}
void main(){
  float px=view.z;vec2 p=view.xy+vec2(gl_FragCoord.x,view.w-gl_FragCoord.y)*px;
  vec4 f=at(p);float d=deep(f),dark=rest.y/(1.+exp(-1.75*deep(at(p-vec2(0,rest.z*.66)))/rest.z));
  if(d<-px){o=vec4(0,0,0,dark*look.w);return;}
  float cover=clamp(d/px+.5,0.,1.),bezel=lens.x;vec2 g=f.xy/f.z;float len=length(g),flat_=min(1.,len);vec2 n=len>1e-4?g/len:vec2(0);
  // Snell's law, as in optics.js
  vec2 h=texture(L,vec2(clamp(d/bezel,0.,1.)*(255./256.)+.5/256.,.5)).xy;
  float slope=d<bezel?h.y*lens.y/bezel:0.,a=atan(slope),b=asin(sin(a)/lens.w),bend=(h.x*lens.y+lens.z)*tan(a-b)*flat_;
  float t=clamp((d/(bezel*.5)-.68)/.32,0.,1.);vec2 q=p+n*bend,r=vec2(n.y,-n.x)*look.z*(1.-t*t*(3.-2.*t));
  vec4 c=pic(q);if(look.z>.05)c.rb=vec2(pic(q-r).r,pic(q+r).b);
  c.rgb=mix(vec3(dot(c.rgb,vec3(.213,.715,.072))),c.rgb,look.y);
  c=mix(c,vec4(tint.rgb,1),tint.a);
  // the lamp: a line on the edge and a gleam on the slope
  float lit=n.y*lamp.x-n.x*lamp.y,far=max(0.,-lit),top=max(0.,lit),k=slope*flat_,m=1.7741,z=1.5736/m,v=sqrt(k*k+1.);
  float line=exp(-sq((d/lamp.w-.6)/.62))*(.1+.9*pow(top,2.4)+.66*pow(far,2.6));
  float soft=.4*max(0.,pow(max(0.,(k*lit*.8192+1.5736)/(v*m)),26.)-pow(z,26.))+.22*max(0.,pow(max(0.,(-k*lit*.8192+1.5736)/(v*m)),34.)-pow(z,34.));
  float white=min(1.,(line+(d<bezel?soft:0.))*lamp.z),black=.5*rest.x*exp(-sq(max(d,0.)/.8))+.32*rest.x*exp(-max(d,0.)/(bezel*.3));
  float w=white+black*(1.-white);
  c=vec4(c.rgb*(1.-w)+white,c.a*(1.-w)+w)*cover;
  o=vec4(c.rgb,c.a+dark*(1.-cover))*look.w;
}`];

const PICTURES = { IMG: (e) => [e.naturalWidth, e.naturalHeight], VIDEO: (e) => [e.videoWidth, e.videoHeight], CANVAS: (e) => [e.width, e.height] };

/** Where the picture's own pixels lie inside its box: object-fit and object-position. */
function fitted(el, w, h) {
  const [iw, ih] = PICTURES[el.tagName](el); if (!iw || !ih) return null;
  const cs = getComputedStyle(el), fit = cs.objectFit, a = w / iw, b = h / ih;
  let kx = a, ky = b;
  if (fit === 'cover') kx = ky = Math.max(a, b); else if (fit === 'contain') kx = ky = Math.min(a, b); else if (fit === 'none') kx = ky = 1; else if (fit === 'scale-down') kx = ky = Math.min(1, a, b);
  const at = cs.objectPosition.split(' ').map((v, i) => { const n = parseFloat(v); return v.includes('%') ? ((i ? h - ih * ky : w - iw * kx) * n) / 100 : n; });
  return { x: at[0], y: at[1] ?? at[0], w: iw * kx, h: ih * ky };
}

/** The drawing half: a canvas, two programs and the pictures they read. */
class Wet {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
    // adding up needs a target that holds more than 0..1
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('liquid-glass: no WebGL 2 with float targets');
    this.canvas = canvas; this.start();
  }
  start() {
    const { gl } = this; this.tex = {}; this.units = 0;
    this.melt = this.program(MELT, ['F', 'S']); this.glass = this.program(GLASS, ['M', 'L', 'A', 'B']);
    this.target = gl.createFramebuffer(); this.sized = '';
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    [[4, 0], [4, 16], [1, 32]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at); gl.vertexAttribDivisor(i, 1); });
  }
  program(text, textures) {
    const { gl } = this, p = gl.createProgram(), at = {};
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => { const s = gl.createShader(type); gl.shaderSource(s, text[i]); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p) || 'link');
    gl.useProgram(p);
    for (const n of textures) {
      const t = this.tex[n] = { id: gl.createTexture(), unit: this.units++ };
      gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.id);
      for (const [k, w] of [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[w]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.uniform1i(gl.getUniformLocation(p, n), t.unit);
    }
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
    return { p, at };
  }
  /** Numbers, as half floats: those can be smoothed by any WebGL 2. */
  floats(name, w, h, data) { const { gl } = this, t = this.tex[name]; gl.activeTexture(gl.TEXTURE0 + t.unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data); }
  picture(el, moving) {
    const { gl } = this, t = this.tex.A;
    gl.activeTexture(gl.TEXTURE0 + t.unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, moving ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); if (!moving) gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** The picture in use becomes the previous one, so the next can fade in over it. */
  turn() { const { gl, tex } = this, a = tex.A.id; tex.A.id = tex.B.id; tex.B.id = a; for (const n of ['A', 'B']) { gl.activeTexture(gl.TEXTURE0 + tex[n].unit); gl.bindTexture(gl.TEXTURE_2D, tex[n].id); } }
  set({ at }, values) { for (const n in values) { const v = [].concat(values[n]); if (at[n]) this.gl[`uniform${v.length}fv`](at[n], v); } }

  /** rows: 9 numbers for every bead. W, H: how finely the beads are added up. */
  draw(rows, values, W, H) {
    const { gl, canvas: c, melt, glass, tex: { M } } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    if (this.sized !== W + 'x' + H) { this.sized = W + 'x' + H; this.floats('M', W, H, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, M.id, 0); }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(melt.p); this.set(melt, values); gl.bufferData(gl.ARRAY_BUFFER, rows, gl.DYNAMIC_DRAW);
    // a texture must not be read while it is drawn to, not even by a shader that does not look at it
    gl.activeTexture(gl.TEXTURE0 + M.unit); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rows.length / 9); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, M.id);
    gl.viewport(0, 0, c.width, c.height); gl.useProgram(glass.p); this.set(glass, values); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

export class Liquid extends Letters {
  build() {
    super.build();
    const c = this.canvas = make('lg-wet', null, 'canvas'); this.off = []; this.fade = 1; this.sharp = 1; this.late = 0;
    try { this.wet = new Wet(c); } catch { this.wet = null; return; }
    this.pane.appendChild(c);
    this.on(c, 'webglcontextlost', (e) => e.preventDefault());
    this.on(c, 'webglcontextrestored', () => { this.wet.start(); this.shown = null; this.refresh(true); });
    this.wire();
  }
  on(t, n, f, o) { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)); }

  /** The picture behind the letters, if there is one a shader can read. */
  get picture() { const s = this.wet && !this.blind && sourceOf(this.el, this.own.source); return s && PICTURES[s.tagName] ? s : null; }

  bend(b, o, dpr) {
    const source = this.picture;
    for (const e of [this.view, this.tint, this.pic, this.cast]) e.style.display = source ? 'none' : '';
    this.canvas.style.display = source ? '' : 'none';
    this.el.classList.toggle('lg-liquid', !!source);
    if (!source) { this.beads = null; float.delete(this); return super.bend(b, o, dpr); }
    const k = Math.min(2, dpr, Math.sqrt(9e5 / (b.w * b.h))), { W, H, d, soft, alpha } = this.outline(b, o, k);
    const out = maskField(alpha.map((a) => 255 - a), W, H), data = new Float32Array(W * H * 4);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      data[i * 4] = d[i] - out[i] / k;
      data[i * 4 + 1] = ((soft[x < W - 1 ? i + 1 : i] - soft[x ? i - 1 : i]) * k) / 2;
      data[i * 4 + 2] = ((soft[y < H - 1 ? i + W : i] - soft[y ? i - W : i]) * k) / 2;
    }
    const deep = this.opt.bezel, cut = this.cut = cutUp((x, y) => data[(Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))) * 4], b.w, b.h, deep);
    const sum = new Float32Array(cut.sum.length * 4); cut.sum.forEach((v, i) => { sum[i * 4] = v; });
    const h = profiles[o.profile] || profiles.drop, table = new Float32Array(1024), e = 1e-3;
    for (let i = 0; i < 256; i++) { const t = Math.min(1 - e, Math.max(e, i / 255)); table[i * 4] = h(i / 255); table[i * 4 + 1] = (h(t + e) - h(t - e)) / (2 * e); }
    this.wet.floats('F', W, H, data); this.wet.floats('S', cut.W, cut.H, sum); this.wet.floats('L', 256, 1, table);
    this.b0 = b; this.beads = new Beads(cut.seeds, b.size, { x: 0, y: 0, w: b.w, h: b.h }); this.place(true); this.show(source); if (!this.blind) float.add(this);
  }
  shine(...a) { if (!this.beads) super.shine(...a); }
  apply(o) { if (!this.beads) return super.apply(o); this.opt = { ...o, bezel: this.opt.bezel }; this.draw(); }

  /** The canvas is larger than the text, so there is room to roll about, but no larger than the picture. */
  place(force) {
    const s = this.picture; if (!s || !this.b0) return;
    const b = this.b0, p = this.pane.getBoundingClientRect(), r = s.getBoundingClientRect(), k = p.width / b.w || 1, room = b.size * 2.4;
    const box = { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k }, was = this.over;
    if (!force && was && ['x', 'y', 'w', 'h'].every((n) => Math.abs(was[n] - box[n]) < 0.3)) return;
    this.over = box;
    const x = Math.floor(Math.max(-room, Math.min(0, box.x))), y = Math.floor(Math.max(-room, Math.min(0, box.y)));
    const w = Math.ceil(Math.min(b.w + room, Math.max(b.w, box.x + box.w)) - x), h = Math.ceil(Math.min(b.h + room, Math.max(b.h, box.y + box.h)) - y), was2 = this.area;
    if (force || !was2 || was2.x !== x || was2.y !== y || was2.w !== w || was2.h !== h) {
      const q = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(5e6 / (w * h))) * this.sharp, c = this.canvas;
      c.width = Math.round(w * q); c.height = Math.round(h * q); this.area = { x, y, w, h, q: c.width / w, m: Math.min(q, Math.sqrt(1.4e6 / (w * h))) };
      Object.assign(c.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      Object.assign(this.beads.room, { x: Math.max(x, box.x), y: Math.max(y, box.y), w: Math.min(w, box.w), h: Math.min(h, box.h) });
    }
    if (!force) this.draw();
  }

  /** Takes the picture in; if another one was there, the new one fades in over it. */
  show(source) {
    if (this.source !== source) {
      this.source?.removeEventListener('load', this.fresh); this.source?.removeEventListener('loadeddata', this.fresh); this.source = source; this.shown = null;
      this.fresh = () => { if (!this.dead) { this.show(this.source); this.draw(); } };
      source.addEventListener('load', this.fresh); source.addEventListener('loadeddata', this.fresh);
      this.box2?.disconnect(); this.box2 = new ResizeObserver(() => this.place()); this.box2.observe(source);
    }
    const key = source.currentSrc || source.src || 'canvas', [w] = PICTURES[source.tagName](source);
    if (!w || (key === this.shown && source.tagName === 'IMG')) return;
    if (this.shown) { this.wet.turn(); this.before = this.now; this.fade = 0; animate(this); }
    this.shown = key;
    try { this.wet.picture(source, source.tagName === 'VIDEO'); this.now = {}; } catch { this.blind = true; this.refresh(true); return; }      // a picture from another site: no shader may look at it
    if (source.tagName === 'VIDEO') animate(this);
  }

  draw() {
    const { beads, wet, area: a, opt: o, over, source: s } = this; if (!beads || this.dead) return;
    this.where = this.pane.getBoundingClientRect();
    const at = s && fitted(s, over.w, over.h); if (this.now && at) this.now.box = [over.x + at.x, over.y + at.y, at.w, at.h];
    const { size } = this.b0, { list } = beads, blur = size * 0.045, rows = this.rows?.length === list.length * 9 ? this.rows : (this.rows = new Float32Array(list.length * 9));
    list.forEach((b, i) => rows.set([b.hx, b.hy, b.x, b.y, b.r, b.m, b.a, b.b, Math.max(b.reach, b.r * 1.6) + blur * 3.4], i * 9));
    const r = (o.light * Math.PI) / 180, t = rgba(getComputedStyle(this.tint).backgroundColor);
    wet.draw(rows, {
      area: [a.x, a.y, a.w, a.h], view: [a.x, a.y, 1 / a.q, this.canvas.height], size: [this.b0.w, this.b0.h], melt: [30 / size, this.cut.soft, o.bezel],
      pa: this.now?.box || [0, 0, 1, 1], pb: this.before?.box || [0, 0, 1, 1], has: [this.now?.box ? 1 : 0, this.before?.box ? 1 : 0], fade: this.fade,
      lens: [o.bezel, o.depth, o.gap, o.ior], look: [Math.log2(1 + o.blur), o.saturate, o.rainbow, Math.max(0, Math.min(1, o.amount))], lamp: [Math.cos(r), Math.sin(r), o.shine, o.rim],
      tint: [t[0] / 255, t[1] / 255, t[2] / 255, t[3]], rest: [o.shade, 0.42, blur],
    }, Math.round(a.w * a.m), Math.round(a.h * a.m));
    spill(this);
  }

  /** Is there any of this glass in that part of the window? */
  near(f) {
    const { where: p, b0: { w, size } } = this, k = p.width / w || 1;
    return this.beads.list.some((b) => { const r = (Math.max(b.reach, b.r * 1.6) + size * 0.12) * k, x = p.left + b.x * k, y = p.top + b.y * k; return x + r > f.left && x - r < f.right && y + r > f.top && y - r < f.bottom; });
  }

  /** Where drawing takes too long it gets coarser, and where that does not help the letters lie still. */
  keepUp() {
    const now = performance.now(), gap = now - this.then; this.then = now;
    this.late = Math.max(0, this.late + (gap > 150 ? 4 : gap > 45 ? 1 : -1)); if (this.late < 16) return true;
    this.late = 0;
    if (gap < 150 && this.sharp > 0.55) { this.sharp *= 0.72; this.place(true); return true; }
    this.blind = true; this.refresh(true); return false;
  }

  /* ---- hands ---- */

  /** From the window to px of the text box. */
  point(e) { const p = this.pane.getBoundingClientRect(), k = p.width / (this.b0?.w || p.width) || 1; return { x: (e.clientX - p.left) / k, y: (e.clientY - p.top) / k }; }

  wire() {
    const { el } = this, mine = (e) => el.contains(e.target) || e.target === this.source || e.target.contains?.(el);      // not through a button that lies on top
    this.on(el, 'pointerdown', (e) => {
      if (e.button || this.grip || !this.beads || calm()) return;
      this.grip = { id: e.pointerId, at: this.point(e), from: this.point(e), slow: e.pointerType === 'touch' };
      if (this.grip.slow) this.grip.timer = setTimeout(() => { if (this.grip) { this.grip.slow = false; this.tap(this.grip.at); } }, 160);      // a finger may only want to scroll
      else { e.preventDefault(); this.tap(this.grip.at); }                   // no text selection while playing
      el.dataset.lgHeld = '';
    });
    this.on(window, 'pointermove', (e) => {
      const g = this.grip; if (!this.beads || calm() || (g ? e.pointerId !== g.id : e.pointerType === 'touch')) return;
      const p = this.point(e);
      if (g) { g.at = p; if (Math.abs(p.x - g.from.x) > 6 && Math.abs(p.x - g.from.x) > Math.abs(p.y - g.from.y)) g.slow = false; if (g.slow) return; }
      if (!g && !mine(e)) { this.last = null; return; }
      if (this.last) { this.pass = { x: p.x, y: p.y, from: this.pass?.from || this.last }; animate(this); }
      this.last = p;
    }, { passive: true });
    const up = (e) => {
      const g = this.grip; if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.timer); this.grip = null; delete el.dataset.lgHeld; if (e.pointerType === 'touch') this.last = null;
      if (g.slow && e.type === 'pointerup') this.tap(g.at);
    };
    this.on(window, 'pointerup', up); this.on(window, 'pointercancel', up);
    // Sideways, or after a short wait, the finger plays. Otherwise it scrolls the page.
    this.on(el, 'touchmove', (e) => { if (this.grip && !this.grip.slow && e.cancelable) e.preventDefault(); }, { passive: false });
    this.on(window, 'scroll', () => this.place(), { passive: true, capture: true });
  }
  tap({ x, y }) { this.splash(x, y); }

  /** The letters around (x, y), in px from the top left corner of the text, fly apart into drops. */
  splash(x, y, reach = 1.1, power = 5.2) { if (this.beads && !calm()) { const s = this.b0.size; this.beads.burst(x, y, s * reach, s * power); animate(this); } return this; }
  /** The word starts as scattered drops and comes together. */
  gather() { if (this.beads && !calm()) { this.beads.scatter(); this.draw(); animate(this); } return this; }

  tick(dt) {
    const { beads, pass } = this; if (!beads || this.dead || !this.keepUp()) return false;
    if (pass) beads.sweep(pass.from.x, pass.from.y, pass.x, pass.y, (pass.x - pass.from.x) / dt, (pass.y - pass.from.y) / dt, this.b0.size * (this.grip ? 0.2 : 0.1));
    this.pass = null;
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / 0.5);
    const video = this.source?.tagName === 'VIDEO' && !this.source.paused && !this.source.ended;
    if (video && this.source.readyState > 1) this.wet.picture(this.source, true);
    const more = beads.step(dt);
    this.draw();
    const busy = more || this.fade < 1 || video; if (!busy) this.then = undefined;
    return busy;
  }

  destroy() {
    stop(this); float.delete(this); this.off.forEach((f) => f()); this.box2?.disconnect(); clearTimeout(this.grip?.timer);
    this.source?.removeEventListener('load', this.fresh); this.source?.removeEventListener('loadeddata', this.fresh);
    this.wet?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.el.classList.remove('lg-liquid'); delete this.el.dataset.lgHeld;
    super.destroy();
  }
}
