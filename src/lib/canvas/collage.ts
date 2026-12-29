// The collage, the end of a section (COLLAGE_SECS in timeline.ts, switched off now). The pass is over, the last pair is open at the left edge.
// Then the scroll builds a full-screen collage from all pairs of the section: first the last pair shrinks and goes to its place,
// then the others fly in from the left one by one (18, 19, 20…), each at an angle, and land overlapping. The paper shows through under them,
// and when everything is in place, the collage gets darker edges and the section title. After the stop the collage goes up as a curtain
// (like a close-up), and the rail moves on to the next section.
//
// The layout is uneven but the same for everyone: four rows of different height, pairs of different width, each a little larger than its cell,
// with its own tilt and shift; three pairs are larger (HERO). The randomness comes from a generator with a fixed SEED, so the layout
// depends only on the screen size. Every frame is cropped “cover” to its share of the pair (a little above the middle, where the faces are).
// The frames are taken from the rail sheets: the full one if it has arrived, otherwise the thumbnail. Under the pointer a pair comes forward and straightens,
// the others get darker; scene.ts returns it as hover, and a click opens the work the same way as on the rail.
import { WORKS, SECTIONS } from './works'
import { clamp, sstep, COLLAGE_SECS } from './timeline'
import { program } from './gl'
import { works } from './i18n'
import type { Plane } from './scene'

/** the seed of the layout and the pairs larger than the rest (pair number in the section) */
const SEED = 7, HERO = [2, 9, 13]
/** rows: how many pairs in each and the relative height */
const ROWS = [4, 4, 4, 4], ROW_H = [1.18, 0.86, 1.06, 0.9]
/** the seam inside a pair, pixels; tilt in flight, degrees */
const SEAM = 2, TILT = -7

const VS = `#version 300 es
layout(location=0) in vec2 a;
uniform vec2 uC[4], uScr;   // corners in screen pixels: top left, top right, bottom left, bottom right
out vec2 v;
void main(){ v=a; vec2 p=mix(mix(uC[0],uC[1],a.x),mix(uC[2],uC[3],a.x),a.y); gl_Position=vec4(p.x/uScr.x*2.-1.,1.-p.y/uScr.y*2.,0.,1.); }`
/** a frame: crop uCrop (u0, v0, u1, v1), darkening uDim */
const FS = `#version 300 es
precision highp float;
in vec2 v; uniform sampler2D uT; uniform vec4 uCrop; uniform float uA, uDim; out vec4 o;
void main(){ vec3 c=texture(uT,mix(uCrop.xy,uCrop.zw,v)).rgb*(1.-uDim); o=vec4(c*uA,uA); }`
/** a soft shadow under a pair: the square is uM pixels larger than the pair, the shadow fades outwards from its edge */
const FS_SH = `#version 300 es
precision highp float;
in vec2 v; uniform vec2 uSz; uniform float uM, uA; out vec4 o;
void main(){ vec2 p=v*(uSz+2.*uM)-uM; vec2 d=max(max(-p,p-uSz),0.); float al=uA*(1.-smoothstep(0.,uM,length(d))); o=vec4(vec3(.12,.11,.1)*al,al); }`
/** the paper under the collage and the darker top and bottom edges (under the header and the title) */
const FS_FILL = `#version 300 es
precision highp float;
in vec2 v; uniform float uPaper, uGrad; out vec4 o;
const vec3 BG=vec3(0.953,0.945,0.925);
void main(){
  float g=uGrad*.5*pow(clamp(max(1.-v.y/.2,(v.y-.78)/.22),0.,1.),1.4);
  vec3 c=BG*uPaper; float a=uPaper;
  o=vec4(c*(1.-g),a+(1.-a)*g);
}`

/** a generator with a fixed seed (mulberry32) */
function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const outCubic = (t: number) => { t = clamp(t, 0, 1); return 1 - (1 - t) ** 3 }

/** a pair on the screen: middle, size, tilt (radians) */
interface Box { cx: number; cy: number; w: number; h: number; r: number }
interface Piece { wi: number; ra: number; rb: number; to: Box; z: number; hv: number }

export function createCollage(gl: WebGL2RenderingContext, planes: Plane[]) {
  const P = program(gl, VS, FS), S = program(gl, VS, FS_SH), F = program(gl, VS, FS_FILL)
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  const asp = (wi: number) => WORKS[wi].tall ? 9 / 16 : 3 / 4
  const secs = new Map<number, Piece[]>()
  for (const sec of COLLAGE_SECS) secs.set(sec, WORKS.map((w, wi) => ({ w, wi })).filter(o => o.w.s === sec)
    .map(o => ({ wi: o.wi, ra: asp(o.wi), rb: asp(o.wi), to: { cx: 0, cy: 0, w: 0, h: 0, r: 0 }, z: 0, hv: 0 })))
  let lw = 0, lh = 0

  /** the layout for a screen size: rows of different height, pairs of different width, each larger than its cell, tilted and shifted */
  function layout(W: number, H: number) {
    if (W === lw && H === lh) return
    lw = W; lh = H
    for (const ps of secs.values()) {
      const rnd = rng(SEED), rows: Piece[][] = []
      let i = 0
      for (const n of ROWS) { rows.push(ps.slice(i, i + n)); i += n }
      if (i < ps.length) rows[rows.length - 1].push(...ps.slice(i))
      const sumH = ROW_H.slice(0, rows.length).reduce((a, b) => a + b, 0)
      let y = 0
      rows.forEach((row, ri) => {
        const h = H * ROW_H[ri] / sumH, ws = row.map(() => 0.75 + rnd() * 0.6), sw = ws.reduce((a, b) => a + b, 0)
        let x = 0
        row.forEach((p, j) => {
          const w = W * ws[j] / sw, n = ps.indexOf(p), hero = HERO.includes(n)
          const s = (1.06 + rnd() * 0.1) * (hero ? 1.22 : 1)
          p.to = { cx: x + w / 2 + (rnd() * 2 - 1) * 14, cy: y + h / 2 + (rnd() * 2 - 1) * 12, w: w * s, h: h * s, r: (rnd() * 2 - 1) * 3.2 * Math.PI / 180 }
          p.z = rnd() + (hero ? 1 : 0)
          x += w
        })
        y += h
      })
    }
  }

  const Cs = new Float32Array(8)
  /** four corners of a rectangle (x0..x1, y0..y1 from the middle of b) after a turn by b.r, in screen pixels */
  function corners(b: Box, x0: number, x1: number, y0: number, y1: number, dy: number) {
    const c = Math.cos(b.r), s = Math.sin(b.r)
    const pt = (x: number, y: number, i: number) => { Cs[i] = b.cx + x * c - y * s; Cs[i + 1] = b.cy + x * s + y * c + dy }
    pt(x0, y0, 0); pt(x1, y0, 2); pt(x0, y1, 4); pt(x1, y1, 6)
    return Cs
  }
  /** the “cover” crop of a frame with ratio ia to a rectangle with ratio ta: centred across, a little above the middle in height */
  function crop(ia: number, ta: number): [number, number, number, number] {
    if (ia > ta) { const c = ta / ia; return [0.5 - c / 2, 0, 0.5 + c / 2, 1] }
    const c = ia / ta, t = (1 - c) * 0.3; return [0, t, 1, t + c]
  }
  const tex = (k: number) => (planes[k].t.on ? planes[k].t : planes[k].th).tex.t

  /** where a pair is now: from the start (beyond the left edge, or the open pair on the rail) to its place, k from 0 to 1 */
  function boxAt(p: Piece, from: Box, k: number): Box {
    const t = p.to
    return { cx: from.cx + (t.cx - from.cx) * k, cy: from.cy + (t.cy - from.cy) * k, w: from.w + (t.w - from.w) * k, h: from.h + (t.h - from.h) * k, r: from.r + (t.r - from.r) * k }
  }
  /** how far each pair has flown at assembly K: the last one first, the others in order */
  function flight(n: number, i: number, K: number) {
    const last = i === n - 1, st = last ? 0 : (i + 1) / (n + 1) * 0.8
    return K < st && !last ? -1 : outCubic((K - st) / (last ? 0.25 : 0.2))
  }
  function start(p: Piece, last: boolean, open: Box, H: number): Box {
    if (last) return open
    const h = 0.66 * H, w = h * (p.ra + p.rb) + SEAM
    return { cx: -w / 2 - 60, cy: 0.12 * H + h / 2, w, h, r: TILT * Math.PI / 180 }
  }

  // DOM: the section title over the collage and the white header
  const st = document.createElement('style')
  st.textContent = `
#collage{left:36px;bottom:76px;color:#fff;opacity:0;transition:none}
#collage h2{margin:0;font-weight:400;font-size:clamp(40px,5.2vw,84px);line-height:.95;letter-spacing:-.03em}
#collage p{margin:12px 0 0;font-size:14px;color:#e6e3dc}
html.collage .top,html.collage #ruler,html.collage #hint{--ink:#fff;--mute:#e6e3dc;color:#fff}
html.collage #cap,html.collage #sec,html.collage #tip{visibility:hidden}
#collage-tip{left:0;top:0;padding:5px 9px;background:var(--bg,#f3f1ec);color:#11110f;font-size:13px;white-space:nowrap;opacity:0;transition:opacity .2s}
#collage-tip b{font-weight:400;color:#6f6b64;margin-right:8px}
`
  document.head.appendChild(st)
  const box = document.createElement('div'); box.id = 'collage'; box.setAttribute('aria-hidden', 'true')
  const h2 = document.createElement('h2'), pp = document.createElement('p'); box.append(h2, pp)
  // the caption of the pair under the pointer: number and title, at the bottom left corner of the pair
  const tip = document.createElement('div'); tip.id = 'collage-tip'; tip.setAttribute('aria-hidden', 'true')
  document.querySelector('.ov')!.append(box, tip)
  let tipW = -1
  const root = document.documentElement
  let lastO = '', lastSec = -1, lastCls = false
  /** the section title and the white header; a visibility of the title, dy how far the curtain has moved up, cover the collage has covered the rail (pair captions hide, the header is white) */
  function ui(sec: number, a: number, dy: number, cover: boolean) {
    if (sec !== lastSec && sec >= 0) {
      lastSec = sec
      const ws = WORKS.map((w, i) => [w.s, i] as const).filter(([s]) => s === sec).map(([, i]) => i + 1)
      const two = (x: number) => String(x).padStart(2, '0')
      h2.textContent = SECTIONS[sec]; pp.textContent = `${works(ws.length)} · ${two(ws[0])}–${two(ws[ws.length - 1])}`
    }
    const o = a.toFixed(3) + '|' + Math.round(dy)
    if (o !== lastO) { lastO = o; box.style.opacity = a.toFixed(3); box.style.transform = dy ? `translateY(${Math.round(dy)}px)` : '' }
    if (cover !== lastCls) { lastCls = cover; root.classList.toggle('collage', cover) }
  }

  return {
    /** no collage in the frame: hide the title and bring the header back */
    off() { ui(-1, 0, 0, false); tip.style.opacity = '0' },
    /** the work whose rail sheets are replaced by the collage now (the last pair of the section), or -1 */
    owner(sec: number, K: number) { const ps = secs.get(sec); return ps && K > 0.001 ? ps[ps.length - 1].wi : -1 },
    /** the pair under the pointer (work number) or -1: from top to bottom in drawing order */
    hit(sec: number, mx: number, my: number, W: number, H: number) {
      const ps = secs.get(sec); if (!ps || mx < 0) return -1
      layout(W, H)
      const order = [...ps].sort((a, b) => b.z - a.z)
      for (const p of order) {
        const t = p.to, c = Math.cos(-t.r), s = Math.sin(-t.r), dx = mx - t.cx, dy = my - t.cy
        const x = dx * c - dy * s, y = dx * s + dy * c
        if (Math.abs(x) <= t.w / 2 && Math.abs(y) <= t.h / 2) return p.wi
      }
      return -1
    },
    /**
     * A frame of the collage. K assembly (0..1), O leaving upwards (0..1), open where the open last pair is on the screen (it starts from there),
     * hover the work under the pointer or -1
     */
    draw(sec: number, K: number, O: number, W: number, H: number, open: Box, hover: number) {
      const ps = secs.get(sec)!
      layout(W, H)
      const dy = -O * H * 1.04, n = ps.length
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(vao)
      const full = (prog: typeof P) => { gl.useProgram(prog.p); gl.uniform2f(prog.u.uScr, W, H); gl.uniform2fv(prog.u['uC[0]'], corners({ cx: W / 2, cy: H / 2, w: W, h: H, r: 0 }, -W / 2, W / 2, -H / 2, H / 2, dy)) }
      // the paper shows through under the collage while the pairs fly
      full(F); gl.uniform1f(F.u.uPaper, sstep(0, 0.35, K)); gl.uniform1f(F.u.uGrad, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      // who is where: landed ones by their depth, flying ones on top, the pair under the pointer above all
      const now: { p: Piece; b: Box; k: number; z: number }[] = []
      ps.forEach((p, i) => {
        const k = flight(n, i, K); if (k < 0) return
        p.hv += ((p.wi === hover ? 1 : 0) - p.hv) * 0.2
        const b = boxAt(p, start(p, i === n - 1, open, H), k)
        if (p.hv > 0.001) { b.w *= 1 + 0.06 * p.hv; b.h *= 1 + 0.06 * p.hv; b.r *= 1 - 0.6 * p.hv }
        now.push({ p, b, k, z: k < 1 ? 10 + i : p.z + 20 * p.hv })
      })
      now.sort((a, b) => a.z - b.z)
      const dimAll = hover >= 0 ? 0.55 : 0
      for (const { p, b, k } of now) {
        // the shadow: stronger in flight, barely visible once landed
        const m = 28, sh = 0.22 + 0.3 * (1 - k) + 0.2 * p.hv
        gl.useProgram(S.p); gl.uniform2f(S.u.uScr, W, H)
        gl.uniform2fv(S.u['uC[0]'], corners(b, -b.w / 2 - m, b.w / 2 + m, -b.h / 2 - m + 10, b.h / 2 + m + 10, dy))
        gl.uniform2f(S.u.uSz, b.w, b.h); gl.uniform1f(S.u.uM, m); gl.uniform1f(S.u.uA, sh)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        // the two frames of a pair: widths by their aspect ratios, a seam between them
        gl.useProgram(P.p); gl.uniform2f(P.u.uScr, W, H); gl.uniform1i(P.u.uT, 0); gl.uniform1f(P.u.uA, 1)
        gl.uniform1f(P.u.uDim, dimAll * (1 - p.hv))
        const wa = (b.w - SEAM) * p.ra / (p.ra + p.rb), x0 = -b.w / 2
        for (const [f, a0, a1] of [[0, x0, x0 + wa], [1, x0 + wa + SEAM, b.w / 2]] as const) {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex(p.wi * 2 + f))
          gl.uniform4fv(P.u.uCrop, crop(f ? p.rb : p.ra, (a1 - a0) / b.h))
          gl.uniform2fv(P.u['uC[0]'], corners(b, a0, a1, -b.h / 2, b.h / 2, dy))
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        }
      }
      // the caption of the pair under the pointer
      const hb = now.find(o => o.p.wi === hover)
      if (hb && O < 0.05) {
        if (tipW !== hover) { tipW = hover; tip.innerHTML = ''; const b = document.createElement('b'); b.textContent = String(hover + 1).padStart(2, '0'); tip.append(b, WORKS[hover].t + '  →') }
        const c = corners(hb.b, -hb.b.w / 2, hb.b.w / 2, -hb.b.h / 2, hb.b.h / 2, dy)
        tip.style.transform = `translate(${Math.round(c[4] + 10)}px,${Math.round(Math.min(c[5], H - 40) - 38)}px)`; tip.style.opacity = '1'
      } else tip.style.opacity = '0'
      // darker edges under the header and the title once the collage is in place
      const done = sstep(0.82, 1, K)
      full(F); gl.uniform1f(F.u.uPaper, 0); gl.uniform1f(F.u.uGrad, done); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
      ui(sec, done * (1 - sstep(0, 0.3, O)), dy, K > 0.35 && O < 0.5)
    },
  }
}
