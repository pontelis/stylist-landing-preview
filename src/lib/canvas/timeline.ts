// Scroll -> position on the rail. The page is a stack of stops as tall as the screen (scroll-snap),
// u = scrollY / screen height. A work with a look breakdown has two stops: the pair itself and its breakdown.
import { WORKS, type Work } from './works'
import { PHONE } from './view'

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** a smooth start and end, t from 0 to 1 */
export const io = (t: number) => t * t * (3 - 2 * t)
export const sstep = (a: number, b: number, v: number) => io(clamp((v - a) / (b - a), 0, 1))

export const NW = WORKS.length

/** where on the rail each stop stands: 0 the name, 1..NW the works, NW + 1 the end */
export const STOP_R: number[] = [0]
/** stops of look breakdowns: stop number -> work number */
export const BD_STOP = new Map<number, number>()
/** close-up stops (cu in works.ts): stop number -> work number. A close-up comes after the pair (and after the breakdown if there is one) */
export const CU_STOP = new Map<number, number>()
/** which sections begin with the Show, a wide shot (show.ts): numbers in SECTIONS */
export const SHOW_SECS = [2]
/** stops of the Show: stop number -> section. The Show stands before the first pair of the section, the rail waits at that pair meanwhile */
export const SHOW_STOP = new Map<number, number>()
/** what share of the way from the Show to the next stop the figures take to land back in the cards of the rail; only then the next thing rises from below */
export const SHOW_OUT = 0.5
/** which sections end with the collage (collage.ts): numbers in SECTIONS */
export const COLLAGE_SECS: number[] = [] // the collage is switched off; to switch on: [2]
/** stops of the collage: stop number -> section. The collage stands after the last pair of the section (and its breakdown), the rail waits at that pair meanwhile */
export const COLLAGE_STOP = new Map<number, number>()
/** a 3D stop (d3.ts), a flight into the frame of a work: stop its number, work the work, px how much scrolling the flight takes inside its pin */
export interface Flight { stop: number; work: number; kind: NonNullable<Work['d3']>; px: number }
/** “One piece, different looks” (looks.ts): changes of looks in shares of the pin. lead to the first change, step from change to change, run the change itself; for the rest of a step the look stands still */
export const LOOK = { lead: 0.08, step: 0.22, run: 0.15 }
/** where the keys lead inside a flight, in shares of its pin: to the middle of the way and to the end, and in “One piece” to every look */
export const flightKeys = (f: Flight) => f.kind === 'looks' ? [1, 2, 3].map(k => LOOK.lead + LOOK.step * k - (LOOK.step - LOOK.run) / 2).concat(1) : [0.55, 1]
/** the flights in order. At the stop of a flight the rail still waits at the previous work */
export const FLIGHTS: Flight[] = []
/** large works (xl.ts): the stop of their pair -> work number. On a phone a sheet fills almost the whole screen anyway, they are ordinary there */
export const XL_STOP = new Map<number, number>()
/** a row of works at one stop (row in works.ts): stop its number, from the first work, n how many there are. The rail stands at the middle one */
export interface Row { stop: number; from: number; n: number }
export const ROWS: Row[] = []
/**
 * “Piece and look” (piece.ts): spreads in a row, each with its own stop. from and to are the first and the last of them.
 * On the page they stand closer to each other than a screen (SPREAD_STEP). The block covers the whole screen, so after the last spread the rail moves to the next work at once
 */
export interface Spreads { from: number; to: number }
export const SPREADS: Spreads[] = []
/** how many screens of scrolling from spread to spread */
export const SPREAD_STEP = PHONE ? 0.64 : 0.6
export const spreadAt = (st: number) => SPREADS.find(o => st >= o.from && st <= o.to)
/** the block of spreads: [the curtain coming in from below, leaving upwards], both from 0 to 1. The next stop is seen right under it */
export const spreadEdge = (s: number, o: Spreads): [number, number] => { const a = SHOW_STOP.has(o.from - 1) ? SHOW_OUT : 0.1; return [clamp((s - (o.from - 1 + a)) / (0.98 - a), 0, 1), clamp((s - (o.to + 0.03)) / 0.94, 0, 1)] }
export const rowOf = (wi: number) => ROWS.find(r => wi >= r.from && wi < r.from + r.n)
/** the flight at stop st, if it is a 3D one */
export const flightAt = (st: number) => FLIGHTS.find(f => f.stop === st)
WORKS.forEach((w, i) => {
  if (SHOW_SECS.includes(w.s) && (i === 0 || WORKS[i - 1].s !== w.s)) { SHOW_STOP.set(STOP_R.length, w.s); STOP_R.push(i + 1) }
  if (w.d3) { FLIGHTS.push({ stop: STOP_R.length, work: i, kind: w.d3, px: w.d3 === 'spot' ? (PHONE ? 1000 : 1300) : w.d3 === 'looks' ? (PHONE ? 1700 : 2400) : PHONE ? 1500 : 2200 }); STOP_R.push(i) }
  if (w.spread) {
    if (!WORKS[i - 1]?.spread) SPREADS.push({ from: STOP_R.length, to: STOP_R.length })
    SPREADS[SPREADS.length - 1].to = STOP_R.length; STOP_R.push(i + 1); return
  }
  if (w.xl && !PHONE) XL_STOP.set(STOP_R.length, i)
  if (w.row && !PHONE) {
    if (WORKS[i - 1]?.row === w.row) return
    const n = WORKS.filter(o => o.row === w.row).length
    ROWS.push({ stop: STOP_R.length, from: i, n }); XL_STOP.set(STOP_R.length, i); STOP_R.push(i + (n >> 1) + 1)
    return
  }
  STOP_R.push(i + 1)
  if (w.bd) { BD_STOP.set(STOP_R.length, i); STOP_R.push(i + 1) }
  if (w.cu) { CU_STOP.set(STOP_R.length, i); STOP_R.push(i + 1) }
  if (COLLAGE_SECS.includes(w.s) && (i === NW - 1 || WORKS[i + 1].s !== w.s)) { COLLAGE_STOP.set(STOP_R.length, w.s); STOP_R.push(i + 1) }
})
STOP_R.push(NW + 1)

export const STOPS = STOP_R.length
/** the breakdown of a work, if it is visible on the canvas. A spread and a work in a row have no stop for a breakdown, it stays only on the plain page (Plain.astro) */
export const partsOf = (wi: number) => [...BD_STOP.values()].includes(wi) ? WORKS[wi].bd : undefined
/** breakdown stops in order */
export const BD_STOPS = [...BD_STOP.keys()]
/** close-up stops in order */
export const CU_STOPS = [...CU_STOP.keys()]
/** stops of the Show in order */
export const SHOW_STOPS = [...SHOW_STOP.keys()]
/** stops of the collage in order */
export const COLLAGE_STOPS = [...COLLAGE_STOP.keys()]
/** the first stop of work number wi (the Show of a section does not count: the index leads straight to the pair) */
export const stopOfWork = (wi: number) => rowOf(wi)?.stop ?? STOP_R.findIndex((r, i) => r === wi + 1 && !SHOW_STOP.has(i))
/** the work a stop belongs to (a flight is already a part of its work, though the rail is still at the previous one); −1 for the name */
export const workOfStop = (st: number) => flightAt(st)?.work ?? STOP_R[st] - 1
/** where on the rail the Show of section sec stands (at its first pair) */
export const showRail = (sec: number) => { for (const [st, s] of SHOW_STOP) if (s === sec) return STOP_R[st]; return 0 }

/** the position on the rail for scroll s (in screens) */
export function railAt(s: number, R = STOP_R) {
  const i = clamp(Math.floor(s), 0, STOPS - 2)
  let f = clamp(s - i, 0, 1)
  const sp = spreadAt(i)
  // under the spreads the rail is not seen: it silently stands at the same work (a frame from the field lands at it, field.ts), and right after the last spread it moves on
  if (sp) return R[i] + (R[i + 1] - R[i]) * (i === sp.to ? sstep(0.01, 0.03, f) : sstep(0.3, 0.7, f))
  if (BD_STOP.has(i)) f = sstep(0.35, 1, f)   // after a breakdown the layers lie down first, then the rail starts smoothly (sstep and not clamp: no jerk in the speed)
  if (CU_STOP.has(i) || COLLAGE_STOP.has(i)) f = sstep(0.5, 1, f)        // after a close-up the sheet returns to the rail first, then the rail moves
  if (flightAt(i)) f = sstep(0, 0.16, f)     // the rail moves to the pair while the flight covers the whole screen
  return R[i] + (R[i + 1] - R[i]) * f
}
/**
 * Which look breakdown is open now and how far: [work number, from 0 to 1]; if none, [-1, 0].
 * A breakdown opens on the way to its stop and closes right after it, so two breakdowns are never open at the same time.
 */
export function bdAt(s: number): [number, number] {
  for (const b of BD_STOPS) {
    const v = sstep(b - 0.8, b - 0.12, s) * (1 - sstep(b + 0.03, b + 0.4, s))
    if (v > 0) return [BD_STOP.get(b)!, v]
  }
  return [-1, 0]
}

/**
 * A close-up is a curtain: a photo of the face across the full width of the screen rises from below together with the scroll and covers the rail,
 * and after the stop it goes up and uncovers the next pair. [work number, in, out]: in from 0 to 1 is
 * the share of the screen the curtain has already covered from below; out from 0 to 1 is the share it has already uncovered from below on its way up.
 * The way in goes almost one to one with the scroll, the way out ends by c + 0.5: after that the rail moves (railAt) and a story begins (story.ts)
 */
export function cuEdge(s: number): [number, number, number] {
  for (const c of CU_STOPS) {
    if (s <= c - 0.9 || s >= c + 0.5) continue
    return [CU_STOP.get(c)!, clamp((s - (c - 0.9)) / 0.88, 0, 1), sstep(c + 0.02, c + 0.5, s)]
  }
  return [-1, 0, 0]
}
/** how much a close-up covers the screen: [work number, from 0 to 1]; if none, [-1, 0] */
export function cuAt(s: number): [number, number] {
  const [w, a, b] = cuEdge(s)
  return w < 0 ? [-1, 0] : [w, Math.max(0, a - b)]
}

/** a large work: [work number, from 0 (the pair on the rail) to 1 (full screen)]; if none, [-1, 0]. The sheets grow at the end of the way in and land back at the start of the way out */
export function xlAt(s: number): [number, number] {
  // the figures of a row of works fly to it first (show.ts), so it opens later
  // and the work a flight arrives at (d3.ts) is already open under it: the flight lands right in the spread. The same under the “Piece and look” block when it goes up
  for (const [st, w] of XL_STOP) { if ((flightAt(st - 1) || SPREADS.some(o => o.to === st - 1)) && s > st - 1 && s <= st) return [w, 1]; const a = ROWS.some(r => r.stop === st) ? 0.25 : 0.46; if (s > st - a && s < st + 0.46) return [w, sstep(st - a, st - 0.02, s) * (1 - sstep(st + 0.02, st + 0.46, s))] }
  return [-1, 0]
}

/** the flight at stop st: [the curtain coming in, the landing]; the landing from 0 to 1 is the screen shrinking to a sheet of the pair */
export const flightEdge = (s: number, st: number): [number, number] => [clamp((s - (st - 0.9)) / 0.88, 0, 1), clamp((s - (st + 0.18)) / 0.78, 0, 1)]

/**
 * The Show of a section (show.ts): [section, z, side]. z is how far the figures have come from the cards of the rail (0) to their row (1).
 * On the way to the stop of the Show the cards of the section turn into figures (side −1), right after it the figures land back in the cards (side 1).
 * Meanwhile the rail moves at its own pace and nothing covers it from above: one is seen turning into the other. Backwards everything is the same in reverse
 */
export function showAt(s: number): [number, number, number] {
  for (const [st, sec] of SHOW_STOP) {
    const p = s - st
    if (p > -1 && p < SHOW_OUT) return p <= 0 ? [sec, clamp((p + 0.94) / 0.92, 0, 1), -1] : [sec, 1 - clamp((p - 0.015) / (SHOW_OUT - 0.015), 0, 1), 1]
  }
  return [-1, 0, 0]
}

/**
 * The collage at the end of a section: [section, assembly, exit]. The assembly from 0 to 1 takes the last stop before the collage almost one to one
 * with the scroll (the pairs fly together in turn), the exit from 0 to 1 is a curtain up after the stop, by c + 0.5; after that the rail moves (railAt)
 */
export function collageAt(s: number): [number, number, number] {
  for (const c of COLLAGE_STOPS) {
    if (s <= c - 0.95 || s >= c + 0.5) continue
    return [COLLAGE_STOP.get(c)!, clamp((s - (c - 0.95)) / 0.9, 0, 1), sstep(c + 0.02, c + 0.5, s)]
  }
  return [-1, 0, 0]
}
