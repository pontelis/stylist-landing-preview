// The Show, the wide shot of a section: the looks of the section stand in a line on paper, cut out of their frames, and the line goes into the depth, into a haze of paper.
// Behind them is a large section title, under it “16 works · 18–33”, under each figure the number of the work.
//
// This is a small 3D scene of its own inside the same WebGL context as the rail, but with its own camera: the world is in metres,
// the floor is y = 0, the line goes to the right and into the depth (SX, SZ), the camera looks along −z.
// The frames of the figures come from the rail sheets (the full frame if it has arrived, otherwise the thumbnail), the masks from public/canvas/fig (fig.ts).
// The section title is drawn into a texture (a 2D canvas with the same font as the page) and stands in the scene BEHIND the figures;
// for screen readers the same text is in the DOM.
//
// A card and a figure are one and the same photo, and one turns into the other before your eyes,
// smoothly and both ways. One number z sets everything (showAt in timeline.ts):
// 0 the cards hang on the rail, 1 the figures stand in the line. On the way to the Show a strip of the rail unfolds into a whole photo, its background melts to the silhouette,
// and the person takes their place in the line; meanwhile the other sheets of the rail leave. Right after the Show the same goes backwards: the figure flies to its
// sheet, its room appears around it, and from there on it is the ordinary rail. A figure and its card are never visible together.
// The corners of the sheet in the 3D scene of the Show turn smoothly into the corners of the rail sheet (both in clip space, x, y and w, so on the way the sheet keeps
// an honest perspective, without a break along the diagonal). Everything depends only on the scroll and not on time, so going up is the same way backwards.
import { WORKS, SECTIONS } from './works'
import { T as tr, works } from './i18n'
import { FIGS } from './fig'
import { clamp, io, sstep, SHOW_SECS } from './timeline'
import { PIN } from './pin'
import { PHONE, POCKET, safe } from './view'
import { photo } from './mid'
import { GPU, program } from './gl'
import type { Plane, Stream } from './scene'
import type { Metrics, Cfg } from './layout'

/** height of a figure in the line, metres */
const HF = 1.7
/** the step of the line: to the right and into the depth, metres */
const SX = PHONE ? 0.2 : 0.55, SZ = PHONE ? 0.8 : 0.9
/** vertical field of view of the camera: 30° */
const F = 1 / Math.tan(15 * Math.PI / 180)
/** the camera at rest: the distance to the first figure and the eye height. Chosen so that the first figure stands from 29% to 85% of the screen height and the horizon (where the line converges) is exactly in the middle */
const CZ = 5.66, EYE = 1.06
/** where across the screen the first figure stands (−1 left edge, 1 right edge): to the left of it is room for the section title */
const X0 = PHONE ? -0.36 : -0.02
/**
 * What part of the height is visible in the frame of a figure. The whole = 1. A figure cropped by the frame from below stands at its real height,
 * and the crop hangs above the floor and dissolves in the paper (as if the feet were in a haze). A sitting figure is lower than standing ones
 */
const SEEN: Record<string, number> = { full: 1, near: 0.97, hem: 0.8, bust: 0.5 }
const SEEN_FRAME: Record<string, number> = { t0109b: 0.95, '0191': 0.64, p0108b2: 0.85 }

/** one figure of the line */
interface Fig {
  wi: number; j: number
  /** the rail sheet the figure lands in during the transition */
  k: number
  /** the frame of the rail sheet (if the figure is cut out of one of the two frames of the pair), otherwise its own stream */
  pl: Plane | null; own: Stream | null; mask: Stream
  /** the size of the figure's sheet in metres: width, height; the bottom of the sheet; the shift of the sheet that puts the figure in its place in the line */
  w: number; h: number; y0: number; dx: number
  /** a crop from below: from which v to which the figure dissolves (0, 0 if the whole of it stands on the floor) */
  cut: [number, number]
  /** the feet: the middle in x from the place in the line and the width, metres; bottom is the height of the bottom of the visible figure */
  fx: number; fw: number; bottom: number
}

/** sheet f of work wi: the figure of the Show is cut out of its frame, and that is what it turns into */
export function hasFig(wi: number, f: number) {
  const w = WORKS[wi], g = FIGS[w.id]
  return SHOW_SECS.includes(w.s) && !w.video && !!g?.frame && w.im.indexOf(g.frame) === f      // if the figure is cut out of another pose (more in works.ts), its sheet on the rail is an ordinary one
}

/**
 * The way of one figure, x from 0 (a card on the rail) to 1 (in the line): first a strip of the rail unfolds into a whole photo (WIDE), almost at once its background
 * starts to melt to the silhouette (ROOM), and the person flies to their place (FLY). Back in another order: the silhouette reaches the rail and the room appears around it.
 * STEP: near figures leave the rail earlier than far ones, RUN: how much of z the way of one takes, HAND: over this much z a figure and its rail sheet, already aligned, swap places
 */
const WIDE = (x: number) => sstep(0, 0.42, x), ROOM = (x: number) => sstep(0.1, 0.92, x), FLY = (x: number) => 0.35 * x + 0.65 * io(x)
const HAND = 0.04, STEP = 0.014, RUN = 1 - HAND - STEP * 15

/** what the Show tells the rail in this frame: how far each sheet and the rail line have dissolved, how far a sheet has moved aside (a share of the screen width) */
export interface ShowRail { hide: (k: number) => number; dx: (k: number) => number; line: number }
/** the rail in this frame, for the flight of the figures: the geometry, where each sheet stands, its haze and how open it is */
export interface RailNow { m: Metrics; cf: { top: Cfg; bot: Cfg }[]; fade: Float32Array; op: Float32Array; ex: number; ey: number }

/** what the Show gives to the captions after a frame */
export interface ShowView {
  sec: number
  /** visibility of the section title, from 0 to 1 */
  t: number
  /** how far the captions of the pair and the rail are hidden */
  c: number
  /** where on the screen the title stands (in CSS pixels): left edge, top, bottom */
  title: [number, number, number]
  /** numbers under the figures: work, x, y, visibility */
  nums: [number, number, number, number][]
}

/** the sheet of a figure in transition: four corners already in clip space */
const MVS = `#version 300 es
layout(location=0) in vec2 a;
uniform vec3 uQ[4];     // x, y, w: top left, top right, bottom left, bottom right
out vec2 v;
void main(){ v=a; vec3 q=uQ[int(a.x+.5)+2*int(a.y+.5)]; gl_Position=vec4(q.xy,0.,q.z); }`
/** the figure: the mask is soft at the edges (hair), and faint spots from the walls of the room are cut off by a threshold. uP how much of its room is visible: 0 only the silhouette, then a halo around it, 1 the whole photo to the edges */
const MFS = `#version 300 es
precision highp float;
in vec2 v; uniform sampler2D uT, uM; uniform float uA, uFog, uBias, uP, uShade; uniform vec2 uCut, uZoom; out vec4 o;
const vec3 BG=vec3(0.953,0.945,0.925);
void main(){
  vec2 q=0.5+(v-0.5)*uZoom;
  vec4 m=texture(uM,q,uBias);
  float fig=smoothstep(.1,.9,m.r);
  if(uCut.y>0.) fig*=mix(1.,smoothstep(uCut.y,uCut.x,q.y),1.-uP);
  float halo=mix(m.g,m.b,uP);
  float room=clamp(halo*(.9+2.6*uP)-(.55-.5*uP),0.,1.)*smoothstep(0.,.25,uP);
  // then the photo opens from the middle to the edges of the card with a soft border: inside it is solid at once, and the neighbours do not show through
  float edge=2.*min(min(v.x,1.-v.x),1.3*min(v.y,1.-v.y));
  room=max(room,smoothstep(0.,.5,edge-mix(1.,-.5,smoothstep(.22,1.,uP))));
  float al=max(fig,room)*uA;
  o=vec4(mix(texture(uT,q,uBias).rgb*uShade,BG,uFog)*al,al);
}`
/** shadows on the floor */
const VS = `#version 300 es
layout(location=0) in vec2 a;
uniform vec4 uR;        // x of the middle, y of the bottom, width, height of the sheet (metres)
uniform float uZ, uFlat;
uniform vec3 uC;        // the camera
uniform vec2 uF;        // F / (W / H), F
out vec2 v;
void main(){
  v=a;
  // the sheet faces the camera; the shadow (uFlat = 1) lies on the floor
  vec3 P=mix(vec3(uR.x+(a.x-.5)*uR.z, uR.y+(1.-a.y)*uR.w, uZ), vec3(uR.x+(a.x-.5)*uR.z, 0., uZ+(a.y-.5)*uR.w), uFlat);
  float dz=uC.z-P.z;
  gl_Position=vec4((P.x-uC.x)*uF.x, (P.y-uC.y)*uF.y, 0., dz);
}`
const FS_SH = `#version 300 es
precision highp float;
in vec2 v; uniform float uA; out vec4 o;
void main(){ float r=length((v-.5)*2.); float al=uA*pow(clamp(1.-r,0.,1.),1.8); o=vec4(vec3(.17,.15,.13)*al,al); }`
/** the title: a square in screen pixels with a text texture (alpha is already multiplied into the colour) */
const TVS = `#version 300 es
layout(location=0) in vec2 a; uniform vec4 uRect; uniform vec2 uScr; out vec2 v;
void main(){ v=a; vec2 p=uRect.xy+a*uRect.zw; gl_Position=vec4(p.x/uScr.x*2.-1., 1.-p.y/uScr.y*2., 0., 1.); }`
const TFS = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D uT; uniform float uA; out vec4 o;
void main(){ o=texture(uT,v)*uA; }`

/** sections that have the Show, and their figures in the order of works */
export function figsOf(sec: number) {
  return WORKS.map((w, wi) => ({ w, wi, f: FIGS[w.id] })).filter(o => o.w.s === sec && o.f?.frame)
}

type Ask = (src: string, mip: boolean, fill: [number, number, number, number], near: () => number, limit: number) => Stream

export function createShow(gl: WebGL2RenderingContext, planes: Plane[], ask: Ask, secs: number[], at: (sec: number) => number, lastC: () => number, all: boolean) {
  const P = program(gl, MVS, MFS), PS = program(gl, VS, FS_SH), T = program(gl, TVS, TFS)
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  // The figures of every section. The mask files travel only when the rail has come closer to the Show than NEAR steps (and are dropped farther than KEEP)
  const NEAR = 10, KEEP = 16
  const rows = new Map<number, Fig[]>()
  for (const sec of secs) {
    const c = () => 2 * at(sec) - 1.5
    rows.set(sec, figsOf(sec).map((o, j) => {
      const f = o.f, fr = f.frame!, bb = f.bb!, [iw, ih] = f.size!, k = o.w.im.indexOf(fr)
      // the rail sheet where the figure will land: its frame, and if it is cut out of another pose, the sheet of that pose
      const mi = k >= 0 ? k : Math.max(0, o.w.more?.findIndex(a => a.includes(fr)) ?? 0)
      const near = () => Math.abs(c() - lastC()) + j * 0.15
      const seen = SEEN_FRAME[fr] ?? SEEN[f.kind], bh = bb[3] - bb[1]
      const h = HF * seen / bh, w = h * iw / ih, cutOff = bb[3] > 0.995
      // the bottom of the visible figure: on the floor, and for one cropped by the frame at the height of what the frame did not show
      const bottom = cutOff ? HF * (1 - seen) : 0
      const foot = f.foot ?? [bb[0], bb[2]]
      const dx = (0.5 - (bb[0] + bb[2]) / 2) * w
      return {
        wi: o.wi, j, k: o.wi * 2 + mi, pl: k >= 0 ? planes.find(p => p.wi === o.wi && p.f === k)! : null,
        own: k >= 0 ? null : ask(photo(fr, POCKET), true, [243, 241, 236, 255], near, NEAR),
        // the mask of a figure whose frame is on the rail is shared with the rail sheet (scene.ts loads it both for the Show and for the sheet)
        mask: (k >= 0 ? planes[o.wi * 2 + k].fm : null) ?? ask(`/canvas/fig/${fr}.png`, true, [0, 0, 0, 255], near, NEAR),
        w, h, y0: bottom - (1 - bb[3]) * h, dx,
        cut: cutOff ? [bb[3] - 0.16 * bh, bb[3]] : [0, 0],
        fx: ((foot[0] + foot[1]) / 2 - (bb[0] + bb[2]) / 2) * w, fw: (foot[1] - foot[0]) * w, bottom,
      }
    }))
  }

  // The section title in a texture. Redrawn when the font size changes or the web font has arrived
  const TRACK = -0.025      // letter spacing, the same as --lb in canvas.css
  const title = { tex: gl.createTexture()!, key: '', w: 0, h: 0, sec: -1 }
  let fontsReady = false
  void document.fonts?.ready.then(() => { fontsReady = true; title.key = ''; GPU.puts++ })
  const lines = (sec: number) => { const n = tr(SECTIONS[sec]), i = n.lastIndexOf(' '); return i > 0 ? [n.slice(0, i), n.slice(i + 1)] : [n] }
  const family = () => getComputedStyle(document.documentElement).getPropertyValue('--f').trim() || 'sans-serif'
  function paintTitle(sec: number, fs: number, dpr: number) {
    const key = `${sec}|${fs}|${dpr}|${fontsReady}`
    if (key === title.key) return
    title.key = key; title.sec = sec
    const cv = document.createElement('canvas'), x = cv.getContext('2d')!, ls = lines(sec), px = fs * dpr
    const font = `500 ${px}px ${family()}`
    x.font = font
    const track = (x as CanvasRenderingContext2D & { letterSpacing?: string })
    const tracking = () => { if ('letterSpacing' in x) track.letterSpacing = `${(TRACK * px).toFixed(1)}px` }
    tracking()
    const lh = px * 1.0, wd = Math.ceil(Math.max(...ls.map(l => x.measureText(l).width)) + px * 0.1)
    cv.width = wd; cv.height = Math.ceil(lh * ls.length + px * 0.25)
    x.font = font; tracking(); x.fillStyle = '#111110'; x.textBaseline = 'alphabetic'
    ls.forEach((l, i) => x.fillText(l, px * 0.02, lh * i + px * 0.86))
    title.w = cv.width / dpr; title.h = cv.height / dpr
    gl.bindTexture(gl.TEXTURE_2D, title.tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  /** the font size of the title: a quarter of the screen height, but the longest line is no wider than 45% of the screen */
  const measureCv = document.createElement('canvas').getContext('2d')!
  function titleSize(sec: number, W: number, H: number) {
    measureCv.font = `500 100px ${family()}`
    const w100 = Math.max(...lines(sec).map(l => measureCv.measureText(l).width)) * (1 + TRACK)
    return Math.round(Math.min(H * 0.25, (PHONE ? W - 32 : W * 0.446 - 40) / w100 * 100))
  }

  /** the photo of a figure: the full frame of the sheet, and until it arrives the thumbnail */
  const photoOf = (f: Fig): Stream | null => f.own ? (f.own.on ? f.own : null) : f.pl!.t.on ? f.pl!.t : f.pl!.th.on ? f.pl!.th : null
  /** without a mask the figure would be a rectangle of a room: wait for it, the sheet stays on the rail meanwhile */
  const ready = (f: Fig) => f.mask.on && !!photoOf(f)
  /** how much of its way a figure has covered: 0 still hangs as a card, 1 stands in the line */
  const leave = (f: Fig, z: number) => clamp((z - f.j * STEP - HAND) / RUN, 0, 1)

  return {
    /** memory: the masks and the Show's own frames are dropped when the rail has gone farther from it than KEEP */
    keep() {
      if (all) return
      for (const [sec, figs] of rows) if (Math.abs(2 * at(sec) - 1.5 - lastC()) > KEEP) for (const f of figs) if (f.own) { f.mask.free(); f.own.free() }
    },
    /**
     * What the rail should do. A sheet whose figure has left the rail is hidden entirely: its photo flies with the figure. The second frames of pairs and works without a figure dissolve
     * in the paper, the previous works leave to the left, the rail line fades out
     */
    rail(sec: number, z: number): ShowRail {
      const figs = rows.get(sec)!, off = new Set<number>(), wait = new Set<number>()
      for (const f of figs) if (ready(f)) (leave(f, z) > 0 ? off : wait).add(f.k)
      const rest = sstep(0, 0.2, z), first = 2 * WORKS.findIndex(w => w.s === sec), away = (PHONE ? -1.2 : -0.62) * io(clamp(z / 0.62, 0, 1))
      return { hide: k => off.has(k) ? 1 : k < first ? +(z > 0.62) : wait.has(k) ? 0 : rest, dx: k => k < first ? away : 0, line: sstep(0.05, 0.4, z) }
    },
    /**
     * A frame of the Show. z how far the figures have gone from the cards of the rail (0) to their line (1), side on which side of the stop of the Show the page is (−1 the way in, 1 the way out),
     * eye the gaze after the pointer (−1..1), W and H the screen size in CSS pixels, dpr the density of the canvas
     */
    draw(sec: number, z: number, side: number, eye: [number, number], W: number, H: number, dpr: number, rl: RailNow): ShowView {
      const figs = rows.get(sec)!, asp = W / H
      // the camera: on the way in and out it is a little farther and higher, it drives up to the stop
      const a = io(1 - z)
      // phone: the figures stand under the title, between it and the bottom bar of the browser; on a low screen the camera moves back and they get smaller
      const fs = titleSize(sec, W, H), CZr = PHONE ? 1.7 * F * H / 2 / Math.min(0.42 * H, safe() * 0.9 - 96 - fs * 2.25 - 40) : CZ
      const cz = CZr + 1.2 * a, up = PHONE ? ((safe() - 96) / (H / 2) - 1) * CZr / F : EYE      // phone: the feet of the first figure stand a little above the bottom bar of the browser
      const C: [number, number, number] = [-X0 * cz * asp / F + eye[0] * 0.14, up + 0.12 * a - eye[1] * 0.06, cz]
      const toScr = (x: number, y: number, zz: number): [number, number, number] => {
        const dz = C[2] - zz
        return [W / 2 * (1 + (x - C[0]) * F / asp / dz), H / 2 * (1 - (y - C[1]) * F / dz), dz]
      }

      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(vao)

      // The title: behind the figures, on the left. On a large screen it rises from below with the page on the way in, when the previous works have already left; on a phone it appears in place.
      // On the way out it leaves first: the cards will take its place
      const t = side > 0 ? sstep(0.62, 0.95, z) : PHONE ? sstep(0.6, 0.95, z) : sstep(0.35, 0.6, z)
      paintTitle(sec, fs, dpr)
      const tx = (PHONE ? 13 : 34) - (side > 0 ? 1 - t : 0) * W * 0.08, ty = Math.round((PHONE ? safe() * 0.1 : H * 0.17) - (PHONE ? Math.max(0, PIN.show) : PIN.show))
      gl.useProgram(T.p); gl.uniform2f(T.u.uScr, W, H); gl.uniform4f(T.u.uRect, tx, ty, title.w, title.h)
      gl.uniform1f(T.u.uA, t); gl.uniform1i(T.u.uT, 0)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, title.tex)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      // the figures: far ones first, so that near ones lie on top (no depth buffer, the masks have soft edges)
      const items = figs.map(f => {
        const x = f.j * SX, zz = -f.j * SZ, dist = C[2] - zz, w = leave(f, z)
        const fog = clamp((dist - C[2]) * 0.045, 0, 0.42)   // far figures sink into the paper but stay readable
        // al: visibility in the line; while a figure is still on the rail, it shows over its sheet and matches it point for point
        return { f, x, z: zz, dist, al: 1 - 0.25 * clamp((dist - C[2]) / 14, 0, 1), show: clamp((z - f.j * STEP) / HAND, 0, 1), fog, bias: Math.min(3.2, (dist - C[2]) * 0.32), e: 1 - FLY(w), wide: 1 - WIDE(w), room: 1 - ROOM(w) }
      }).filter(o => o.show > 0 && ready(o.f)).sort((p, q) => p.z - q.z)

      // shadows on the floor under the figures that stand on it in full: they appear when a figure takes its place
      gl.useProgram(PS.p); gl.uniform3fv(PS.u.uC, C); gl.uniform2f(PS.u.uF, F / asp, F); gl.uniform1f(PS.u.uFlat, 1)
      for (const o of items) if (!o.f.cut[1] && o.e < 0.25) {
        gl.uniform4f(PS.u.uR, o.x + o.f.fx, 0, o.f.fw * 1.5 + 0.34, 0.55); gl.uniform1f(PS.u.uZ, o.z + 0.02)
        gl.uniform1f(PS.u.uA, 0.3 * o.al * (1 - o.fog) * (1 - sstep(0, 0.25, o.e))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      // corners of a rail sheet in clip space: the same formula as in the vertex shader of a sheet (VS in shaders.ts), divided by D
      const { m } = rl, yTop = H / 2 - m.topPx
      const railQ = (top: Cfg, bot: Cfg, au: number, av: number) => {
        const s = Math.pow(av, 1.5), c = top.map((v, i) => v + (bot[i] - v) * s), lx = (au - 0.5) * c[3]
        const px = c[0] + lx * Math.cos(c[2]), py = yTop - av * m.ph, pz = c[1] - lx * Math.sin(c[2]), d = m.D - pz
        return [(rl.ex * d + (px - rl.ex) * m.D) * 2 / W / m.D, (rl.ey * d + (py - rl.ey) * m.D) * 2 / H / m.D, d / m.D]
      }
      const Q = new Float32Array(12)
      gl.useProgram(P.p); gl.uniform1i(P.u.uT, 0); gl.uniform1i(P.u.uM, 1)
      for (const o of items) {
        const f = o.f, e = o.e, src = photoOf(f)!
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex.t)
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, f.mask.tex.t)
        // corners in the scene of the Show (the sheet faces the camera, all four are at one depth, so w = 1) and on the rail. The middle of the sheet goes between them in a straight line (e),
        // and the size and the turn change earlier (wide): a narrow strip has time to become a whole photo before its background melts, and its edges do not cut the silhouette
        const x0 = o.x + f.dx - f.w / 2, dz = C[2] - o.z, pl = planes[f.k], { top, bot } = rl.cf[f.k]
        const R = [0, 1, 2, 3].map(i => railQ(top, bot, i & 1, i >> 1)), S = [0, 1, 2, 3].map(i => [(x0 + (i & 1) * f.w - C[0]) * F / asp / dz, (f.y0 + (1 - (i >> 1)) * f.h - C[1]) * F / dz, 1])
        for (let n = 0; n < 3; n++) {
          const r = (R[0][n] + R[1][n] + R[2][n] + R[3][n]) / 4, q = (S[0][n] + S[1][n] + S[2][n] + S[3][n]) / 4
          for (let i = 0; i < 4; i++) Q[i * 3 + n] = q + (r - q) * e + (S[i][n] - q) + (R[i][n] - r - S[i][n] + q) * o.wide
        }
        gl.uniform3fv(P.u['uQ[0]'], Q)
        // on the rail a sheet shows its middle (a narrow strip) and is slightly zoomed in when open; the shadow of the turn is like that of a sheet
        const op = rl.op[f.k], zx = top[3] / (m.pw * pl.kw) * (1 - 0.04 * op), zy = 1 - 0.04 * op
        gl.uniform2f(P.u.uZoom, 1 + (zx - 1) * o.wide, 1 + (zy - 1) * o.wide)
        gl.uniform1f(P.u.uShade, 1 + (0.84 + 0.16 * Math.cos(top[2]) - 1) * o.wide)
        gl.uniform1f(P.u.uP, o.room); gl.uniform1f(P.u.uA, (o.al + (1 - o.al) * e) * o.show)
        gl.uniform1f(P.u.uFog, o.fog + (rl.fade[f.k] - o.fog) * e); gl.uniform1f(P.u.uBias, o.bias * (1 - e)); gl.uniform2f(P.u.uCut, f.cut[0], f.cut[1])
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      gl.activeTexture(gl.TEXTURE0)
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST)

      // numbers: under the feet (or under the bottom of a cropped figure), smaller and paler in the distance; they appear when a figure has taken its place
      const nums = figs.map(f => {
        const [sx, sy, dz] = toScr(f.j * SX + f.fx, f.bottom, -f.j * SZ)
        const al = sstep(0.8, 2, dz) * (1 - clamp((dz - C[2]) * 0.04, 0, 0.35)) * (ready(f) ? sstep(0.93, 1, leave(f, z)) : 0)
        return [f.wi, Math.round(sx), Math.round(sy + 10 + 60 / dz), +al.toFixed(3)] as [number, number, number, number]
      })
      // phone: the line is tighter, and the number of a far figure would fall on the clothes of a near one: such a number is not shown
      if (PHONE) nums.forEach((n, i) => { for (const f of figs) if (f.j < figs[i].j) { const [x0, y0] = toScr(f.j * SX - f.w * 0.2, f.bottom, -f.j * SZ), [x1] = toScr(f.j * SX + f.w * 0.2, f.bottom, -f.j * SZ); if (n[1] > x0 - 8 && n[1] < x1 + 8 && n[2] < y0 + 6) n[3] = 0 } })
      return { sec, t, c: sstep(0, 0.22, z), title: [tx, ty, ty + title.h], nums }
    },
  }
}

/** Captions of the Show in the DOM: the title for screen readers, the line “16 works · 18–33” under the title, numbers under the figures. */
export function createShowUI(secs: number[]) {
  const two = (n: number) => String(n).padStart(2, '0')
  const st = document.createElement('style')
  st.textContent = `
#show{left:0;top:0;width:100%;height:100%;opacity:0}
#show p{position:absolute;font-size:var(--s);white-space:nowrap}
#show .n{position:absolute;left:0;top:0;font-size:var(--s);white-space:nowrap;will-change:transform,opacity}
html{--sh:0}
html #cap,html #sec,html #tip{filter:opacity(calc((1 - var(--cu,0)) * (1 - var(--sh))))}
`
  document.head.appendChild(st)
  const box = document.createElement('div'); box.id = 'show'
  const h = document.createElement('h2'); h.className = 'sr'
  const p = document.createElement('p'); p.className = 'm'
  box.append(h, p)
  document.querySelector('.ov')!.appendChild(box)
  const nums = new Map<number, HTMLElement>()
  for (const s of secs) for (const o of figsOf(s)) {
    const e = document.createElement('span'); e.className = 'n m'; e.textContent = two(o.wi + 1); e.setAttribute('aria-hidden', 'true')
    box.appendChild(e); nums.set(o.wi, e)
  }
  const root = document.documentElement
  let shown = -1, last = ''
  return {
    update(v: ShowView | null) {
      const ts = (v ? v.t : 0).toFixed(3), cs = (v ? v.c : 0).toFixed(3)
      if (ts + cs !== last) { last = ts + cs; root.style.setProperty('--sh', cs); box.style.opacity = v ? '1' : '0'; p.style.opacity = ts }
      if (!v) return
      if (v.sec !== shown) {
        shown = v.sec
        const ws = WORKS.map((w, i) => [w.s, i] as const).filter(([s]) => s === v.sec).map(([, i]) => i + 1)
        h.textContent = tr(SECTIONS[v.sec])
        p.textContent = `${works(ws.length)} · ${two(ws[0])}–${two(ws[ws.length - 1])}`
        for (const [wi, e] of nums) e.style.display = WORKS[wi].s === v.sec ? '' : 'none'
      }
      p.style.left = (v.title[0] + 8).toFixed(0) + 'px'; p.style.top = (v.title[2] + 14).toFixed(0) + 'px'
      for (const [wi, x, y, a] of v.nums) {
        const e = nums.get(wi)!
        e.style.opacity = String(a); e.style.transform = `translate3d(${x}px,${y}px,0) translateX(-50%)`
      }
    },
  }
}
