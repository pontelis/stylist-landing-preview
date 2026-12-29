// The geometry of the canvas in screen pixels. The same maths places the sheets in the shader
// and finds the points for DOM captions, so it lives apart from WebGL.
import { clamp, io } from './timeline'
import { WORKS } from './works'
import { PHONE, LOW, safe } from './view'

/** the angle of the strips on the rail */
export const TH = 58 * Math.PI / 180
/** the gap between the pair and the strips */
export const MARGIN = 26
/** in a look breakdown the frames of the pair open at an angle to the viewer */
export const YAW = 9 * Math.PI / 180
/** at the start and at the end the rail is shifted by this share of the screen width to make room for the text */
export const LEAD = 0.24
/** an open frame is slightly zoomed in: a margin at the edges, so that the relief has pixels to take */
export const ZOOM = 0.04
/** a 9:16 sheet (a full-length look from a vertical video) is this much narrower than a 3:4 sheet of the same height */
export const TALL = (9 / 16) / (3 / 4)
/** the hanging: the rail runs this many pixels above the sheets */
export const RAIL = 18
/** the finale: a small gap between works in a row, a large one between sections (in rail steps) */
const GAP_W = 0.16, GAP_S = 0.6
/** the finale: a rail longer than this many sheets breaks into two rows, otherwise the sheets in one row would be too small */
const ONE_ROW = 30
/** the finale: the gap between the rows on the screen; it holds the section names of the lower row and the title of the work under the pointer */
export const ROW_GAP = 72
// The finale: the place of every work in one long row (in rail steps from its start): two sheets of a pair side by side, then a gap
const start: number[] = []
WORKS.forEach((w, i) => start.push(i ? start[i - 1] + 2 + (w.s !== WORKS[i - 1].s ? GAP_S : GAP_W) : 0))
const span = (a: number, b: number) => start[b] + 1 - start[a]      // length of the row piece from work a to work b
// The row breaks at a section boundary: at the one where the longer of the two rows comes out shortest
let cut = 0
if (WORKS.length * 2 > ONE_ROW) WORKS.forEach((w, i) => {
  if (i && w.s !== WORKS[i - 1].s && (!cut || Math.max(span(0, i - 1), span(i, WORKS.length - 1)) < Math.max(span(0, cut - 1), span(cut, WORKS.length - 1)))) cut = i
})
// A phone has more rows: at most PHONE_ROW works in each. A large section is split into even rows, small ones share a row
const PHONE_ROW = 8
const rowOf: number[] = [], slot: number[] = []
if (PHONE) {
  const rows: number[][][] = []      // a row: pieces of sections, each piece holds work numbers
  for (const s of new Set(WORKS.map(w => w.s))) {
    const all = WORKS.map((_, i) => i).filter(i => WORKS[i].s === s), n = Math.ceil(all.length / PHONE_ROW), last = rows[rows.length - 1]
    if (n === 1 && last && last.flat().length + all.length <= PHONE_ROW) { last.push(all); continue }
    for (let r = 0; r < n; r++) rows.push([all.slice(Math.round(r * all.length / n), Math.round((r + 1) * all.length / n))])
  }
  rows.forEach((row, r) => { let at = 0; row.forEach((part, p) => { if (p) at += GAP_S; part.forEach((i, j) => { if (j) at += GAP_W; rowOf[i] = r; slot[i] = at; at += 2 }) }) })
}
/** the finale on a phone: the place of a sheet in its row, in row steps from its start, and the longest row */
export const FIN_SLOT = WORKS.flatMap((_, i) => PHONE ? [slot[i], slot[i] + 1] : [0, 0])
const FIN_LONG = PHONE ? Math.max(...FIN_SLOT) + 1 : 0
/** the finale: how many rows */
export const FIN_ROWS = PHONE ? Math.max(...rowOf) + 1 : cut ? 2 : 1
/** the length of the longest row from the first sheet to the last, in rail steps */
const FIN_SPAN = cut ? Math.max(span(0, cut - 1), span(cut, WORKS.length - 1)) : span(0, WORKS.length - 1)
/** the finale: which row a sheet hangs in (0 is the top one) */
export const FIN_ROW: number[] = []
/** the finale: how many rail steps each sheet moves from its usual place to stand in its row. The rows start from one left edge, the longest is centred on the screen */
export const FIN_OFF: number[] = []
WORKS.forEach((_, i) => {
  if (PHONE) { FIN_ROW.push(rowOf[i], rowOf[i]); FIN_OFF.push(0, 0); return }
  const row = cut && i >= cut ? 1 : 0, at = start[i] - (row ? start[cut] : 0)
  for (const f of [0, 1]) { const k = i * 2 + f; FIN_ROW.push(row); FIN_OFF.push(at + f - FIN_SPAN / 2 - (k - (WORKS.length * 2 - 1) / 2)) }
})

export interface Metrics {
  W: number; H: number
  /** camera distance: the farther, the weaker the perspective */
  D: number
  /** a frame of the pair */
  pw: number; ph: number; gap: number
  /** a strip: visible width and the step between strips */
  ws: number; sp: number
  /** top of the sheets from the top of the screen */
  topPx: number
  /** how far the eye follows the pointer, relief depth, room for the garment labels */
  eye: number; relief: number; room: number
  /** the finale: how many times the frame shrinks so that the whole rail fits the window, and the width of a row on the screen after that */
  fit: number; finW: number
  /** the finale: how much lower the bottom row hangs (in scene pixels, before shrinking) and where its bottom is from the top of the screen (also before shrinking) */
  rowDy: number; finB: number
  /** phone: on the first screen the rail hangs this much lower, under the name; the sheet step in a finale row (in scene pixels) */
  drop: number; finStep: number
}

/** phone: the margin left and right of the text and the gap between finale rows for a section name */
export const EDGE = 16, FIN_NAME = 24
/** phone: font size of the link in the finale; under the rows it takes two lines and one more for “what to write about” */
export const finLink = () => Math.round(Math.min(44, Math.max(30, safe() * 0.062)))
const FIN_LINK = () => 82 + 2 * finLink()
/** phone: an open sheet in the finale has this share of its width and is turned by this share of TH */
export const FIN_OPEN = 0.86, FIN_TURN = 0.86

/**
 * Phone: the rail is the same, but one sheet is open on it, almost as wide as the screen, and the neighbours peek in at the edges.
 * The frames of a pair pass one after another. The sheet height is limited by what is always visible, even with the browser bars (safe)
 */
function phone(W: number, H: number): Metrics {
  const S = safe(), top = 98, foot = 132, ph = Math.round(Math.min(W * 0.868 / 0.75, S - top - foot)), pw = Math.round(ph * 0.75)
  const ws = pw * 0.30, sp = ws * Math.cos(TH) + 9, topPx = Math.round(top + Math.max(0, S - top - foot - ph) * 0.36)
  // the finale: the rows share the height between the header and the link, but a strip is no taller than its width needs
  const step = (W - 2 * EDGE) / FIN_LONG, pitch = (S - (topPx - RAIL) - FIN_LINK()) / FIN_ROWS, high = Math.min(pitch - FIN_NAME, step / (0.75 * FIN_OPEN * Math.cos(TH * FIN_TURN)) * 1.12)
  const fit = high / ph, rowDy = (high + FIN_NAME) / fit
  return { W, H, D: H * 2, ph, pw, gap: 10, ws, sp, topPx, eye: H * 0.13, relief: H * 0.2, room: 0, fit, finW: W - 2 * EDGE, rowDy, finB: topPx + ph + rowDy * (FIN_ROWS - 1), drop: Math.max(0, Math.round(S * 0.54 - topPx)), finStep: step / fit }
}

export function measure(W: number, H: number): Metrics {
  if (PHONE) return phone(W, H)
  const topPx = LOW ? 62 : Math.round(H * 0.138), ph = LOW ? safe() - topPx - 62 : Math.round(H * 0.622), pw = Math.round(ph * 0.75), ws = pw * 0.30, sp = ws * Math.cos(TH) + 12
  // the finale: the frame shrinks to the rail until the rows fit between the margins; in a low wide window even more,
  // to leave room for the link under them (the bottom of the lower row is no lower than 60% of the screen height)
  const row = FIN_SPAN * sp + ws * Math.cos(TH), gaps = ROW_GAP * (FIN_ROWS - 1)
  const fit = Math.min(1, (W - 168) / row, ((LOW ? safe() - 116 : H * 0.6) - (topPx - RAIL) - gaps) / ((RAIL + ph) * FIN_ROWS))
  // between the rows there are always ROW_GAP pixels on the screen, however much the frame has shrunk
  const rowDy = FIN_ROWS > 1 ? RAIL + ph + ROW_GAP / fit : 0
  return { W, H, D: H * 2, ph, pw, gap: 12, ws, sp, topPx, eye: H * 0.17, relief: H * 0.22, room: W * 0.19, fit, finW: row * fit, rowDy, finB: topPx + ph + rowDy * (FIN_ROWS - 1), drop: 0, finStep: 0 }
}

/** a sheet on the rail: centre x, centre z, turn around the vertical, visible width */
export type Cfg = [number, number, number, number]

/**
 * Where a sheet at rail position t hangs (t = 0 is the middle of the screen):
 * the pair in the centre is open and stands straight, the others stand as strips at an angle.
 * shift moves the whole rail (at the start and at the end it makes room for the text), bd is how open the look breakdown is,
 * kw is the width of an open sheet in shares of the usual one (TALL for a 9:16 sheet).
 */
export function cfg(m: Metrics, t: number, shift: number, bd: number, kw = 1): Cfg {
  const a = Math.abs(t), sg = t < 0 ? -1 : 1, G = m.pw + m.gap
  if (PHONE) {
    // one sheet is open, t = 0; its neighbour (|t| = 1) hangs as a strip at the screen edge. The sheet covers the whole way between them at one speed:
    // when it slowed down near the middle, the finger felt it as a delay. The sum of two neighbouring places is always the same, so the gap between them does not wander
    const q = clamp(a, 0, 1), op = 1 - io(q), X = m.pw / 2 + m.gap + m.ws * Math.cos(TH) / 2
    return [sg * (X * q + m.sp * (a - q)) + shift, 0, -sg * (1 - op) * TH, m.ws + (m.pw * kw - m.ws) * op]
  }
  const q = clamp(a - 0.5, 0, 1), op = 1 - io(q)
  let x = a <= 0.5 ? a * G : a < 1.5 ? 0.5 * G + m.sp * q + (G - m.sp) * (q - (q * q * q - q * q * q * q / 2)) : G + 0.5 * m.sp + m.sp * (a - 1.5)
  x += (MARGIN + m.room * io(bd)) * io(q)       // in a look breakdown the strips move away and make room for the labels
  x -= (1 - kw) * m.pw / 2 * (a <= 0.5 ? 2 * a : op)   // a narrow sheet opens closer to the seam of the pair: the gap between the frames is the same, and the strips around stay where they were
  return [sg * x + shift, 0, -sg * (1 - op) * TH, m.ws + (m.pw * kw - m.ws) * op]
}

/**
 * The same projection as in the vertex shader: a point of the sheet (au, av in shares of the grid) lifted above the sheet
 * (lzT at the top edge, lzB at the bottom) and the eye (ex, ey) -> screen pixels.
 */
export function proj(m: Metrics, top: Cfg, bot: Cfg, au: number, av: number, lzT: number, lzB: number, ex: number, ey: number): [number, number] {
  const s = Math.pow(av, 1.5), c = top.map((a, i) => a + (bot[i] - a) * s)
  const lx = (au - 0.5) * c[3], lz = lzT + (lzB - lzT) * s, cs = Math.cos(c[2]), sn = Math.sin(c[2])
  const x = c[0] + lx * cs + lz * sn, y = (m.H / 2 - m.topPx) - av * m.ph, z = c[1] - lx * sn + lz * cs, k = m.D / (m.D - z)
  return [m.W / 2 + ex + (x - ex) * k, m.H / 2 - (ey + (y - ey) * k)]
}

/**
 * The finale: the frame is shrunk z times around the rail point in the middle of the screen. Both vertex shaders do it in the last line,
 * and here is the same formula for the captions: a screen point before shrinking -> after.
 */
export const zoomed = (m: Metrics, z: number, x: number, y: number): [number, number] => [m.W / 2 + (x - m.W / 2) * z, m.topPx - RAIL + (y - m.topPx + RAIL) * z]
