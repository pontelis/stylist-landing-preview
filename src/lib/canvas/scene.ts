// The scene: all sheets of the rail, the relief, video and layers of look breakdowns in one WebGL context.
// Scene coordinates are screen pixels from its centre (x right, y up, z towards the viewer).
import { WORKS, type Layer } from './works'
import { SER_W, serOf, serPx } from './closeup'
import { PIN } from './pin'
import { PHONE, TOUCH, POCKET, LITE, vh, dots, playVideo, unload } from './view'
import { clamp, io, sstep, NW, railAt, bdAt, cuEdge, showAt, showRail, collageAt, xlAt, partsOf, ROWS, SHOW_SECS, SHOW_STOPS, SPREADS, spreadEdge } from './timeline'
import { proj, measure, cfg, TH, YAW, LEAD, MARGIN, RAIL, FIN_OFF, FIN_ROW, FIN_ROWS, FIN_SLOT, FIN_OPEN, FIN_TURN, EDGE, TALL, type Metrics, type Cfg } from './layout'
import { VS, FS, LVS, LFS, CVS, CFS } from './shaders'
import { program, texture, sheet, videoTexture, GPU, type Fill, type Tex } from './gl'
import { createLoader } from './load'
import { photo } from './mid'
import { createShow, hasFig, type ShowView, type ShowRail } from './show'
import { createCollage } from './collage'
import { createField, type Pose } from './field'
import { createHanger, HOLD } from './hanger'
import { createBreakdown } from './breakdown'
import { largeOf, place, cover, rowPanels, rowLayout, rowPlace, type Panel, type RowView } from './xl'

const BG = [0.953, 0.945, 0.925] as const
const NP = NW * 2
/** a sheet without a photo: the colour of paper, the same as PAPER in the shader */
const PAPER: Fill = [226, 223, 216, 255]
/** the entrance: the whole rail with its sheets comes in from the right and brakes, and the sheets sway from that. way is the path in window widths (at least), run its time in seconds */
const ENTER = { way: 1.1, run: 1.7 }
/** memory: a full frame and a depth map travel to a sheet when it is closer than NEAR rail steps to the middle of the screen, and are dropped when it is farther than KEEP */
const NEAR = LITE ? 3 : PHONE ? 5 : POCKET ? 7 : 10, KEEP = LITE ? 4 : PHONE ? 6 : POCKET ? 9 : TOUCH ? 11 : 16      // phones and tablets have less memory, and a phone has only one sheet open
/** and the photos themselves are smaller on a phone: a sheet there is at most 720 canvas pixels wide. A tablet needs the full frame */
const WIDE = POCKET ? LITE ? 560 : 800 : LITE ? 800 : 0
/** depth and masks stand 8 places behind the photos in the queue, so they have their own limit: they travel to sheets closer than two steps */
const RICH = 10
/** a sheet is open (not a strip under the pointer) while it is closer to the middle than this many steps: a pair is open on a large screen, one sheet on a phone */
const OPEN = PHONE ? 0.6 : 1
/**
 * the change of poses (more in works.ts): hold how many seconds a sheet keeps a pose, out how long it takes to fade to paper before the next one; it appears like any photo, in 0.7 s.
 * keep: beyond this many rail steps the frames of other poses leave graphics memory (only the open pair needs them)
 */
const POSE = { hold: 4.2, out: 0.35, keep: 5, rest: 0.6 }
/** a soft stop: fast at first, smooth at the end */
/** the live pin: how much scrolling inside a pin raises and lowers the gaze (a share of how far the eye follows the pointer); 0 switches it off.
 *  In a look breakdown the gaze moves four times less: garments hang over the photo there, and a large move would show light edges around them */
const GAZE = 0.55

/** what came from the person for this frame */
export interface Input {
  /** scroll in screens */
  u: number
  mx: number; my: number; inside: boolean
  /** the gaze set directly (-1..1) instead of the pointer: only for checks */
  eyeLock: [number, number] | null
  /** a 3D stop (d3.ts) covers the whole canvas: compute, but do not draw */
  hidden?: boolean
  /** draw every frame even if nothing has changed: the quality governor is measuring whether the graphics card keeps up (quality.ts) */
  full?: boolean
}
/** a silent loop: while the pair is open, every new video frame is uploaded to the texture; at is the time of the uploaded frame */
export interface Loop { src: string; tex: WebGLTexture; el: HTMLVideoElement | null; at: number; /** the browser reported a new frame; empty until it has done so at least once */ fresh?: boolean }
/** a sheet texture that travels through the loading queue: on = in memory now; free drops it and puts the file back in the queue */
export interface Stream { tex: Tex; on: boolean; /** what share of the file has arrived, from 0 to 1 */ part: number; free(): void }
/** a frame on the rail: wi the work, f its place in the pair (0 left, 1 right), kw the width of an open sheet in shares of the usual one */
export interface Plane {
  wi: number; f: 0 | 1; kw: number
  /** a thumbnail (arrives first and stays), the full frame and the depth map (live only near the open pair), garment masks, a loop for video works */
  th: Stream; t: Stream; d: Stream | null; m: Stream | null; loop: Loop | null
  /** show from 0 to 1: how far the photo has appeared on the sheet; deep turns on the relief in the same way once the depth map has arrived */
  show: number; deep: number
  /** more poses of the same look (a frame and its depth map); pose which one is on the sheet now (0 is the main frame), hold how many seconds it has been there, out the sheet is fading before a change */
  alt: { t: Stream; d: Stream }[]; pose: number; hold: number; out: boolean
  /** a section with the Show (hasFig in show.ts): the mask of the figure cut out of this frame */
  fm: Stream | null
}
/** a sheet in the frame: top and bottom edge, x of its middle on the screen, how far it is lowered into its finale row (in scene pixels) and half its width on the screen; x0 is sx without the hanger shift */
export interface Sheet { top: Cfg; bot: Cfg; sx: number; dy: number; hw: number; x0: number }
/** what the scene gives to the captions after a frame */
export interface View {
  m: Metrics; cf: Sheet[]
  /** the smoothed scroll and the position on the rail */
  us: number; r: number
  /** a look breakdown: the number of the work whose breakdown is open or closing (-1 if there has been none yet), how open it is as is and smoothed, at the top of the sheet and at the bottom */
  bdW: number; bdT: number; bt: number; bb: number
  /** the eye in pixels */
  ex: number; ey: number
  /** a breakdown with volume (breakdown.ts): where on the screen the point of garment l of work wi is; rest: the place without the gaze, the label stands by it. null if the garment is flat */
  pin: (wi: number, l: Layer, rest: boolean) => [number, number] | null
  /** number of the sheet under the pointer, or -1 */
  hover: number
  /** the finale: how far it has opened (from 0 to 1) and how many times the frame is shrunk now */
  fin: number; z: number
  /** the close-up: number of the work (-1 if none) and how open it is, from 0 to 1 */
  cuW: number; cuT: number
  /** the close-up curtain: top and bottom edge on the screen in shares of the height (0 top, 1 bottom) */
  cuTop: number; cuBot: number
  /** a large work (xl.ts): number of the work (-1 if none), how open it is, and the edges of its sheets on the screen in shares: left, top, right, bottom */
  xl: { w: number; t: number; box: [number, number, number, number]; row: RowView | null }
  /** the Show (the wide shot of a section): what it has drawn, for the captions; null if it is not there now */
  sh: ShowView | null
  /** the field of frames (field.ts): the sheets on the screen (left, right, top, bottom edge); null while there is no field */
  box: [number, number, number, number][] | null
  /** in this frame the sheets of the field landed back on the rail */
  landed: boolean
  /** the frame was drawn anew; false: the previous one stayed on the screen, the new one would be no different */
  fresh: boolean
}
/** the close-up of work wi: the face strip and its depth map travel when the pair is near; deep turns on the relief once the map has arrived */
interface Close { wi: number; t: Stream; d: Stream; deep: number }

export function createScene(cv: HTMLCanvasElement, opts: { preserve: boolean; calm: boolean; all: boolean; slow: number; /** this many first sheets are visible on the first screen: their photos travel before everything else */ first: number }) {
  const ctx = cv.getContext('webgl2', { antialias: !LITE, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: opts.preserve })
  if (!ctx) return null
  const gl = ctx
  const P = program(gl, VS, FS), L = program(gl, LVS, LFS), C = program(gl, CVS, CFS)
  const mesh = sheet(gl, 40, 54), quad = sheet(gl, 1, 1)
  const lvao = gl.createVertexArray()!, lbuf = gl.createBuffer()!
  gl.bindVertexArray(lvao); gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)

  let m = measure(innerWidth, vh()), top0 = m.topPx, D0 = m.D
  let vidOver = -1
  let us = 0, time = 0, pmx = 0, wasInside = false, bdW = -1, bdT = 0, bdB = 0, bdG = 1, lastC = 0, first = true, entering = false
  // parked: the rail waits beyond the right edge until its place has shown from under the start screen (main.ts, RAIL_AT); te seconds since the entrance began
  let parked = false, te = 0, enterX = 0
  // the finale: fin how open, zs the scale of the frame; lit the work under the pointer, dim how much the others have faded
  let fin = 0, zs = 1, lit = -1, dim = 0
  // the close-up: which work and how open it is
  let cuW = -1, cuT = 0, cuTop = 1, cuBot = 1
  /** quality: a share of the full canvas resolution on each side (quality.ts) */
  let q = 1
  /** how many seconds ago the canvas was drawn; Infinity: the next frame is always drawn (same) */
  let shotAge = Infinity
  /** the same for a frame of the field (sameField) */
  let wallAge = Infinity

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  const noMask = texture(gl, true, [0, 0, 0, 255], aniso)
  const planes: Plane[] = [], waits: Promise<void>[] = []
  // Files travel in a queue: the next one taken is the one whose sheet is closer to the middle of the screen now,
  // and sheets farther than limit rail steps wait until the page comes closer. In the check mode (all) everything travels at once and nothing is dropped.
  const loader = createLoader(4, opts.slow, PHONE && !opts.all)
  const stream = (src: string, mip: boolean, fill: Fill, near: () => number, limit: number, now = false, later?: () => boolean, spare?: () => 'now' | 'idle' | 'wait'): Stream => {
    const tex = texture(gl, mip, fill, aniso)
    let first: (() => void) | null = null
    waits.push(new Promise<void>(res => { first = res }))
    // only photos and masks are downsized: depth maps hold numbers per pixel, and a close-up fills the whole screen
    const wide = mip && !src.includes('/close/') ? WIDE : 0
    const ask = () => loader.add({ src, near, wide, later, spare, first: now, part: now ? x => { o.part = x } : undefined, limit: opts.all ? Infinity : limit, done: im => { if (im) { tex.put(im); im.close(); o.on = true } first?.(); first = null } })
    const o: Stream = { tex, on: false, part: 0, free() { if (o.on) { tex.drop(); o.on = false; ask() } } }
    ask()
    return o
  }
  // the field of frames: the second state of the canvas. Frames of a section that stands large in the field travel first
  const field = createField()
  let rowLive = -1
  // Thumbnails farther than AHEAD sheets from the middle of the screen are not needed until the person gets there, opens “All works” (wish: the hand is already on the button) or comes near the finale.
  // Until then they travel one at a time and only when the network is free, and while the person is on the start screen (roam is still false) they do not travel at all
  const AHEAD = PHONE ? 10 : 24
  let roam = false, wish = false
  WORKS.forEach((w, wi) => w.im.forEach((id, f) => {
    const k = planes.length, dist = () => !f && field.wants(wi) ? 1 : Math.abs(k - lastC)
    // the mask of a figure is needed by the Show of its section: it travels when the Show or its sheet is near
    const toShow = () => SHOW_SECS.includes(w.s) ? Math.abs(2 * showRail(w.s) - 1.5 - lastC) + 1 : Infinity
    planes.push({
      wi, f: f as 0 | 1, kw: w.tall ? TALL : 1, show: 0, deep: 0,
      // Every sheet needs a thumbnail (400 px tall): it is enough for a far strip, for the field and for the whole row in the finale. Near ones travel first, far ones as spare files (AHEAD);
      // in the field every work has one frame, the left one, so there the right ones wait for the left ones.
      // A full frame travels only to sheets near the open pair, right after their thumbnails
      th: stream(`/canvas/thumb/${id}.webp`, true, PAPER, () => dist() * 0.5 + (f && field.on() ? NP : 0), Infinity, k < opts.first, () => dist() > 5,
        () => opts.all || wish || field.mode() !== 'rail' || lastC > NP - 30 || Math.min(dist(), toShow()) < AHEAD ? 'now' : roam ? 'idle' : 'wait'),
      t: stream(photo(id, POCKET), true, PAPER, () => dist() + 1, NEAR, k < opts.first, () => dist() > 1.6),
      // a depth map is needed only by an open sheet: it travels after all the photos that are on the screen now (+8).
      // A video has none: its frame changes, and the map would stay the same
      d: w.video ? null : stream(`/canvas/depth/${id}.jpg`, false, [128, 128, 128, 255], () => dist() + 8, RICH, false, () => true),
      // only works with a look breakdown have garment masks
      m: partsOf(wi) ? stream(`/canvas/mask/${id}.png`, true, [0, 0, 0, 255], () => dist() + 8, RICH) : null,
      loop: w.video ? { src: `/canvas/video/${id}.mp4`, tex: videoTexture(gl), el: null, at: -1 } : null,
      // other poses travel only to the open pair and its neighbours, after the full frames; the right sheet changes its pose half a period later than the left one
      alt: (w.more?.[f] ?? []).map(a => ({ t: stream(photo(a, POCKET), true, PAPER, () => rowLive === wi ? 2 : dist() + 2, 4, false, () => true), d: stream(`/canvas/depth/${a}.jpg`, false, [128, 128, 128, 255], () => dist() + 9, 11, false, () => true) })),
      pose: 0, hold: f ? -POSE.hold / 2 : 0, out: false,
      fm: hasFig(wi, f) ? stream(`/canvas/fig/${id}.png`, true, [0, 0, 0, 255], () => Math.min(dist() + 3, toShow()), NEAR) : null,
    })
  }))
  // close-ups: the files travel when the pair of their work is closer than two works to the middle of the screen, after its frames and depth
  const closes: Close[] = []
  WORKS.forEach((w, wi) => {
    if (!w.cu) return
    const dist = () => Math.abs(wi * 2 + 0.5 - lastC)
    closes.push({ wi, deep: 0, t: stream(`/canvas/close/${w.cu}.webp`, true, PAPER, () => dist() + 3, 4), d: stream(`/canvas/close/depth/${w.cu}.jpg`, false, [128, 128, 128, 255], () => dist() + 9, 4) })
  })
  // large works: their own frames travel when the pair is closer than two works; until all have arrived the pair stays a pair (deep from 0 to 1)
  const larges = WORKS.flatMap((w, wi) => {
    const L = w.xl && !PHONE ? largeOf(wi) : null; if (!L) return []
    const dist = () => Math.abs(wi * 2 + 0.5 - lastC)
    return [{ wi, on: 0, deep: 0, panels: L.panels.map(p => ({
      p, t: p.src ? stream(`/canvas/xl/${p.src}.webp`, true, PAPER, () => dist() + 2, 5) : null,
      d: p.depth ? stream(`/canvas/${p.depth}.jpg`, false, [128, 128, 128, 255], () => dist() + 6, 9) : null,
    })) }]
  })
  for (const r of ROWS) larges.push({ wi: r.from, on: 0, deep: 0, panels: rowPanels(r).map(p => ({ p, t: null, d: null })) })
  /** a row of works: how open each strip is, where they stand, and which work is open (−1 if none) */
  let rowO: number[] = [], rowV: RowView | null = null
  let xlL: (typeof larges)[number] | undefined, xlW = -1, xlT = 0, xlBox: [number, number, number, number] = [0, 0, 1, 1]
  // the Show: its own figure masks travel when the rail comes near the first pair of the section
  const show = createShow(gl, planes, stream, SHOW_SECS, showRail, () => lastC, opts.all)
  let shS = -1, shZ = 0, shD = 0      // section, z and side (showAt)
  // a breakdown with volume (breakdown.ts): on these sheets a garment lifts not as a flat cut-out but in its own shape
  const vol = createBreakdown(gl, stream, WORKS.flatMap((w, wi) => partsOf(wi) ? w.im.map((id, f) => ({ id, k: wi * 2 + f, kw: w.tall ? TALL : 1 })) : []), k => Math.abs(k - lastC), opts.all)
  const volOn = (k: number) => vol.has(k) && planes[k].t.on && !planes[k].pose && planes[k].show > 0.99
  // the collage at the end of a section (collage.ts): section, assembly, leaving upwards; colHov the work under the pointer on the collage
  const collage = createCollage(gl, planes)
  let kS = -1, kK = 0, kO = 0, colHov = -1
  if (opts.all) loader.pump()      // in the check mode there are no frames until everything has arrived; live, the first frame starts the queue: it knows where the page stands
  // the rail as clothes on hangers (hanger.ts), only under a pointer: on phones and tablets there is no hand above the rail, it hangs as usual; over is the sheet under the pointer in the previous frame
  const hanger = createHanger(planes.map(p => p.kw))
  let over = -1
  /** phone: the rail counts as moving while it passes more than RUSH sheets per second, and REST seconds after that: heavy work waits and clips stand still during this time; still is how many seconds the rail has been calm */
  const RUSH = 0.15, REST = 0.15
  let still = REST
  const moving = () => PHONE && still < REST
  const eye: [number, number] = [0, 0]
  // every sheet has its own bottom: it catches up with the top on a spring of slightly different stiffness
  const cl = new Float32Array(NP), vl = new Float32Array(NP), kk = new Float32Array(NP)
  for (let k = 0; k < NP; k++) { const v = Math.sin(k * 91.7 + 3.1) * 43758.5453; kk[k] = (0.07 + 0.05 * (v - Math.floor(v))) * (PHONE ? 2 : 1) }      // on a phone the bottom lags half as much: there it felt like a delay behind the finger
  // every sheet in this frame: how open it is (0 a strip, 1 open) and its haze; sr what the Show tells the rail
  const opK = new Float32Array(NP), fadeK = new Float32Array(NP)
  /** where a sheet is on the screen in this frame: left and right edge of the top, the top (for pointer hits in the finale) */
  const hitL = new Float32Array(NP), hitR = new Float32Array(NP), hitY = new Float32Array(NP)
  let sr: ShowRail | null = null

  function resize() {
    const W = innerWidth, H = vh(), dpr = dots() * q
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT)   // a new size clears the canvas to black: paint it with paper at once
    m = measure(W, H); top0 = m.topPx; D0 = m.D; shotAge = wallAge = Infinity
    return m
  }

  /** the finale in two rows: how far the lower row has stepped back on the way to its place (zero at the start and at the end of the way) */
  const behind = () => m.ws * 1.3 * 4 * fin * (1 - fin)

  /** phone, the finale: a sheet travels from the rail to its place in a row and opens a little, there are many rows, and each starts from the left margin */
  const row = (q: Cfg, k: number, kw: number) => {
    const to = [(EDGE - m.W / 2) / m.fit + (FIN_SLOT[k] + 0.5) * m.finStep, 0, TH * FIN_TURN, m.pw * kw * FIN_OPEN]
    for (const i of [0, 2, 3]) q[i] += (to[i] - q[i]) * fin
  }

  /** A row of works: the strip under the pointer opens; without a pointer (a tablet) the strips open in turn while the page moves through the pin */
  function rowStep(inp: Input, dt: number, settle: boolean) {
    const r = ROWS.find(r => r.from === xlW); if (!r || xlT <= 0) { rowO = []; rowV = null; rowLive = -1; return }
    if (!rowO.length) rowO = Array(r.n).fill(0)
    if (xlT > 0.9) {
      const v = rowV ?? rowLayout(r.from, rowO, m.W, m.H), y = (PIN.row - 0.06) / 0.9
      // while the row is still coming out from under the “Piece and look” block, the strips stand even
      const on = inp.hidden || inp.u < r.stop - 0.07 ? -1 : inp.inside ? v.x.findIndex((x, i) => inp.mx < x + v.w[i]) : y > 0 && y < 1 ? Math.floor(y * r.n) : -1
      rowLive = on < 0 ? -1 : r.from + on
      const k = settle ? 1 : 1 - Math.exp(-dt * 6.5)
      rowO = rowO.map((o, i) => { const to = +(i === on), q = o + (to - o) * k; return Math.abs(q - to) < 0.0005 ? to : q })
    }
    rowV = rowLayout(r.from, rowO, m.W, m.H)
  }

  /** the “Piece and look” block (piece.ts) covers at least a part of the canvas */
  const spreads = (u: number) => SPREADS.some(o => { const [a, l] = spreadEdge(u, o); return a > 0 && l < 1 })

  /** A time step: where the rail has come, how far the bottoms of the sheets lag, where the eye looks, which sheet is under the pointer. */
  function step(inp: Input, dt: number, settle: boolean) {
    const { W, H, ph, sp } = m
    const f = settle ? 1 : Math.min(dt * 60, 2)
    // the first frame: the rail stands where the page is at once, and the entrance plays only from the very top
    if (first) { us = inp.u; parked = entering = !settle && !opts.calm && inp.u < 0.5; te = 0 }
    if (!settle) { time += dt; if (!parked) te += dt }
    // the rail has no spring of its own: u is already smoothed by the common spring of the page (scroll.ts), mosaics, tapes and captions follow it too
    us = inp.u
    const r = railAt(us)
    fin = io(clamp(r - NW, 0, 1)); zs = 1 + (m.fit - 1) * fin
    // phone: on the first screen the rail hangs lower, under the name, and rises on the way to the first work; in the finale, where there are many rows
    // and the frame is shrunk a lot, the camera moves farther back, otherwise perspective would stretch the outer sheets
    if (PHONE) { m.topPx = top0 + m.drop * (1 - io(clamp(r, 0, 1))); m.D = D0 / (1 + (m.fit - 1) * fin * (1 - field.F())) }
    const { D, topPx } = m, c = 2 * r - 1.5 + PIN.pan
    // a look breakdown: bdW remembers the work after closing too, while the bottom of the layers (bdB) is still catching up with the top
    const [bw, bv] = bdAt(us)
    if (bw >= 0 && bw !== bdW) { bdW = bw; bdB = 0 }
    // the breakdown masks are cut from the main frame: while a sheet of this work shows another pose or is still appearing, the garments wait (bdG from 0 to 1)
    let wait = false
    if (bv > 0) for (const pl of planes) if (pl.wi === bw && pl.alt.length) { if (settle) { pl.pose = 0; pl.out = false } else if (pl.pose || pl.show < 0.6) wait = true }
    bdG = settle ? 1 : wait && bdT < 0.02 ? 0 : bdG + (+!wait - bdG) * Math.min(1, 0.12 * f)      // the garments still lie flat: waiting can start at once, without a smooth descent
    bdT = bv * bdG; bdB = settle ? bdT : bdB + (bdT - bdB) * Math.min(1, 0.09 * f)
    { const [w, a, b] = cuEdge(us); cuW = w; cuTop = 1 - a; cuBot = 1 - b; cuT = Math.max(0, a - b)
      // after its end the tape of the series moves with the page (closeup.ts): the bottom of the curtain follows its bottom edge, otherwise a stretched edge of the face would show under the last frame
      if (!PHONE && w >= 0 && PIN.ser >= 1 && PIN.cu > 0) { cuBot = Math.min(cuBot, Math.max(0, 1 - PIN.cu / H)); cuT = Math.max(0, cuBot - cuTop) } }
    if (PIN.out > 0 && PIN.out < 1) { cuW = PIN.outW; cuTop = 0; cuT = cuBot = 1 - PIN.out }      // the tape has left, the edge of the curtain follows its bottom edge
    { const [w, t] = xlAt(us); xlW = w; xlT = 0; xlL = larges.find(x => x.wi === w)
      for (const L of larges) {
        if (!opts.all && Math.abs(L.wi * 2 + 0.5 - lastC) > KEEP) for (const x of L.panels) { x.t?.free(); x.d?.free() }
        const got = L.panels.every(x => !x.t || x.t.on), gotD = L.panels.every(x => !x.d || x.d.on)
        L.on = settle ? +got : got ? Math.min(1, L.on + dt / 0.6) : 0; L.deep = settle ? +gotD : gotD ? Math.min(1, L.deep + dt / 0.5) : 0
        if (L.wi === w && PIN.xl !== w) xlT = t * io(L.on)
      } }
    rowStep(inp, dt, settle)
    ;[shS, shZ, shD] = showAt(us)
    sr = shS >= 0 && shZ > 0 ? show.rail(shS, shZ) : null
    ;[kS, kK, kO] = collageAt(us)
    show.keep(); vol.keep(PHONE || TOUCH ? 3.5 : KEEP)
    for (const cl of closes) {
      if (!opts.all && Math.abs(cl.wi * 2 + 0.5 - lastC) > KEEP) { cl.t.free(); cl.d.free() }
      cl.deep = settle ? +cl.d.on : cl.d.on ? Math.min(1, cl.deep + dt / 0.5) : 0
    }
    let tx = 0, ty = 0
    if (inp.eyeLock) { eye[0] = inp.eyeLock[0]; eye[1] = inp.eyeLock[1] }
    else {
      const sway = settle || opts.calm ? 0 : 1
      // a finger has no pointer: the sheet itself turns the gaze while it crosses the screen, and at rest it breathes a little (more in a breakdown, where the volume shows)
      if (PHONE) { const k = sway * (1 + 2.4 * bdT); tx = 0.6 * Math.sin(2 * Math.PI * c) * (opts.calm ? 0 : 1) + k * 0.16 * Math.sin(time * 0.7); ty = k * 0.1 * Math.cos(time * 0.53) }
      const gx = (inp.inside ? clamp((inp.mx - W / 2) / (W * 0.5), -1, 1) : 0) * 0.85 + sway * 0.15 * Math.sin(time * 0.7)
      const gy = (inp.inside ? clamp((inp.my - (topPx + ph / 2)) / (H * 0.5), -1, 1) : 0) * 0.85 + sway * 0.10 * Math.cos(time * 0.53)
      const ke = settle ? 1 : Math.min(1, 0.07 * f)
      eye[0] += ((PHONE ? tx : gx) - eye[0]) * ke; eye[1] += ((PHONE ? ty : gy) - eye[1]) * ke
    }
    if (settle || (inp.inside && !wasInside)) pmx = inp.mx
    wasInside = inp.inside
    const vx = clamp(inp.mx - pmx, -60, 60); pmx = inp.mx; still = !settle && dt > 0 && Math.abs(c - lastC) > RUSH * dt ? 0 : still + dt; lastC = c
    loader.pump(); loader.flush(moving())
    if (settle || te > ENTER.run) parked = entering = false      // a frame at rest does not play the entrance
    // at the start the rail is shifted to the right and makes room for the name; in the finale all of it comes back and stands in the centre of the screen
    const shift = PHONE ? (EDGE - W / 2 - cfg(m, 1, 0, 0)[0] + m.ws * Math.cos(TH) / 2) * (1 - io(clamp(r, 0, 1))) : -W * LEAD * (1 - io(clamp(r, 0, 1))) + (m.pw + m.gap + NP / 2 * sp + MARGIN) * fin
    // the entrance: how far the rail still has to go, in its steps. At the beginning both the line and the first sheet are beyond the right edge, at any window width. In the field the sheets fly from their places on the rail
    const far = entering && !field.on() ? Math.max(W * ENTER.way, W / 2 + m.pw - cfg(m, 1.5, shift, 0)[0]) / sp * Math.pow(1 - clamp(te / ENTER.run, 0, 1), 3) : 0
    enterX = far * sp
    hanger.step(m, dt, { c: c - far, shift, bd: bdT, hover: over, inside: inp.inside, mx: inp.mx, vx, fin, z: zs, quiet: TOUCH || PHONE || !!sr || field.on(), settle: settle || first, calm: opts.calm })
    const cf: Sheet[] = [], nearShow = SHOW_STOPS.some(st => Math.abs(us - st) < 1)
    let hover = -1, best = 1e9
    vidOver = -1
    for (let k = 0; k < NP; k++) {
      const pl = planes[k]
      // the sheet has gone far: the full frame and the depth leave graphics memory, the thumbnail stays
      if (!opts.all && Math.abs(k - c) > KEEP && !(pl.f === 0 && field.wants(pl.wi))) { pl.t.free(); pl.d?.free(); pl.m?.free() }
      if (!opts.all && pl.fm && Math.abs(k - c) > KEEP && Math.abs(2 * showRail(WORKS[pl.wi].s) - 1.5 - c) > KEEP) pl.fm.free()
      // other poses live even shorter: once the sheet is POSE.keep steps away, their frames are dropped and it returns to the main one
      if (!opts.all && pl.alt.length && Math.abs(k - c) > POSE.keep) { for (const a of pl.alt) { a.t.free(); a.d.free() } pl.pose = 0; pl.out = false }
      // the change of poses: while the pair is open and stands still, a sheet keeps a pose for POSE.hold seconds, fades to paper and shows the next one.
      // On the way to a breakdown (home) the sheet fades the same way and brings the main frame back, and in the breakdown the pose does not change any more
      if (pl.alt.length && !settle) {
        const home = (pl.wi === bw && bv > 0) || !!pl.fm && nearShow      // a sheet that turns into a figure keeps the main frame: the mask is cut from it
        const n = pl.alt.length + 1, ni = home ? 0 : (pl.pose + 1) % n, ready = ni ? pl.alt[ni - 1].t.on : pl.t.on
        if (!opts.calm && (Math.abs(k - c) < (PHONE ? 0.35 : 0.75) || rowLive === pl.wi) && fin === 0 && !home) { if (!moving()) pl.hold += dt }
        else if (!pl.out) pl.hold = pl.f ? -POSE.hold / 2 : 0
        if (home) pl.out = pl.pose > 0
        // on a phone the pose changes only when the rail has stood still for POSE.rest seconds. If it moves while the sheet is fading, the sheet comes back
        else if (pl.hold > POSE.hold && ready) pl.out = pl.out ? !moving() : !PHONE || still > POSE.rest
        if (pl.out) { pl.show -= dt / POSE.out; if (pl.show <= 0) { pl.show = 0; pl.deep = 0; pl.pose = ni; pl.hold = 0; pl.out = false } }
      }
      // a photo appears on the sheet when the thumbnail or the full frame has arrived; the relief turns on when the depth map of the pose on the sheet has arrived
      const got = pl.th.on || pl.t.on, gotD = !!(pl.pose ? pl.alt[pl.pose - 1].d : pl.d)?.on
      if (!pl.out) pl.show = settle ? +got : Math.min(1, pl.show + (got ? dt / (moving() ? 0.25 : 0.7) : 0))      // on the move a photo appears faster, so that no paper goes past
      pl.deep = settle ? +gotD : gotD ? Math.min(1, pl.deep + dt / 0.5) : 0
      const ck = c - far
      // the place of a sheet on the rail; in the finale gaps appear between works and sections.
      // The camera sees the end of a row from the side, and strips turned equally would look different in width:
      // wider on the left, narrower on the right. So in the finale every strip is turned further by the angle at which the camera looks at it
      // If the finale has two rows, the sheets of the lower row also go down under the upper one (dy), and on the way they step back (back) to pass behind the upper row and not through it
      const off = FIN_OFF[k] * sp * fin + (sr ? sr.dx(k) * W : 0), dy = FIN_ROW[k] * m.rowDy * fin, back = FIN_ROW[k] * behind()
      const at = (t: number): Cfg => { const q = cfg(m, t, shift, bdT, pl.kw); if (PHONE && fin) row(q, k, pl.kw); q[0] += off; q[1] -= back; q[2] -= Math.atan(q[0] / D) * fin; return q }
      if (settle || first) { cl[k] = ck; vl[k] = 0 }
      else {
        const top0 = at(k - ck), sx0 = W / 2 + top0[0] * D / (D - top0[1]) * zs
        const near = inp.inside ? Math.exp(-Math.pow((sx0 - inp.mx) / 90, 2)) : 0
        vl[k] = (vl[k] + (ck - cl[k]) * kk[k] * f - vx / sp * 0.012 * near) * Math.pow(0.80, f); cl[k] += vl[k] * f
        cl[k] = clamp(cl[k], ck - 0.5, ck + 0.5)          // the bottom of a sheet lags by half a step at most
      }
      const top = at(k - ck), bot = at(k - cl[k])
      hanger.pose(m, k, k - ck, top, bot)
      if (pl.wi === bdW) { const sd = pl.f ? 1 : -1; top[2] += sd * YAW * io(bdT); bot[2] += sd * YAW * io(bdB) }   // in a breakdown the pair opens at an angle to the viewer
      const sc = D / (D - top[1]) * zs, sx = W / 2 + top[0] * sc, hw = top[3] * Math.cos(top[2]) * 0.5 * sc + 4, y0 = topPx - RAIL + (RAIL + dy) * zs
      // a sheet that is already under the hand keeps it with a margin of HOLD and does not argue with its neighbours
      const mine = k === over && hanger.free() > 0.5, away = Math.abs(inp.mx - sx) - (mine ? HOLD : 0), rank = mine ? -1 : away
      if (inp.inside && Math.abs(k - ck) > OPEN && away < hw && inp.my > y0 && inp.my < y0 + ph * zs && rank < best) { best = rank; hover = k }
      hitL[k] = sx - hw; hitR[k] = sx + hw; hitY[k] = y0
      // the pointer is over the video of an open pair: a click will pause it
      if (inp.inside && pl.loop && Math.abs(k - ck) <= OPEN && Math.abs(inp.mx - sx) < hw && inp.my > y0 && inp.my < y0 + ph * zs) vidOver = pl.wi
      // how open a sheet is (its width as a strip) and how the room appears: for a pair coming to the middle the room appears; in the finale everything is as usual
      opK[k] = clamp((cfg(m, k - ck, shift, bdT, pl.kw)[3] - m.ws) / (m.pw * pl.kw - m.ws), 0, 1)
      cf.push({ top, bot, sx, dy, hw: hw - 4, x0: sx - hanger.slide(k) * sc })
    }
    if (cuT > 0.05 || !!sr || fin > 0.05 || xlT > 0.05 || inp.hidden) vidOver = -1
    // The finale: the pointer hits not a narrow strip but a whole work. The zone of a work is both its strips, widened to the middle
    // of the gap to its neighbours in the same row, and in height from the rail to the label under the sheets. This leaves no dead gaps between the strips,
    // and the row that parts under the pointer does not start to flicker: the zone of the chosen work is 8 px wider
    if (fin > 0.5) {
      hover = -1
      if (inp.inside) {
        const zone = (w: number) => {
          const a = 2 * w, row = FIN_ROW[a]
          let L = Math.min(hitL[a], hitL[a + 1]), R = Math.max(hitR[a], hitR[a + 1])
          if (w > 0 && FIN_ROW[a - 2] === row) L = Math.min(L, (L + Math.max(hitR[a - 2], hitR[a - 1])) / 2)
          if (w < NW - 1 && FIN_ROW[a + 2] === row) R = Math.max(R, (R + Math.min(hitL[a + 2], hitL[a + 3])) / 2)
          const pad = w === lit && dim > 0.3 ? 8 : 0
          return inp.mx >= L - pad && inp.mx < R + pad && inp.my > hitY[a] - 14 - pad && inp.my < hitY[a] + ph * zs + (PHONE ? 8 : 40) + pad
        }
        if (lit >= 0 && lit < NW && zone(lit)) hover = 2 * lit
        else for (let w = 0; w < NW; w++) if (zone(w)) { hover = 2 * w; break }
        // the hanger opens the one of the two sheets that is under the hand; an open one keeps it with a margin of HOLD
        if (hover >= 0 && !TOUCH && !PHONE) { const seam = (hitR[hover] + hitL[hover + 1]) / 2 + (over === hover ? HOLD / 2 : over === hover + 1 ? -HOLD / 2 : 0); if (inp.mx > seam) hover++ }
      }
    }
    if (cuT > 0.05 || xlT > 0.05 || inp.hidden || sr || spreads(us)) hover = -1      // the sheets turn into figures, the “Piece and look” block covers the rail from below; in a close-up the face covers the strips: nothing is under the pointer
    // the collage has covered the rail: a pair of the collage is under the pointer (as a whole work) while it is assembled and stands still
    colHov = kS >= 0 && kK > 0.98 && kO < 0.05 && inp.inside ? collage.hit(kS, inp.mx, inp.my, m.W, m.H) : -1
    if (kS >= 0 && kK > 0.05) hover = colHov >= 0 ? 2 * colHov : -1
    if (field.on() || entering) { hover = -1; vidOver = -1 }      // the field has its own sheets under the pointer, and during the entrance the rail is not under the hand yet
    // the hanger opens the strip under the pointer (hanger.ts); in the finale the other works also fade. While the hanger is idle, the strip simply turns to the viewer, and in the finale its whole pair comes forward
    if (hover >= 0) {
      const pair = fin > 0.5
      for (const k of pair ? [hover & ~1, hover | 1] : [hover]) {
        const turn = 1 - hanger.free()      // on a free rail the hanger turns the sheet under the hand
        cf[k].top[2] *= 1 - 0.45 * turn; cf[k].bot[2] *= 1 - 0.3 * turn
        if (pair) { cf[k].top[1] += m.ws * 0.5 * turn; cf[k].bot[1] += m.ws * 0.35 * turn }
      }
      lit = hover >> 1
    }
    dim = settle ? +(hover >= 0) : dim + (+(hover >= 0) - dim) * Math.min(1, 0.14 * f)
    first = false; over = hover
    return { cf, r, hover }
  }

  const video = (src: string) => {
    const v = document.createElement('video')
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = src
    return v
  }
  /** The clip of a sheet. It has 30 frames per second while its clock runs smoothly, and by the clock the same frame would go to the graphics card twice: the browser itself reports a new frame */
  const watch = (lp: Loop) => {
    const v = video(lp.src)
    if ('requestVideoFrameCallback' in v) { const next = () => { if (lp.el !== v) return; lp.fresh = true; v.requestVideoFrameCallback(next) }; v.requestVideoFrameCallback(next) }
    return v
  }
  /** video works a person paused with a click; the pause ends when the pair leaves */
  const held = new Set<number>()
  /** Video: the element appears when the work comes near, plays while the sheet is visible, and gives every new frame to the texture. */
  function loops(c: number, settle: boolean, hidden: boolean) {
    // a clip travels when the photo of its sheet is already here and the clips closer to the middle have something to show: four files at once would share the bandwidth and the open pair would wait for the others
    const turn = (k: number, far: number) => planes[k].t.on && planes.every((p, j) => !p.loop || Math.abs(j - c) > far - 0.9 || (p.loop.el?.readyState ?? 0) > 2)
    for (let k = 0; k < NP; k++) {
      const lp = planes[k].loop; if (!lp) continue
      const far = Math.abs(k - c)
      if (far > 2) held.delete(planes[k].wi)
      if (TOUCH && lp.el && far > Math.min(KEEP, 9)) { unload(lp.el); lp.el = null; lp.at = -1; lp.fresh = undefined }
      if (!lp.el) { if (settle || far > 4.5 || !turn(k, far)) continue; lp.el = watch(lp) }
      const v = lp.el
      if (!settle) {
        // plays while the sheet is visible on the screen
        // on a phone only the one in the middle, and only while the rail stands still: every frame of a clip goes to the graphics card again and would take time from the scroll
        // a flight or a story covers the canvas: the clip cannot be seen, it waits
        const play = !hidden && hitR[k] > 0 && hitL[k] < innerWidth && !opts.calm && !held.has(planes[k].wi) && (!PHONE || far < 0.5 && !moving())
        if (play && v.paused) playVideo(v)
        if (!play && !v.paused) v.pause()
      }
      // a phone does not always let a clip play (power saving), and an untouched clip gives an empty frame: until it has moved from the start, the sheet shows its photo
      // and if the browser has gone silent, new frames are again seen by the clock of the clip
      if (lp.fresh === false && Math.abs(v.currentTime - lp.at) > 0.1) lp.fresh = undefined
      if (v.readyState >= 2 && v.currentTime !== lp.at && lp.fresh !== false && !moving() && (!TOUCH || v.currentTime > 0)) {
        gl.bindTexture(gl.TEXTURE_2D, lp.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); gl.generateMipmap(gl.TEXTURE_2D)
        lp.at = v.currentTime; if (lp.fresh) lp.fresh = false; GPU.puts++
      }
    }
  }

  /** The haze of sheet k: far strips are paler, in a breakdown the other works dissolve; in the finale the whole row has full strength, and under the pointer all works but the chosen one fade */
  function pale(k: number, ax: number, under: boolean, bt: number) {
    const G = m.pw + m.gap, wi = planes[k].wi
    return (under ? 0 : 0.5 * sstep(G, G + m.W * 0.55, ax) * (1 - fin)) + (wi === bdW ? 0.5 * bt : bt) + (wi === lit ? 0 : 0.6 * dim * fin)
  }

  function draw(cf: Sheet[], hover: number) {
    const { W, H, D, pw, ph, ws, topPx } = m
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    const yTop = H / 2 - topPx, bt = io(bdT), bb = io(bdB)
    // the finale in two rows: the camera goes down to the middle between the rows, so the upper row is seen slightly from below and the lower one slightly from above, equally
    const mid = FIN_ROWS > 1 ? yTop + (RAIL - ph - m.rowDy * (FIN_ROWS - 1)) / 2 : 0
    const ek = m.eye * (1 + 1.2 * bt), ex = eye[0] * ek, gz = opts.calm ? 0 : PIN.gaze * GAZE * (1 - fin) * (1 - 0.75 * bt), ey = -clamp(eye[1] + gz, -1.05, 1.05) * ek * 0.7 + mid * fin       // in a breakdown the eye moves wider and the layers part more noticeably
    gl.useProgram(P.p); gl.bindVertexArray(mesh.vao)
    gl.uniform3f(P.u.uCam, W, H, D); gl.uniform3f(P.u.uBg, BG[0], BG[1], BG[2]); gl.uniform2f(P.u.uEye, ex, ey)
    gl.uniform1i(P.u.uTex, 0); gl.uniform1i(P.u.uDepth, 1); gl.uniform1i(P.u.uMask, 2)
    gl.uniform4f(P.u.uWin, 0.5, 0.5, 1, 1); gl.uniform3f(P.u.uDim, 0, 0, 0)
    gl.uniform2f(P.u.uZoom, zs, (yTop + RAIL) * 2 / H)      // the finale: the frame shrinks to the rail
    const bind = (pl: Plane, dy: number) => {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (pl.m ? pl.m.tex : noMask).t)
      const alt = pl.pose ? pl.alt[pl.pose - 1] : null, d = alt ? alt.d : pl.d      // another pose of the same look: its own frame and its own depth map
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, d ? d.tex.t : noMask.t)
      // a loop shows a video frame instead of a photo; the others show the full frame, and until it is there (or after it was dropped) the thumbnail
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pl.loop && pl.loop.at >= 0 ? pl.loop.tex : (alt?.t.on ? alt.t : pl.t.on ? pl.t : pl.th).tex.t)
      gl.uniform1f(P.u.uShow, pl.loop && pl.loop.at >= 0 ? 1 : pl.show)
      gl.uniform3f(P.u.uGeo, yTop - dy, ph, pw * pl.kw)      // a 9:16 sheet has its own full width; in the finale a sheet of the lower row hangs lower
    }
    // relief: an open sheet looks deeper, in a look breakdown the relief gives way to the layers
    const par = (pl: Plane, top: Cfg) => {
      const wk = pw * pl.kw, op = clamp((top[3] - ws) / (wk - ws), 0, 1), rel = pl.loop ? 0 : op * pl.deep * (pl.wi === bdW ? 1 - bt : 1)
      gl.uniform3f(P.u.uPar, ex * m.relief / (D * wk) * rel, -ey * m.relief / (D * ph) * rel, op)
    }
    const lines: number[] = [], layers = bdW >= 0 ? WORKS[bdW].bd!.layers : []
    gl.uniform4f(P.u.uLayer, 0, 0, 0, 0); gl.uniform2f(P.u.uLift, 0, 0)
    for (let k = 0; k < NP; k++) {
      const { top, bot, dy } = cf[k], ax = Math.abs(top[0]), pl = planes[k], isBD = pl.wi === bdW
      const base = pale(k, ax, k === hover, bt)
      fadeK[k] = Math.min(1, base)
      if (xlT > 0.999 || ax * zs * D / (D - top[1]) > W / 2 + pw) continue      // a large work has covered the whole screen
      if (xlT > 0.0005 && xlL!.panels.some(o => (o.p.wi ?? xlW) === pl.wi && o.p.from === pl.f)) { lines.push(top[0], yTop + RAIL - dy, top[1], top[0], yTop - dy, top[1]); continue }      // this sheet is already growing to the screen (large)
      const fade = base + (sr ? sr.hide(k) : 0) + (collage.owner(kS, kK) === pl.wi ? 1 : 0)      // the Show: a sheet whose figure has left the rail is hidden; the collage has taken the last pair
      if (fade > 0.985) continue
      gl.uniform4fv(P.u.uTop, top); gl.uniform4fv(P.u.uBot, bot); par(pl, top)
      gl.uniform1f(P.u.uFade, Math.min(1, fade))
      const sv = [0, 0, 0]; if (isBD && !volOn(k)) for (const l of layers) if (l.f === pl.f) sv[l.ch] = bt
      gl.uniform4f(P.u.uShadow, sv[0], sv[1], sv[2], 0.02 * bt)
      bind(pl, dy); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
      lines.push(top[0], yTop + RAIL - dy, top[1], top[0], yTop - dy, top[1])
    }
    // a look breakdown: garments lift above the frame in layers, every layer is the same sheet with a mask
    if (bdT > 0.002) {
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.uniform1f(P.u.uFade, 0); gl.uniform4f(P.u.uShadow, 0, 0, 0, 0)
      for (const l of layers) {
        if (volOn(bdW * 2 + l.f)) continue
        const pl = planes[bdW * 2 + l.f], { top, bot, dy } = cf[bdW * 2 + l.f]
        gl.uniform4fv(P.u.uTop, top); gl.uniform4fv(P.u.uBot, bot); par(pl, top)
        gl.uniform2f(P.u.uLift, l.lz * ph * bt, l.lz * ph * bb); gl.uniform4f(P.u.uLayer, +(l.ch === 0), +(l.ch === 1), +(l.ch === 2), 1)
        bind(pl, dy); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
      }
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
      // sheets with volume: first the right one, then the left one: its garment may go beyond the edge of the sheet over the neighbour
      for (const k of [bdW * 2 + 1, bdW * 2]) if (volOn(k) && !(PHONE && Math.abs(cf[k].top[0]) > W / 2 + pw / 2)) vol.draw(k, planes[k].t.tex.t, m, cf[k].top, cf[k].bot, yTop - cf[k].dy, ex, ey, eye, bt, BG)
    }
    // the rail: one line across the whole canvas and short hangers of the sheets
    const X = W * 0.9 / zs, xl = entering ? enterX - W * 0.55 : -X, xr = Math.max(X, xl)      // on entry the left end of the rail moves together with the sheets
    // the finale in two rows: a second rail comes off the first and goes down together with the sheets of the lower row
    const rail2: number[] = []
    if (fin > 0) for (let i = 1; i < FIN_ROWS; i++) rail2.push(-X, yTop + RAIL - i * m.rowDy * fin, -i * behind(), X, yTop + RAIL - i * m.rowDy * fin, -i * behind())
    const arr = new Float32Array([xl, yTop + RAIL, 0, xr, yTop + RAIL, 0, ...rail2, ...lines])
    gl.useProgram(L.p); gl.bindVertexArray(lvao); gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW)
    gl.uniform3f(L.u.uCam, W, H, D); gl.uniform2f(L.u.uEye, ex, ey); gl.uniform2f(L.u.uZoom, zs, (yTop + RAIL) * 2 / H); const lc = Math.min(1, (sr ? sr.line : 0))       // a close-up: the rail dissolves in the paper together with the sheets
    gl.uniform4f(L.u.uCol, 0.07 + (BG[0] - 0.07) * lc, 0.07 + (BG[1] - 0.07) * lc, 0.065 + (BG[2] - 0.065) * lc, 1)
    gl.drawArrays(gl.LINES, 0, arr.length / 3)
    // the Show is drawn over the rail; a close-up, if it is still flying back, over everything
    const sh = sr ? show.draw(shS, shZ, shD, eye, W, H, cv.width / W, { m, cf, fade: fadeK, op: opK, ex, ey }) : null
    if (kS >= 0 && kK > 0.001) {
      // the last pair of the section starts its flight from where it is open on the rail
      const wl = collage.owner(kS, kK), a = cf[2 * wl], b = cf[2 * wl + 1]
      const [x0, y0] = proj(m, a.top, a.bot, 0, 0, 0, 0, ex, ey), [x1] = proj(m, b.top, b.bot, 1, 0, 0, 0, ex, ey), [, y1] = proj(m, a.top, a.bot, 0, 1, 0, 0, ex, ey)
      collage.draw(kS, kK, kO, W, H, { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, r: 0 }, colHov)
    } else collage.off()
    xlBox = [1, 1, 0, 0]; if (xlT > 0.0005) large(cf, ex, ey)
    if (cuW >= 0 && cuBot - cuTop > 0.001) closeUp()
    const pin: View['pin'] = (wi, l, rest) => { const k = wi * 2 + l.f; return volOn(k) ? vol.point(k, l.ch, l.label.uv, !!l.flat, m, cf[k].top, rest ? 0 : ex, rest ? 0 : ey, rest ? [0, 0] : eye, bt) : null }
    return { ex, ey, bt, bb, sh, pin, xl: { w: xlW, t: xlT, box: xlBox, row: rowV } }
  }

  /**
   * A large work: each of its sheets goes from its place on the rail to its place on the screen. The place on the rail comes from this very frame (cf),
   * so at the start it lies exactly on the sheet of the pair. The frame is cropped by the sheet like object-fit: cover, the proportions never change on the way
   */
  function large(cf: Sheet[], ex: number, ey: number) {
    const { W, H, D, pw, ph, ws, topPx } = m, L = xlL!, mix = (p: number, q: number) => p + (q - p) * xlT
    gl.disable(gl.DEPTH_TEST); gl.useProgram(P.p); gl.bindVertexArray(mesh.vao)
    gl.uniform4f(P.u.uLayer, 0, 0, 0, 0); gl.uniform2f(P.u.uLift, 0, 0); gl.uniform4f(P.u.uShadow, 0, 0, 0, 0)
    gl.uniform1i(P.u.uTex, 0); gl.uniform1i(P.u.uDepth, 1); gl.uniform1i(P.u.uMask, 2)
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, noMask.t)
    const seam = (l: Cfg, r: Cfg): Cfg => { const x0 = l[0] + l[3] / 2 * Math.cos(l[2]), x1 = r[0] - r[3] / 2 * Math.cos(r[2]); return [(x0 + x1) / 2, 0, 0, Math.max(0, x1 - x0)] }
    const sheetOf = (a: number, p: Panel, e: 'top' | 'bot'): Cfg => p.from === 2 ? seam(cf[a][e], cf[a + 1][e]) : cf[a + p.from][e]
    for (const { p, t, d } of L.panels) {
      const a = (p.wi ?? xlW) * 2, [x, y, w, h] = rowV ? rowPlace(rowV, p.wi! - rowV.from, p.from, H) : place(p, W, H), pl = planes[a + (p.from === 2 ? 0 : p.from)], kw = pl.kw, to: Cfg = [x + w / 2 - W / 2, 0, 0, w]
      const go = (c: Cfg): Cfg => [mix(c[0], to[0]), mix(c[1], 0), mix(c[2], 0), mix(c[3], w)], top = go(sheetOf(a, p, 'top')), bot = go(sheetOf(a, p, 'bot')); if (top[3] < 0.5) continue
      const src = t ?? (pl.pose ? pl.alt[pl.pose - 1].t : pl.t.on ? pl.t : pl.th), dep = d ?? (pl.pose ? pl.alt[pl.pose - 1].d : pl.d)
      const y0 = mix(topPx, y), hh = mix(ph, h), [sx, sy] = cover(top[3], hh, p.a), z = mix(p.was?.[2] ?? 1, 1)
      const cx = mix(p.was?.[0] ?? 0.5, sx / 2 + p.at[0] * (1 - sx)), cy = mix(p.was?.[1] ?? 0.5, sy / 2 + p.at[1] * (1 - sy)), full = top[3] / sx
      const op = p.from === 2 ? 1 : mix(clamp((cf[a + p.from].top[3] - ws) / (pw * kw - ws), 0, 1), 1), rel = p.black ? 0 : op * (d ? L.deep : pl.deep)
      gl.uniform4fv(P.u.uTop, top); gl.uniform4fv(P.u.uBot, bot); gl.uniform3f(P.u.uGeo, H / 2 - y0, hh, full); gl.uniform4f(P.u.uWin, cx, cy, z, sy * z)
      gl.uniform3f(P.u.uPar, ex * m.relief / (D * full) * z * rel, -ey * m.relief / (D * hh) * sy * z * rel, op)
      // on the way in the sheet is still pale, like all sheets away from the middle; then the colour grows with the size, and a black sheet fades to black
      const pale = (p.from === 2 ? (fadeK[a] + fadeK[a + 1]) / 2 : fadeK[a + p.from]) * (1 - sstep(0, 0.5, xlT)), k = p.black ? sstep(0, 0.12, xlT) : 0, bg = BG.map(v => v + (0.02 - v) * k)
      gl.uniform3f(P.u.uBg, bg[0], bg[1], bg[2]); gl.uniform1f(P.u.uFade, p.black ? Math.max(pale, sstep(0, 0.6, xlT)) : pale); gl.uniform1f(P.u.uShow, t ? 1 : pl.show)
      gl.uniform3f(P.u.uDim, p.black || p.whole ? 0 : 0.4 * xlT, p.black || p.whole ? 0 : 0.42 * xlT, cv.height)
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dep ? dep.tex.t : noMask.t)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex.t)
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
      xlBox = [Math.min(xlBox[0], (top[0] - top[3] / 2 + W / 2) / W), Math.min(xlBox[1], y0 / H), Math.max(xlBox[2], (top[0] + top[3] / 2 + W / 2) / W), Math.max(xlBox[3], (y0 + hh) / H)]
    }
    gl.uniform4f(P.u.uWin, 0.5, 0.5, 1, 1); gl.uniform3f(P.u.uDim, 0, 0, 0); gl.enable(gl.DEPTH_TEST)
  }

  /**
   * The close-up, the curtain: a rectangle from cuTop to cuBot over the left SER_W of the width (on the right is the paper with the series, the DOM in closeup.ts) (shares of the screen height). The picture in it
   * is tied to the screen, not to the curtain, and stands a little below its place while the curtain rises: the photo moves slower than the edge, which gives parallax.
   * Cropped “cover” to the centre, with a margin at the edges for the relief; the relief follows the eye and grows stronger while the curtain covers the screen
   */
  function closeUp() {
    const { W, H } = m, cl = closes.find(c => c.wi === cuW)!
    // the tape of the series (closeup.ts) takes the face up: off is the share of the screen passed; the DOM tape lies below the face
    const off = PIN.ser * serPx(cuW) / H
    const a = 1 - cuTop, lag = 0.3 * a * (1 - a) * (cuBot < 1 ? 0 : 1) - 0.3 * (1 - cuBot) * cuBot - off
    // the photo takes the left part of the screen (SER_W), on the right is the paper with the series of the post (closeup.ts); the “cover” crop is to this part
    const PW = serOf(cuW).length ? Math.round(W * SER_W) : W, R = PW / H, fit: [number, number] = R > 1.25 ? [0.97, 0.97 * 1.25 / R] : [0.97 * R / 1.25, 0.97]
    const rel = 0.016 * cuT * cuT * cl.deep
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(C.p); gl.bindVertexArray(quad.vao)
    gl.uniform4f(C.u.uRect, 0, cuTop * H, PW, (cuBot - cuTop) * H); gl.uniform2f(C.u.uScr, W, H); gl.uniform1f(C.u.uPanW, PW / W)
    gl.uniform2fv(C.u.uFitB, fit); gl.uniform1f(C.u.uLag, lag)
    gl.uniform1f(C.u.uShade, 1)
    gl.uniform2f(C.u.uPar, eye[0] * rel, eye[1] * rel * 0.8)
    gl.uniform1i(C.u.uB, 1); gl.uniform1i(C.u.uDepth, 2)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cl.t.on ? cl.t.tex.t : (planes[cuW * 2 + 1].t.on ? planes[cuW * 2 + 1].t : planes[cuW * 2 + 1].th).tex.t)
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, cl.d.tex.t)
    gl.drawElements(gl.TRIANGLES, quad.count, gl.UNSIGNED_SHORT, 0)
    gl.enable(gl.DEPTH_TEST)
  }

  /** where the sheet of work wi hangs on the rail in this frame, in field coordinates. Far sheets stand right beyond the screen edge, so that they do not fly through ten screens */
  function onRail(wi: number, cf: Sheet[]): Pose {
    const k = wi * 2, { top, dy } = cf[k], { W, H, pw, ph, topPx } = m, lim = (W / 2 + pw) / zs, ax = Math.abs(top[0])
    const x = ax > lim ? Math.sign(top[0]) * (lim + (ax - lim) * 0.05) : top[0], hid = sr ? sr.hide(k) : 0
    return { x, y: H / 2 - topPx - dy - ph / 2 - PIN.sy / zs, z: top[1], ry: top[2], w: top[3], h: ph, v: top[3] / (pw * planes[k].kw), a: hid > 0.5 ? 0 : 1, f: Math.min(1, pale(k, ax, false, io(bdT))) }
  }

  /**
   * A frame of the field: the same sheets and the same camera, but each sheet has its own place and size. F the overall progress from the rail (0) to the field (1): the rail line,
   * the finale scale and the movement of the eye follow it. The right frames of pairs do not go to the wall: they fade from the sheet and appear again
   */
  function drawField(cf: Sheet[], dt: number, settle: boolean, inp: Input): { box: [number, number, number, number][]; fresh: boolean } {
    const { W, H, D, pw, ph, topPx } = m, F = field.F(), yTop = H / 2 - topPx - PIN.sy / zs, z = zs + (1 - zs) * F, yR = (H / 2 - topPx + RAIL) * 2 / H
    const mid = FIN_ROWS > 1 ? (H / 2 - topPx) + (RAIL - ph - m.rowDy * (FIN_ROWS - 1)) / 2 : 0, ek = m.eye * (1 - 0.35 * F)
    const ex = eye[0] * ek, ey = -eye[1] * ek * 0.7 + mid * fin * (1 - F) + field.eyeY(m) * F
    const sheets = field.poses(dt, settle)
    // the place of a sheet on the screen: the same projection as in the shader, by the middle of the sheet
    const box = sheets.map(({ top: t }): [number, number, number, number] => {
      const s = Math.sin(t.ry) * t.w / 2, c = Math.cos(t.ry) * t.w / 2, k0 = D / (D - t.z - s), k1 = D / (D - t.z + s), km = D / (D - t.z)
      return [W / 2 + ex + (t.x - c - ex) * k0, W / 2 + ex + (t.x + c - ex) * k1, H / 2 - (ey + (t.y + t.h / 2 - ey) * km), H / 2 - (ey + (t.y - t.h / 2 - ey) * km)]
    })
    if (sameField(sheets, ex, ey, dt) && !settle && !inp.full) { field.hit(box, inp.mx, inp.my, inp.inside); return { box, fresh: false } }
    wall.set(wallNow); wallAge = 0
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.useProgram(P.p); gl.bindVertexArray(mesh.vao)
    gl.uniform3f(P.u.uCam, W, H, D); gl.uniform3f(P.u.uBg, BG[0], BG[1], BG[2]); gl.uniform2f(P.u.uEye, ex, ey); gl.uniform2f(P.u.uZoom, z, yR); gl.uniform4f(P.u.uWin, 0.5, 0.5, 1, 1); gl.uniform3f(P.u.uDim, 0, 0, 0)
    gl.uniform1i(P.u.uTex, 0); gl.uniform1i(P.u.uDepth, 1); gl.uniform1i(P.u.uMask, 2)
    gl.uniform4f(P.u.uLayer, 0, 0, 0, 0); gl.uniform2f(P.u.uLift, 0, 0); gl.uniform4f(P.u.uShadow, 0, 0, 0, 0)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, noMask.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, noMask.t)
    // sheets that leave and arrive are translucent: they are drawn after the others and do not write depth
    const late: (() => void)[] = []; gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
    /** full is the full width of the frame: a strip on the rail shows only its middle; a below one makes the sheet transparent */
    const put = (pl: Plane, top: Cfg, bot: Cfg, y: number, h: number, full: number, a: number, f: number) => {
      if (a < 0.004 || f > 0.985 || Math.abs(top[0]) * z * D / (D - top[1]) > W / 2 + pw) return
      if (a < 0.996 && !gl.isEnabled(gl.BLEND)) { late.push(() => { gl.blendColor(0, 0, 0, a); put(pl, top, bot, y, h, full, a, f) }); return }
      const alt = pl.pose ? pl.alt[pl.pose - 1] : null, live = pl.loop && pl.loop.at >= 0
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, live ? pl.loop!.tex : (alt?.t.on ? alt.t : pl.t.on ? pl.t : pl.th).tex.t)
      gl.uniform4fv(P.u.uTop, top); gl.uniform4fv(P.u.uBot, bot); gl.uniform3f(P.u.uGeo, y, h, full)
      gl.uniform3f(P.u.uPar, 0, 0, clamp((top[3] / full - 0.3) / 0.7, 0, 1)); gl.uniform1f(P.u.uFade, f); gl.uniform1f(P.u.uShow, live ? 1 : pl.show)
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
    }
    sheets.forEach(({ top: t, bot: b }, wi) => {
      const pl = planes[wi * 2]
      put(pl, [t.x, t.z, t.ry, t.w], [b.x, b.z, b.ry, b.w], t.y + t.h / 2, t.h, t.w / t.v, t.a, t.f)
      const pl2 = planes[wi * 2 + 1], q2 = cf[wi * 2 + 1]
      if (!(sr && sr.hide(wi * 2 + 1) > 0.5)) put(pl2, q2.top, q2.bot, yTop - q2.dy, ph, pw * pl2.kw, field.second(), Math.min(1, pale(wi * 2 + 1, Math.abs(q2.top[0]), false, io(bdT))))
    })
    if (late.length) { gl.enable(gl.BLEND); gl.depthMask(false); late.forEach(d => d()); gl.depthMask(true); gl.disable(gl.BLEND) }
    const lc = Math.min(1, F * 2.2 + (sr ? sr.line : 0)), X = W * 0.9 / z
    if (lc < 1) {
      const y = yTop + RAIL, lines = [-X, y, 0, X, y, 0]
      if (fin > 0) for (let i = 1; i < FIN_ROWS; i++) lines.push(-X, y - i * m.rowDy * fin, -i * behind(), X, y - i * m.rowDy * fin, -i * behind())
      for (const { top: t, dy } of cf) if (Math.abs(t[0]) < W / zs) lines.push(t[0], y - dy, t[1], t[0], y - RAIL - dy, t[1])
      gl.useProgram(L.p); gl.bindVertexArray(lvao); gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW)
      gl.uniform3f(L.u.uCam, W, H, D); gl.uniform2f(L.u.uEye, ex, ey); gl.uniform2f(L.u.uZoom, z, yR)
      gl.uniform4f(L.u.uCol, 0.07 + (BG[0] - 0.07) * lc, 0.07 + (BG[1] - 0.07) * lc, 0.065 + (BG[2] - 0.065) * lc, 1)
      gl.drawArrays(gl.LINES, 0, lines.length / 3)
    }
    field.hit(box, inp.mx, inp.my, inp.inside)
    return { box, fresh: true }
  }
  /** The field at rest, the same rule as for the rail (same): the sheets have arrived and none of them has moved on the screen, so the frame would come out the same. wall is the drawn frame, wallNow this one */
  const wall = new Float64Array(NW * 13 + 1), wallNow = new Float64Array(wall.length)
  function sameField(sheets: ReturnType<typeof field.poses>, ex: number, ey: number, dt: number): boolean {
    let n = 0, eq = (wallAge += dt) < HEART && field.still() && field.mode() !== 'rail' && field.second() === 0
    const put = (v: number, eps: number) => { if (!(Math.abs((wallNow[n] = v) - wall[n]) <= eps)) eq = false; n++ }
    put(GPU.puts, 0)
    sheets.forEach(({ top: t, bot: b }, wi) => {
      // the gaze moves a little at rest too: a sheet follows it the more, the farther it is from the plane of the screen
      const go = t.z / (m.D - t.z) * cv.width / m.W, pl = planes[wi * 2]
      put(ex * go, EYE_PX); put(ey * go, EYE_PX)
      for (const v of [t.x, t.y, t.z, t.w, t.h, b.x, b.z]) put(v, 0.05)
      put(t.ry, 1e-4); put(t.f, 0.004); put(t.a, 0.004); put(pl.show, 0.004)
    })
    return eq
  }

  let drawn: ReturnType<typeof draw> | null = null

  /**
   * Rest: a frame is not drawn if it would come out the same as the one already on the screen. The canvas used to be drawn 60 times a second even while nobody scrolled,
   * and a phone wasted its battery. now is everything draw depends on, shot is the same for the frame on the screen. Every number is compared with the drawn one, not with the previous step,
   * so slow movement is not lost: it builds up and gets drawn. At rest the gaze breathes a little, and that needs a frame only when the relief has moved by EYE_PX of a screen pixel.
   * If you add a new value to draw that changes by itself, it belongs here too. Once in HEART seconds a frame is drawn in any case
   */
  const HEART = 1, EYE_PX = 0.2
  const now = new Float64Array(NP * 12 + 96), shot = new Float64Array(now.length), shotEye = [0, 0]
  function same(cf: Sheet[], hover: number, dt: number): boolean {
    let n = 0, eq = (shotAge += dt) < HEART
    const put = (v: number, eps: number) => { if (!(Math.abs((now[n] = v) - shot[n]) <= eps)) eq = false; n++ }
    // place in CSS pixels, angle in radians (at the edge of a sheet that is the same hundredths of a pixel), brightness in shares
    const PX = 0.02, RAD = 1e-4, INK = 0.004
    for (let k = 0; k < NP; k++) {
      const { top, bot, dy } = cf[k], pl = planes[k]
      for (const q of [top, bot]) { put(q[0], PX); put(q[1], PX); put(q[2], RAD); put(q[3], PX) }
      put(dy, PX); put(pl.show, INK); put(pl.deep, INK); put(pl.pose, 0)
    }
    put(GPU.puts, 0); put(hover, 0); put(lit, 0); put(dim, INK / 2)
    put(us, 1e-5); put(fin, 1e-5); put(zs, 1e-5); put(m.topPx, PX); put(m.D, PX); put(PIN.gaze, 1e-3); put(+entering, 0); put(enterX, PX)
    put(bdW, 0); put(bdT, 1e-4); put(bdB, 1e-4)
    put(cuW, 0); put(cuTop, 1e-5); put(cuBot, 1e-5); put(cuT, 1e-4); put(PIN.ser, 5e-6); for (const c of closes) put(c.deep, INK)
    put(xlW, 0); put(xlT, 1e-5); put(xlL?.deep ?? 0, INK); for (let i = 0; i < 12; i++) { put(rowV?.x[i] ?? 0, PX); put(rowV?.w[i] ?? 0, PX) }
    put(shS, 0); put(shZ, 1e-5); put(shD, 0); put(kS, 0); put(kK, 1e-5); put(kO, 1e-5); put(colHov, 0)
    // how many screen pixels the deepest part of the frame moves after the gaze: the relief of a sheet and far sheets, the figures of the Show, a face up close; in a breakdown the garments turn after it more noticeably
    const far = Math.max(m.eye * Math.max(m.relief, m.room) / m.D * (bdT > 0.002 ? 8 : 1), sr ? 0.05 * m.H : 0, cuW >= 0 ? 0.016 * m.W : 0) * cv.width / m.W
    return eq && Math.max(Math.abs(eye[0] - shotEye[0]), Math.abs(eye[1] - shotEye[1])) * far < EYE_PX
  }
  return {
    planes, field,
    /** the field will leave a place where the rail is covered (a close-up, the Show, the collage, a breakdown): the previous frame has to dissolve, not break off */
    covered: () => cuT > 0.001 || xlT > 0.001 || bdT > 0.01 || !!sr || kS >= 0,
    /** all textures have arrived (or were not found) */
    loaded: Promise.all(waits),
    /** photos of the first n sheets, thumbnails of all and full frames of those that should have them now (NEAR): how many KB have arrived and how many there are. The weight is approximate, split equally between a thumbnail and a frame */
    ready: (n: number) => {
      let got = 0, all = 0
      const add = (s: Stream, kb: number) => { all += kb; got += kb * (s.on ? 1 : 0.98 * s.part) }
      planes.slice(0, n).forEach((p, k) => { add(p.th, 16); if (Math.abs(k - lastC) + 1 < NEAR) add(p.t, 120) })
      return { got, all }
    },
    resize,
    /** one frame: settle = at rest at once, without inertia */
    frame(inp: Input, dt: number, settle: boolean): View {
      const { cf, r, hover } = step(inp, dt, settle)
      loops(lastC, settle, !!inp.hidden)
      const landed = field.step(dt, m, wi => onRail(wi, cf)), base = { m, cf, us, r, bdW, bdT, hover, fin, z: zs, cuW, cuT, cuTop, cuBot, landed, fresh: true }
      if (field.on()) { shotAge = Infinity; const { box, fresh } = drawField(cf, dt, settle, inp); return { ...base, fresh, ex: 0, ey: 0, bt: 0, bb: 0, sh: null, xl: { w: -1, t: 0, box: xlBox, row: null }, pin: () => null, box } }
      wallAge = Infinity
      if (inp.hidden) shotAge = Infinity
      if (drawn && (inp.hidden || same(cf, hover, dt) && !settle && !inp.full)) return { ...base, fresh: false, box: null, ...drawn }
      shot.set(now); shotEye[0] = eye[0]; shotEye[1] = eye[1]; shotAge = 0
      return { ...base, box: null, ...(drawn = draw(cf, hover)) }
    },
    /** the video work under the pointer in an open pair, or -1 */
    videoAt: () => vidOver,
    /** pause or play again for video work wi */
    toggleVideo(wi: number) { if (!held.delete(wi)) held.add(wi) },
    /** check: set both loops of a work to time t and wait for the frame; returns the readyState of each */
    seek(wi: number, t: number) {
      return Promise.all(planes.filter(p => p.wi === wi && p.loop).map(p => new Promise<number>(res => {
        const lp = p.loop!, v = lp.el ?? (lp.el = video(lp.src))
        const done = () => res(v.readyState)
        const go = () => { v.addEventListener('seeked', done, { once: true }); v.currentTime = t }
        if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true })
        setTimeout(done, 5000)
      })))
    },
    /** frame quality: v is a share of the full resolution. A new size clears the canvas, so this is called right before a frame */
    quality(v: number) { if (v !== q) { q = v; resize() } },
    /** check: put pose k on both sheets of work wi (0 is the main frame) */
    pose(wi: number, k: number) { for (const pl of planes) if (pl.wi === wi) { pl.pose = Math.min(k, pl.alt.length); pl.out = false; pl.hold = 0 } },
    /** the entrance: park moves the rail beyond the right edge, go lets it in. If the page has already moved to the works, there is no entrance, the rail is simply in place */
    park() { if (!opts.calm) { parked = entering = true; te = 0 } },
    go(u: number) { roam = true; if (parked) { parked = false; te = 0; if (u >= 0.5) entering = false } },
    /** “All works” is about to open: the thumbnails start without waiting for the click */
    wish() { wish = true },
    error: () => gl.getError(),
    /** how many textures are in graphics memory now: thumbnails, full frames, depth maps */
    stat: () => ({
      thumbs: planes.filter(p => p.th.on).length, full: planes.filter(p => p.t.on).length, depth: planes.filter(p => p.d?.on).length,
      poses: planes.reduce((n, p) => n + p.alt.filter(a => a.t.on).length, 0), poseDepth: planes.reduce((n, p) => n + p.alt.filter(a => a.d.on).length, 0),   // frames and depth of other poses
    }),
    /** how far the bottom of the slowest sheet lags behind its top, in rail steps */
    lag() { let v = 0; for (let k = 0; k < NP; k++) v = Math.max(v, Math.abs(cl[k] - lastC)); return v },
    bd: () => [bdT, bdB] as const,
  }
}
