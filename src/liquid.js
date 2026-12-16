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
import { inPortions } from './portions.js';
import { Voice } from './voice.js';
import { config, make, rgba, sourceOf } from './base.js';
import { Shader, HEAD, LENS, smaller } from './shader.js';
import { bedAhead, above } from './bed.js';
import { animate, stop, calm } from './spring.js';
import { float, spill } from './mirror.js';
import { PICTURES, fitted, follow, shownOf } from './film.js';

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
  vec2 g=-u/max(r,n);
  o=vec4(mix(f.yz,g,m),1,clamp(m,0.,1.))*exp(k*clamp(mix(l,r-n,m),-70.,50.));
}`];

const GLASS = [`${HEAD}void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`,
`${HEAD}${LENS}uniform Glass lid;uniform vec4 wear;   // glass that lies over the letters, if there is any, its colour, its brightness, its frost
uniform sampler2D M,L,A,B;   // all beads together, the profile of the edge, the picture now and the one before
uniform vec4 view,area,pa,pb,lens,look,lamp,tint,torch;uniform vec3 rest,melt;uniform vec2 has;uniform float fade;
out vec4 o;
vec4 at(vec2 p){return texture(M,(p-area.xy)/area.zw);}
float deep(vec4 m){return log(max(m.z,1e-7))/melt.x;}
vec4 pic(vec2 p){
  vec4 a=texture(A,(p-pa.xy)/pa.zw,look.x)*has.x;
  return fade<1.?mix(texture(B,(p-pb.xy)/pb.zw,look.x)*has.y,a,fade):a;
}
float sq(float x){return x*x;}
void main(){
  float px=view.z,bezel=lens.x;vec2 p=view.xy+vec2(gl_FragCoord.x,view.w-gl_FragCoord.y)*px,to,aside;
  bool under=wear.x>0.&&through(lid,p,to,aside)>0.;if(under){p=to;px=max(px,wear.w);}
  // sky: where the light comes from. Near the hand it turns towards the hand, so every gleam slides along as the hand moves
  vec2 hand=torch.xy-p;float wide=rest.z*38.,near=torch.z*exp(-dot(hand,hand)/(wide*wide));
  vec2 sky=normalize(mix(vec2(lamp.y,-lamp.x),hand/(length(hand)+wide*.12),near)+1e-5);
  vec4 f=at(p);float d=deep(f),dark=rest.y/(1.+exp(-1.75*deep(at(p-vec2(0,rest.z*.66)))/rest.z));
  // behind a drop lies the light that it has gathered
  vec4 th=at(p+sky*bezel*.95);float own=clamp(th.w/max(th.z,1e-7),0.,1.),spot=smoothstep(.1,.95,deep(th)/bezel)*own*.6;
  vec3 gold=spot>.003?(pic(p).rgb*1.15+.22)*spot:vec3(0);
  if(d<-px){o=vec4(gold,dark*(1.-spot))*look.w;return;}
  float cover=clamp(d/px+.5,0.,1.),m=clamp(f.w/f.z,0.,1.);vec2 g=f.xy/f.z;float len=min(1.,length(g));vec2 n=len>1e-4?normalize(g):vec2(0);
  // how steep it is here, k: a letter has the profile of the edge, a drop is a dome
  vec2 h=texture(L,vec2(clamp(d/bezel,0.,1.)*(255./256.)+.5/256.,.5)).xy;
  float top_=sqrt(1.-len*len*.97),k=mix((d<bezel?h.y*lens.y/bezel:0.)*len,len/top_,m),v=sqrt(k*k+1.);
  // Snell's law, as in optics.js. Through a drop the page is seen small and upside down
  float a=atan(k),b=asin(sin(a)/lens.w),bend=mix(h.x*lens.y+lens.z,bezel*(.8*top_+3.2),m)*tan(a-b);
  float t=clamp((d/(bezel*.5)-.68)/.32,0.,1.);vec2 q=p+n*bend,r=vec2(n.y,-n.x)*look.z*(1.-t*t*(3.-2.*t));
  vec4 c=pic(q);if(look.z>.05)c.rb=vec2(pic(q-r).r,pic(q+r).b);
  c.rgb=mix(vec3(dot(c.rgb,vec3(.213,.715,.072))),c.rgb,look.y);
  c=mix(c,vec4(tint.rgb,1),tint.a);
  // what the surface mirrors: e to the lamp, s across
  float lit=-dot(n,sky),tip=2.*k/(v*v),e=tip*lit,s=tip*dot(n,vec2(sky.y,-sky.x)),side=lit*mix(tip,len,m);
  // a drop is dark towards the lamp and glows on the other side, where the light leaves it
  c.rgb*=1.-.5*m*smoothstep(0.,1.,side);
  c.rgb+=c.rgb*(1.6-c.rgb)*.9*mix(.22,1.,m)*smoothstep(.05,.95,-side);
  // thin as a soap bubble: the colours follow the slope. They travel with a drop, and on a letter they come and go with the hand
  vec3 film=cos(6.2832*(vec3(0,.33,.67)+.9*len+.2*lit+dot(p,vec2(.8,.5))*.035/rest.z));
  c.rgb+=film*(.1*m+.18*near*torch.w*(1.-m))*len*len;
  // the lamp: a line on the edge and a gleam on the slope
  float far=max(0.,-lit),top=max(0.,lit),mm=1.7741,z=1.5736/mm;
  float line=exp(-sq((d/lamp.w-.6)/.62))*(.1+.9*pow(top,2.4)+.66*pow(far,2.6));
  float soft=.4*max(0.,pow(max(0.,(k*lit*.8192+1.5736)/(v*mm)),26.)-pow(z,26.))+.22*max(0.,pow(max(0.,(-k*lit*.8192+1.5736)/(v*mm)),34.)-pow(z,34.));
  // the lamp itself, mirrored small and sharp
  float pane=smoothstep(0.,.06,.15-abs(e-.66))*smoothstep(0.,.1,.24-abs(s))*step(k,1.);
  float white=min(1.,(line+(d<bezel?soft:0.))*lamp.z*(1.+.8*near)+pane*mix(.25,.95,m)),black=.5*rest.x*exp(-sq(max(d,0.)/.8))+.32*rest.x*exp(-max(d,0.)/(bezel*.3));
  float w=white+black*(1.-white);
  c=vec4(c.rgb*(1.-w)+white,c.a*(1.-w)+w)*cover;
  o=vec4(c.rgb+gold*(1.-cover),c.a+dark*(1.-cover))*look.w;
  if(under)o.rgb=min(max(mix(vec3(dot(o.rgb,vec3(.213,.715,.072))),o.rgb,wear.y),0.)*wear.z,o.a);
}`];

/** The drawing half: a canvas, two programs and the pictures they read. */
class Wet extends Shader {
  constructor(canvas) { super(canvas); this.start(); }
  start() {
    super.start(); const { gl } = this;
    // adding up needs a target that holds more than 0..1
    if (!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('liquid-glass: no float targets');
    this.melt = this.program(MELT, ['F', 'S']); this.word = this.program(GLASS, ['M', 'L', 'A', 'B', 'T']);
    this.blank(this.tex.C = { unit: this.units++ });           // the picture that comes next is taken in beside the two that may be seen
    this.target = gl.createFramebuffer(); this.sized = '';
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    [[4, 0], [4, 16], [1, 32]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at); gl.vertexAttribDivisor(i, 1); });
  }
  /** The same for a large photo that is unpacked already. It goes over in strips: all at once would hold up two or three pictures of an animation. */
  *strips(map, name, rows = 128) {
    const { gl } = this, { width: w, height: h } = map, on = () => gl.activeTexture(gl.TEXTURE0 + this.tex[name].unit);
    on(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (let y = 0; y < h; y += rows) {
      yield; on();
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, Math.min(rows, h - y), gl.RGBA, gl.UNSIGNED_BYTE, map); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    }
    yield; on(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** The picture in use becomes the previous one, the one that was taken in beside them is used, and the oldest is thrown away. */
  turn() {
    const { gl, tex: { A, B, C } } = this; [A.id, B.id, C.id] = [C.id, A.id, B.id];
    for (const t of [A, B]) { gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.id); }
    this.blank(C);
  }

  /** rows: 9 numbers for every bead. W, H: how finely the beads are added up. lid: the glass that lies over them. */
  draw(rows, values, W, H, lid) {
    const { gl, canvas: c, melt, word, tex: { M } } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    if (this.sized !== W + 'x' + H) { this.sized = W + 'x' + H; this.floats('M', W, H, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, M.id, 0); }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(melt.p); this.set(melt, values); gl.bufferData(gl.ARRAY_BUFFER, rows, gl.DYNAMIC_DRAW);
    // a texture must not be read while it is drawn to, not even by a shader that does not look at it
    gl.activeTexture(gl.TEXTURE0 + M.unit); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rows.length / 9); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, M.id);
    gl.viewport(0, 0, c.width, c.height); gl.useProgram(word.p); this.set(word, values); if (lid) this.glass(word, 'lid', lid); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

export class Liquid extends Letters {
  build() {
    super.build();
    const c = this.canvas = make('lg-wet', null, 'canvas'); this.off = []; this.voice = new Voice(this); this.torch = { x: 0, y: 0, near: 0, fast: 0, at: null, here: 0, run: -1, due: false }; this.fade = 1; this.sharp = 1; this.late = 0;
    try { this.wet = new Wet(c); } catch { this.wet = null; return; }
    this.pane.appendChild(c);
    this.on(c, 'webglcontextlost', (e) => e.preventDefault());
    this.on(c, 'webglcontextrestored', () => { this.coming?.off(); this.wet.start(); this.taken = this.asked = this.coming = this.beads = null; float.delete(this); this.refresh(true); });
    this.wire();
  }
  on(t, n, f, o) { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)); }

  /** The picture behind the letters, if there is one a shader can read. */
  get picture() { const s = this.wet && !this.blind && sourceOf(this.el, this.own.source); return s && PICTURES[s.tagName] ? s : null; }

  bend(b, o, dpr) {
    const source = this.picture, wet = this.wet && !!source;
    this.halt?.(); this.halt = null; this.flows = wet;
    for (const e of [this.view, this.tint, this.pic, this.cast]) e.style.display = wet ? 'none' : '';
    this.canvas.style.display = wet ? '' : 'none';
    this.el.classList.toggle('lg-liquid', wet); this.el.classList.toggle('lg-letters', !wet || !!this.beads || !!this.due);
    if (wet) { this.halt = inPortions(this.cutting(b, o, dpr)); return; }
    this.beads = this.due = null; float.delete(this); super.bend(b, o, dpr);
  }

  /** Cuts the word into beads. What is on the screen stays as it is until the new ones are ready: first the plain text, later the old word. */
  *cutting(b, o, dpr) {
    if (config.engine === 'copy') this.picture?.decode?.().catch(() => {});      // Safari and Firefox unpack it meanwhile, and not when the letters are done
    // the field is smooth, and exact between its pixels as well: 140 of them for the height of a letter are plenty
    const k = Math.min(2, dpr, 140 / b.size, Math.sqrt(9e5 / (b.w * b.h))), { W, H, far, soft, opt: { bezel } } = yield* this.outline(b, o, k), data = new Float32Array(W * H * 4);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (!x && !(y & 31)) yield;
      data[i * 4] = far[i];
      data[i * 4 + 1] = ((soft[x < W - 1 ? i + 1 : i] - soft[x ? i - 1 : i]) * k) / 2;
      data[i * 4 + 2] = ((soft[y < H - 1 ? i + W : i] - soft[y ? i - W : i]) * k) / 2;
    }
    const cut = yield* cutUp((x, y) => far[Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))], b.w, b.h, bezel);
    const sum = new Float32Array(cut.sum.length * 4); cut.sum.forEach((v, i) => { sum[i * 4] = v; });
    const h = profiles[o.profile] || profiles.drop, table = new Float32Array(1024), e = 1e-3;
    for (let i = 0; i < 256; i++) { const t = Math.min(1 - e, Math.max(e, i / 255)); table[i * 4] = h(i / 255); table[i * 4 + 1] = (h(t + e) - h(t - e)) / (2 * e); }
    yield;
    const { wet } = this, give = () => { wet.floats('F', W, H, data); wet.floats('S', cut.W, cut.H, sum); wet.floats('L', 256, 1, table); };
    const beads = new Beads(cut.seeds, b.size, { x: 0, y: 0, w: b.w, h: b.h }), fresh = !this.beads;
    // a new word is not seen yet, so what cannot be done in pieces is at least done one after the other
    if (fresh) { give(); yield true; if (config.engine === 'copy') { this.hand(this.picture); yield true; } this.b0 = b; this.place(true, beads); yield true; }
    const source = this.picture; if (!source) { this.refresh(true); return; }
    this.halt = null; this.opt = { ...this.o, bezel }; this.b0 = b; this.cut = cut; this.beads = beads;
    const xs = this.beads.list.map((o) => o.hx), ys = this.beads.list.map((o) => o.hy); this.ink = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    if (!fresh) give();
    this.place(true); this.take(source); if (this.blind) return;
    this.el.classList.add('lg-letters'); float.add(this);
    const then = this.due; this.due = null; if (then) then(); else this.draw();
  }
  shine(...a) { if (!this.flows) super.shine(...a); }
  paint() { super.paint(); this.dye = null; }
  apply(o) { if (!this.flows) return super.apply(o); if (this.beads) { this.opt = { ...o, bezel: this.opt.bezel }; this.swap(); this.draw(); } }
  /** Has another picture taken the place of the one behind the letters? */
  swap() { const s = this.picture; if (s && s !== this.source) { this.take(s); this.place(true); } }

  /** The canvas is larger than the text, so there is room to roll about, but no larger than the picture. */
  place(force, beads = this.beads) {
    const s = this.picture; if (!s || !beads) return;
    const b = this.b0, p = this.pane.getBoundingClientRect(), r = s.getBoundingClientRect(), k = p.width / b.w || 1, room = b.size * 2.4;
    const box = { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k }, was = this.over;
    if (!force && was && ['x', 'y', 'w', 'h'].every((n) => Math.abs(was[n] - box[n]) < 0.3)) return;
    this.over = box;
    const x = Math.floor(Math.max(-room, Math.min(0, box.x))), y = Math.floor(Math.max(-room, Math.min(0, box.y)));
    const w = Math.ceil(Math.min(b.w + room, Math.max(b.w, box.x + box.w)) - x), h = Math.ceil(Math.min(b.h + room, Math.max(b.h, box.y + box.h)) - y), was2 = this.area;
    if (force || !was2 || was2.x !== x || was2.y !== y || was2.w !== w || was2.h !== h) {
      const q = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(5e6 / (w * h))) * this.sharp, c = this.canvas, W = Math.round(w * q), H = Math.round(h * q);
      if (c.width !== W) c.width = W; if (c.height !== H) c.height = H; this.area = { x, y, w, h, q: c.width / w, m: Math.min(q, Math.sqrt(1.4e6 / (w * h))) };
      Object.assign(c.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      Object.assign(beads.room, { x: Math.max(x, box.x), y: Math.max(y, box.y), w: Math.min(w, box.w), h: Math.min(h, box.h) });
    }
    if (!force) this.draw();
  }

  /** Takes the picture in; if another one was there, the new one fades in over it. */
  take(source) {
    if (this.source !== source) {
      this.source?.removeEventListener('load', this.fresh); this.source?.removeEventListener('loadeddata', this.fresh); this.reel?.(); this.reel = this.lent = null; this.source = source; this.taken = null;
      this.fresh = () => { if (!this.dead) { this.take(this.source); this.draw(); } };
      source.addEventListener('load', this.fresh); source.addEventListener('loadeddata', this.fresh);
      this.box2?.disconnect(); this.box2 = new ResizeObserver(() => this.place()); this.box2.observe(source);
      // a page that fades one picture into another often puts a new element in the old one's place
      this.nest?.disconnect(); this.nest = new MutationObserver(() => { if (!this.dead && this.beads) { this.swap(); this.draw(); } }); if (source.parentNode) this.nest.observe(source.parentNode, { childList: true });
    }
    if (source.tagName === 'VIDEO') {
      // a film brings its pictures by itself, and between two of them there is nothing to do
      this.reel ||= follow(source, () => { if (this.dead || !this.beads) return; if (this.lent || !this.taken || source.readyState < 2) this.take(source); else this.wet.picture(source, true); if (!this.busy) this.draw(); });
      const still = shownOf(source); if (!still || (still !== source && this.lent === still)) return;
      this.lent = still === source ? null : still;                        // only its poster so far
    }
    const pic = this.lent || source, key = pic.currentSrc || pic.src || 'canvas', [w, h] = PICTURES[pic.tagName](pic), film = pic.tagName === 'VIDEO'; let ok;
    if (!w || (key === this.taken && pic.tagName === 'IMG')) return;
    if (pic.complete === false) return;                                   // on a slow line its size is known long before the rest; 'load' calls again
    const large = Math.max(w, h) > this.wet.most, it = this.coming?.key === key ? this.coming : this.beside(pic) || (this.taken && config.engine === 'copy' && pic.decode) ? this.bring(key, pic) : null;
    if (it && it.ok === undefined) { it.wanted = true; return; }
    try {
      ok = !!it?.ok || (!large && this.wet.picture(pic, film, this.wet.tex.C));
      // Safari says no while it is still unpacking the picture, and for a moment after that: ask again a little later
      if (!ok && !large && pic.decode) {
        this.tries = this.asked === key ? this.tries + 1 : 1; this.asked = key;
        if (this.tries < 7) { pic.decode().catch(() => {}).then(() => setTimeout(this.fresh, 40 * this.tries)); return; }
      }
      ok ||= this.wet.picture(smaller(pic, w, h), film, this.wet.tex.C);
    } catch { /* a picture from another site: no shader may look at it */ }
    if (!ok) { this.blind = true; this.refresh(true); return; }
    this.coming?.off(); this.coming = null;
    this.wet.turn(); if (this.taken || this.bare) { this.before = this.now; this.fade = 0; animate(this); }
    this.taken = key; this.asked = null; this.now = {}; this.bare = false;
  }

  /**
   * Unpacking a large photo takes fifty milliseconds, and the page stands still meanwhile. Chromium does it beside the
   * page if it gets the file itself, which is in its cache by now. Safari and Firefox do it when they are asked to, and
   * hand the picture over quickly after that.
   */
  beside(pic) { return config.engine === 'live' && !!window.createImageBitmap && pic.tagName === 'IMG' && Math.max(...PICTURES.IMG(pic)) <= this.wet.most; }
  /** { ok }: undefined until it is there, false where that is not possible. */
  bring(key, pic) {
    if (this.coming?.key === key) return this.coming;
    this.coming?.off();
    const it = this.coming = { key };
    it.done = new Promise((end) => {
      it.off = () => { it.halt?.(); end(false); };
      if (!this.beside(pic)) { pic.decode().catch(() => {}).then(() => end(false)); return; }
      fetch(key, { mode: 'same-origin', cache: 'only-if-cached' }).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b, { premultiplyAlpha: 'none' })).catch(() => null).then((map) => {
        if (!map || this.coming !== it || this.dead) { map?.close(); end(false); return; }
        const { wet } = this; it.halt = inPortions((function* () { yield* wet.strips(map, 'C'); map.close(); end(true); })(), 3);
      });
    }).then((ok) => { it.ok = ok; if (it.wanted && this.coming === it && !this.dead) this.fresh(); });
    return it;
  }
  /** Gets the picture ready that will be behind the letters next, so that nothing has to wait once it is there. */
  async ahead(pic) {
    await pic.decode?.().catch(() => {}); if (!this.wet || this.dead || !pic.naturalWidth) return;
    const key = pic.currentSrc || pic.src; if (this.beside(pic)) { await this.bring(key, pic).done; return; }
    if (config.engine !== 'copy') return;
    // Safari and Firefox unpack it on the spot, so the letters and the glass around them get it one after the other
    await bedAhead(pic); await new Promise((f) => requestAnimationFrame(f));
    this.hand(pic);
  }
  /** Hands it over now, for take() to find. */
  hand(pic) {
    if (pic?.tagName !== 'IMG' || !pic.complete || !pic.naturalWidth || this.dead || this.blind) return;
    const key = pic.currentSrc || pic.src; if (this.coming?.key === key || this.taken === key || Math.max(...PICTURES.IMG(pic)) > this.wet.most) return;
    try { if (this.wet.picture(pic, false, this.wet.tex.C)) this.coming = { key, ok: true, off() {} }; } catch { /* take() will find out */ }
  }

  /** Is there anything to draw with yet? If not, it is asked again in the next frame. */
  get compiled() {
    let ok; try { ok = this.wet.ready; } catch { this.blind = true; this.refresh(true); return false; }
    if (!ok) this.wait ||= requestAnimationFrame(() => { this.wait = 0; this.draw(); });
    return ok;
  }

  draw() {
    const { beads, wet, area: a, opt: o, over, source: s } = this; if (!beads || this.dead || !this.compiled) return;
    if (config.engine === 'copy') this.where = this.pane.getBoundingClientRect();      // asking makes the page lay itself out again, and only copies want to know
    this.bare ||= !this.now; const at = s && fitted(s, over.w, over.h, this.lent || s); if (this.now && at) this.now.box = [over.x + at.x, over.y + at.y, at.w, at.h];
    const { size } = this.b0, { list } = beads, { torch } = this, blur = size * 0.045, rows = this.rows?.length === list.length * 9 ? this.rows : (this.rows = new Float32Array(list.length * 9));
    list.forEach((b, i) => rows.set([b.hx, b.hy, b.x, b.y, b.r, b.m, b.a, b.b, Math.max(b.reach, b.r * 1.6) + blur * 3.4], i * 9));
    const r = (o.light * Math.PI) / 180, t = (this.dye ||= rgba(getComputedStyle(this.tint).backgroundColor));
    wet.draw(rows, {
      area: [a.x, a.y, a.w, a.h], view: [a.x, a.y, 1 / a.q, this.canvas.height], size: [this.b0.w, this.b0.h], melt: [30 / size, this.cut.soft, o.bezel],
      pa: this.now?.box || [0, 0, 1, 1], pb: this.before?.box || [0, 0, 1, 1], has: [this.now?.box ? 1 : 0, this.before?.box ? 1 : 0], fade: this.fade,
      lens: [o.bezel, o.depth, o.gap, o.ior], look: [Math.log2(1 + o.blur), o.saturate, o.rainbow, Math.max(0, Math.min(1, o.amount * (this.seen ?? 1)))], lamp: [Math.cos(r), Math.sin(r), o.shine, o.rim],
      tint: [t[0] / 255, t[1] / 255, t[2] / 255, t[3]], rest: [o.shade, 0.42, blur], torch: [torch.x, torch.y, torch.near, torch.fast], wear: this.lid ? [1, this.lid.saturate, this.lid.bright, this.lid.blur] : [0, 1, 1, 0],
    }, Math.round(a.w * a.m), Math.round(a.h * a.m), this.lid);
    spill(this);
  }

  /**
   * Safari and Firefox: other glass may pass over the letters, and what it shows of them they have to draw themselves.
   * list: all the glass on the same picture, see places() in bed.js, whose corner is at (left, top) in the window.
   * One piece has to do: the one that covers most of the word.
   */
  under(list, left, top) {
    if (!this.beads || !this.area) return;
    const p = this.pane.getBoundingClientRect(), k = p.width / this.b0.w || 1, { ink: i, area: a } = this; let lid = null, most = 0;
    for (const g of list) {
      if (!g.el) continue;
      const x = (g.x + left - p.left) / k, y = (g.y + top - p.top) / k, w = (g.w * g.sx) / k / 2, h = (g.h * g.sy) / k / 2;
      const on = (x0, y0, x1, y1) => Math.max(0, Math.min(x + w, x1) - Math.max(x - w, x0)) * Math.max(0, Math.min(y + h, y1) - Math.max(y - h, y0)), much = on(i.x0, i.y0, i.x1, i.y1) * 1e3 + on(a.x, a.y, a.x + a.w, a.y + a.h);
      if (much > most && above(g.el, this.el)) { most = much; lid = { ...g, x, y, sx: g.sx / k, sy: g.sy / k, blur: g.blur / k }; }
    }
    const key = lid && [lid.x, lid.y, lid.sx * lid.w, lid.sy * lid.h, lid.k * 50, lid.saturate * 50, lid.bright * 50, lid.blur * 5].map((v) => Math.round(v * 20)).join();
    if (key === this.lying) return;
    this.lying = key; this.lid = lid; if (!this.busy) this.draw();
  }

  /** Is there any of this glass in that part of the window? */
  covers(f) {
    const { where: p, b0: { w, size } } = this, k = p.width / w || 1;
    return this.beads.list.some((b) => { const r = (Math.max(b.reach, b.r * 1.6) + size * 0.12) * k, x = p.left + b.x * k, y = p.top + b.y * k; return x + r > f.left && x - r < f.right && y + r > f.top && y - r < f.bottom; });
  }

  /** Where drawing takes too long it gets coarser, and where that does not help the letters lie still. */
  keepUp() {
    const now = performance.now(), gap = now - this.then; this.then = now;
    this.late = Math.max(0, this.late + (gap > 150 ? 2 : gap > 45 ? 1 : -1)); if (this.late < 16) return true;      // a page that is still loading stumbles now and then, that is not it
    this.late = 0;
    if (gap < 150 && this.sharp > 0.55) { this.sharp *= 0.72; this.place(true); return true; }
    this.blind = true; this.refresh(true); return false;
  }

  /* ---- hands ---- */

  /** From the window to px of the text box. */
  point(e) { const p = this.pane.getBoundingClientRect(), k = p.width / (this.b0?.w || p.width) || 1; return { x: (e.clientX - p.left) / k, y: (e.clientY - p.top) / k }; }

  wire() {
    const { el } = this, mine = ({ target: t }) => t instanceof Node && (t === this.source || el.contains(t) || t.contains(el));      // not through a button that lies on top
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
      if (!g && !mine(e)) { this.last = null; this.beckon(null); return; }
      this.beckon(p);
      if (this.last) { this.pass = { x: p.x, y: p.y, from: this.pass?.from || this.last }; animate(this); }
      this.last = p;
    }, { passive: true });
    const up = (e) => {
      const g = this.grip; if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.timer); this.grip = null; delete el.dataset.lgHeld; if (e.pointerType === 'touch') { this.last = null; this.beckon(null); }
      if (g.slow && e.type === 'pointerup') this.tap(g.at);
    };
    this.on(window, 'pointerup', up); this.on(window, 'pointercancel', up);
    this.on(document, 'pointerleave', () => { if (!this.grip) { this.last = null; this.beckon(null); } });
    // Sideways, or after a short wait, the finger plays. Otherwise it scrolls the page.
    this.on(el, 'touchmove', (e) => { if (this.grip && !this.grip.slow && e.cancelable) e.preventDefault(); }, { passive: false });
    this.on(window, 'scroll', () => this.place(), { passive: true, capture: true });
  }
  tap({ x, y }) { this.splash(x, y); }

  /** The light turns towards the hand, and back to where it was once the hand has gone. */
  beckon(at) {
    const h = this.torch, { x0, x1, y0, y1 } = this.ink, far = this.b0.size * 2.2;
    if (at && (at.x < x0 - far || at.y < y0 - far || at.x > x1 + far || at.y > y1 + far)) at = null;      // too far away to be seen in the letters
    if (!at && (!h.here || h.run >= 0)) return;
    if (at && h.near < 0.02) { h.x = at.x; h.y = at.y; }
    h.run = -1; h.here = at ? 1 : 0; if (at) h.at = at;
    animate(this);
  }
  /** Is it still on its way? */
  turning(dt) {
    const h = this.torch, { size } = this.b0, { x0, x1, y0, y1 } = this.ink, from = x0 - size * 0.6, way = x1 - x0 + size * 1.2;
    // a word that has come together with no hand near it: the light passes over it once
    if (h.due && !this.beads.list.some((b) => b.out)) { h.due = false; if (!h.here) { h.run = 0; h.here = 1; h.near = 0; h.x = from; h.y = y0; } }
    if (h.run >= 0) { const t = (h.run = Math.min(1, h.run + dt / 1.5)); h.at = { x: from + way * t * t * (3 - 2 * t), y: y0 + (y1 - y0) * t }; if (t === 1) { h.run = -1; h.here = 0; } }
    if (!h.at) return h.due;
    const dx = h.at.x - h.x, dy = h.at.y - h.y, k = 1 - Math.exp(-dt / 0.08);
    h.x += dx * k; h.y += dy * k; h.near += (h.here - h.near) * (1 - Math.exp(-dt / (h.here ? 0.12 : 0.22)));
    h.fast += (Math.min(1, (Math.hypot(dx, dy) / size) * 2.5) - h.fast) * (1 - Math.exp(-dt / 0.14));
    if (h.run >= 0 || Math.abs(h.here - h.near) > 0.01 || h.fast > 0.01 || Math.hypot(dx, dy) > 0.3) return true;
    h.near = h.here; h.fast = 0; h.at = null; return h.due;
  }

  /** Now, or as soon as the letters are ready for it. Where nothing can flow, or nobody wants it to, nothing happens. */
  when(fn) { if (this.flows && !calm()) { if (this.beads) fn(); else this.due = fn; } return this; }
  /** The letters around (x, y), in px from the top left corner of the text, fly apart into drops. */
  splash(x, y, reach = 1.1, power = 5.2) { return this.when(() => { const s = this.b0.size; this.beads.burst(x, y, s * reach, s * power); this.torch.due = true; this.voice.struck(); animate(this); }); }
  /** The word starts as scattered drops and comes together. */
  gather() { this.el.classList.add('lg-letters'); return this.when(() => { this.beads.scatter(); this.torch.due = true; this.beads.loose = []; this.draw(); animate(this); }); }

  tick(dt) {
    const { beads, pass } = this; if (!beads || this.dead) return false;
    if (!this.compiled) return !!this.beads;
    if (!this.keepUp()) return false;
    if (pass) beads.sweep(pass.from.x, pass.from.y, pass.x, pass.y, (pass.x - pass.from.x) / dt, (pass.y - pass.from.y) / dt, this.b0.size * (this.grip ? 0.2 : 0.1));
    this.pass = null;
    if (this.fade < 1 && (this.fade = Math.min(1, this.fade + dt / 0.5)) === 1) this.wet.blank(this.wet.tex.B);      // a photo takes up twenty megabytes
    if (beads.loose.length) this.torch.due = true;
    const more = [beads.step(dt), this.turning(dt)].includes(true); this.voice.step(dt);
    this.draw();
    this.busy = more || this.fade < 1; if (!this.busy) this.then = undefined;
    return this.busy;
  }

  destroy() {
    stop(this); this.halt?.(); float.delete(this); this.off.forEach((f) => f()); this.box2?.disconnect(); this.nest?.disconnect(); this.coming?.off(); clearTimeout(this.grip?.timer); cancelAnimationFrame(this.wait); this.reel?.();
    this.source?.removeEventListener('load', this.fresh); this.source?.removeEventListener('loadeddata', this.fresh);
    this.wet?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.el.classList.remove('lg-liquid'); delete this.el.dataset.lgHeld;
    super.destroy();
  }
}
