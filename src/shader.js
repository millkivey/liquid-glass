// Drawing on the graphics card: building programs, handing over pictures and numbers. What is drawn with it is told in
// liquid.js, the letters, in bed.js, everything else that lies on a picture, and in groove.js, the knobs.
import { bendTable } from './optics.js';
import { config, make } from './base.js';

export const HEAD = `#version 300 es
precision highp float;precision highp sampler2D;
`;
/** A box on a canvas. Everything is measured in px of the page, from its top left corner. */
export const QUAD = `${HEAD}uniform vec4 view,box;out vec2 p;
void main(){p=mix(box.xy,box.zw,vec2(gl_VertexID&1,gl_VertexID>>1));gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0,1);}`;

/**
 * One piece of glass, the same as in paint.js, only that here nothing is written down in a map: it is worked out for every
 * pixel on the spot. All lengths are in px of the glass itself, which may be stretched.
 *   spot  where its middle is, and how large one of its px is across and down
 *   form  half its size, how round its corners are, and how round they are when it comes to the direction
 *   lens  how wide its edge is, how much of the bend there is now, how much it draws everything in, and its row in T
 *   part  how far the colours part along the rim, and in how wide a strip
 *   sway  how far the page has been taken along in it, further out and in the middle, see sway.js
 */
export const LENS = `struct Glass{vec4 spot,form,lens;vec2 part;vec4 sway;};
uniform sampler2D T;       // how far glass bends, from the rim to where the flat top begins. Every kind has a row
float rim(vec2 q,vec2 h,float r,out vec2 n){
  vec2 e=abs(q)-h+r,s=vec2(q.x<0.?1.:-1.,q.y<0.?1.:-1.);
  if(min(e.x,e.y)>0.){float l=length(e);n=s*e/l;return r-l;}
  if(e.x>e.y){n=vec2(s.x,0);return r-e.x;}
  n=vec2(0,s.y);return r-e.y;
}
// How far the page has been taken along there. The same formula as in paint.js, freeMap()
vec2 sway(Glass g,vec2 q){
  vec2 u=(q-g.spot.xy)/(g.spot.zw*g.form.xy),e=max(vec2(0),1.-u*u);float f=e.x*e.y;f*=f;
  return (g.sway.xy*(f-f*f)+g.sway.zw*f*f)*g.spot.zw*g.lens.y;
}
// How deep p is inside the glass, in px of the page. to: what is seen there, aside: how far from that blue looks; red looks as far the other way
float bend(Glass g,vec2 p,out vec2 to,out vec2 aside){
  vec2 q=(p-g.spot.xy)/g.spot.zw,n,m;float e=rim(q,g.form.xy,g.form.w,n),d=e;m=n;if(g.form.w>g.form.z)d=rim(q,g.form.xy,g.form.z,m);
  float s=d<g.lens.x?textureLod(T,vec2((clamp(d/g.lens.x,0.,1.)*255.+.5)/256.,g.lens.w),0.).x:0.,t=clamp((d/g.part.y-.68)/.32,0.,1.);
  to=p+(n*s-q*g.lens.z)*g.lens.y*g.spot.zw;aside=vec2(n.y,-n.x)*g.part.x*(1.-t*t*(3.-2.*t))*g.spot.zw;
  return d*length(m*g.spot.zw);
}
float through(Glass g,vec2 p,out vec2 to,out vec2 aside){float d=bend(g,p,to,aside);to-=sway(g,p);return d;}
`;
const ROWS = 32, STILL = [0, 0, 0, 0];

export class Shader {
  constructor(canvas) {
    this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
    if (!this.gl) throw new Error('liquid-glass: no WebGL 2');
    this.canvas = canvas;
  }
  /** At the beginning, and again when the graphics card comes back after it had been taken away. */
  start() {
    const { gl } = this; this.tex = {}; this.units = 0; this.all = []; this.rows = null; this.most = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.side = gl.getExtension('KHR_parallel_shader_compile'); this.able = false;
  }
  /** `later`: it is not needed right away, so nobody has to wait for it. */
  program(text, textures, later) {
    const { gl } = this, p = gl.createProgram();
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => { const s = gl.createShader(type); gl.shaderSource(s, text[i]); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p);
    for (const n of textures) if (!this.tex[n]) this.blank(this.tex[n] = { unit: this.units++ });
    const it = { p, textures, at: {}, ok: false }; if (!later) this.all.push(it); return it;
  }
  /** Where a program is used for the first time, the page may stand still for a moment. So once it draws nothing at all, before it is needed. */
  dry(it) { const { gl } = this; it.dry = true; gl.useProgram(it.p); this.set(it, { view: [1, 1, 1, 0], box: [0, 0, 0, 0] }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  /** An empty texture, in the place of the one that was there. */
  blank(t) {
    const { gl } = this; if (t.id) gl.deleteTexture(t.id);
    t.id = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + t.unit); gl.bindTexture(gl.TEXTURE_2D, t.id);
    for (const [k, w] of [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[w]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  /** Shaders are compiled beside the page, and whoever asks how it went has to wait for them. So the first question is only whether they are done. */
  get ready() { return (this.able ||= this.done(...this.all)); }
  done(...list) {
    const { gl, side } = this; if (list.every((it) => it.ok)) return true;
    if (gl.isContextLost() || (side && list.some(({ p }) => !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR)))) return false;
    for (const it of list) {
      const { p, textures, at } = it; if (it.ok) continue;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p) || 'link');
      gl.useProgram(p);
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
      for (const n of textures) gl.uniform1i(at[n], this.tex[n].unit);
      it.ok = true;
    }
    return true;
  }
  /** Numbers, as half floats: those can be smoothed by any WebGL 2. */
  floats(name, w, h, data) { const { gl } = this, t = this.tex[name]; gl.activeTexture(gl.TEXTURE0 + t.unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data); }
  /** The row of this kind of glass in T, as the shader wants it. It is worked out when somebody asks for it the first time. */
  row(o) {
    const { gl } = this, key = [o.bezel, o.depth, o.gap, o.ior, o.profile].join(), rows = (this.rows ||= new Map()); let at = rows.get(key);
    if (at === undefined) {
      if (!rows.size) this.floats('T', 256, ROWS, new Float32Array(1024 * ROWS));
      at = rows.size < ROWS ? rows.size : rows.get(rows.keys().next().value); if (rows.size === ROWS) rows.delete(rows.keys().next().value);
      const bend = bendTable(o), row = new Float32Array(1024); for (let i = 0; i < 256; i++) row[i * 4] = bend.at((o.bezel * i) / 255);
      gl.activeTexture(gl.TEXTURE0 + this.tex.T.unit); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, at, 256, 1, gl.RGBA, gl.FLOAT, row);
    } else rows.delete(key);                                    // what was asked for last is thrown away last
    rows.set(key, at); return (at + 0.5) / ROWS;
  }
  /**
   * Says where a piece of glass is: name is that of a Glass in the shader.
   * g: { x, y: its middle, sx, sy, w, h, r, k, pull, hue, band, sway, o: { bezel, depth, gap, ior, profile } }, see bed.js.
   */
  glass(program, name, g) {
    const { o } = g, wide = Math.min(Math.max(g.r, o.bezel), g.w / 2, g.h / 2);
    this.set(program, { [name + '.spot']: [g.x, g.y, g.sx, g.sy], [name + '.form']: [g.w / 2, g.h / 2, g.r, wide], [name + '.lens']: [Math.max(0.01, o.bezel), g.k, g.pull, this.row(o)], [name + '.part']: [g.hue, Math.max(0.01, g.band)], [name + '.sway']: g.sway || STILL });
  }
  /** Takes a picture in. False: the browser does not hand it over, not yet or not at all. `small`: with smaller copies of it, for where it is seen from afar or blurred. */
  picture(el, moving, t = this.tex.A, small = !moving) {
    const { gl } = this, ask = !moving && config.engine !== 'live';      // Chromium never refuses, and the question alone can cost it forty milliseconds
    if (ask) gl.getError();
    gl.activeTexture(gl.TEXTURE0 + t.unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    if (ask && gl.getError()) return false;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (small) gl.generateMipmap(gl.TEXTURE_2D);
    return true;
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
  set({ at }, values) {
    const { gl } = this;
    for (const n in values) { const v = [].concat(values[n]); if (!at[n]) continue; if (v.length === 16) gl.uniformMatrix4fv(at[n], false, v); else gl[`uniform${v.length}fv`](at[n], v); }
  }
}

/**
 * A canvas lies from one pixel of the screen to another, or everything in it would be a little soft. Where a px is two or
 * three pixels wide it lies on whole px, because Safari puts it there anyway, and counts them from the corner of the box
 * that cuts the canvas off. `fine`: so many places there are in a px, and `left`, `top`: from where they are counted.
 */
export function grid(el) {
  const d = window.devicePixelRatio || 1, on = (v, scrolled) => Math.round((v + scrolled) * d) / d - scrolled; let left = -scrollX, top = -scrollY;
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e); if (cs.overflow === 'visible' && cs.transform === 'none') continue;
    const r = e.getBoundingClientRect(); left = on(r.left + e.clientLeft - e.scrollLeft, scrollX); top = on(r.top + e.clientTop - e.scrollTop, scrollY); break;
  }
  return { fine: d % 1 ? d : 1, left, top };
}
/** Browsers count in 64ths of a px and cut off what is left. A hair more, or it would be the pixel before. */
export const px = (v) => (v + 0.004).toFixed(4) + 'px';

/**
 * Unpacking a large photo takes a telephone a tenth of a second and more, and the page stands still meanwhile. Chromium does it
 * beside the page if it gets the file itself, which is in its cache by now. null: that is not possible.
 */
export const unpack = (url) => fetch(url, { mode: 'same-origin', cache: 'only-if-cached' }).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b, { premultiplyAlpha: 'none' })).catch(() => null);

/** A copy that fits any graphics card. */
export const smaller = (el, w, h) => { const k = Math.min(1, 4096 / Math.max(w, h)), c = make('', null, 'canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); return c; };
