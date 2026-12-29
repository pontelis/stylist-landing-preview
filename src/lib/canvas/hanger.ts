// The rail as clothes on hangers. The strips hang on hooks: the hand (the pointer) parts the row, the sheet under it turns to the viewer
// and shows the look, the neighbours sway. Scrolling sways them too: any jerk of the hook swings the sheet.
// Why: the viewer goes through the clothes on the rail the way a stylist does.
// In the finale, where the whole rail hangs in two rows, it is the same: the row under the hand parts both ways, the other hangs still.
// The open pair hangs straight. Here are only the physics and the places of the sheets, the scene draws them (scene.ts).
import { clamp, io } from './timeline'
import { cfg, TH, MARGIN, FIN_OFF, FIN_ROW, type Cfg, type Metrics } from './layout'

/** the physics runs in equal steps: the sway is the same at 60 and at 120 frames per second */
const STEP = 1 / 240
/**
 * show what share of the frame the sheet under the hand opens, fin the same in the finale: sheets are small there, so almost the whole look is visible, face how much turn it keeps, speed how fast it opens;
 * freq swings per second, damp damping, push the response to a jerk of the hook, hand the response to the pointer moving, max the limit of the sway in radians
 */
const HANG = { show: 0.62, fin: 0.85, face: 0.2, speed: 7.5, freq: 0.95, damp: 0.17, push: 0.0021, hand: 0.012, max: 0.34 }
/** an open sheet keeps the hand until it moves more than this many pixels away: otherwise the neighbours would steal it from each other while they move */
export const HOLD = 14

export interface HangerInput {
  /** the position of the rail in sheets, its shift and how open the breakdown is: the same that goes into cfg */
  c: number; shift: number; bd: number
  /** the finale: how far it has opened and how many times the frame is shrunk */
  fin: number; z: number
  /** the sheet under the pointer in the previous frame, the pointer x in screen pixels and how far it moved in a frame */
  hover: number; inside: boolean; mx: number; vx: number
  /** the rail is busy with something else (the Show, the entrance, the field): the strips hang as usual */
  quiet: boolean; settle: boolean; calm: boolean
}

/** kw the width of an open sheet in shares of the usual one, one number per sheet */
export function createHanger(kw: number[]) {
  const N = kw.length
  const open = new Float32Array(N), slide = new Float32Array(N)                        // how open under the hand, shift of the hook
  const yaw = new Float32Array(N), yv = new Float32Array(N), yb = new Float32Array(N)  // the sway: angle, velocity, angle of the bottom (it lags)
  const hook = new Float32Array(N), hv = new Float32Array(N)                           // the hook: where it is and how fast it moves
  let c = 0, shift = 0, fin = 0, rest = 0, free = 1, started = false, held = -1

  /** how much of a strip the sheet is now: 0 the open pair, 1 a strip */
  const strip = (t: number) => io(clamp(Math.abs(t) - 0.5, 0, 1))
  /** the width of an open sheet. A narrow window has less room between the pair and the screen edge, and the sheet opens exactly to fit it */
  const wide = (m: Metrics, k: number) => {
    const room = m.W / 2 - (k >= c ? 1 : -1) * shift - m.pw - m.gap / 2 - 24
    return Math.max(m.ws * 1.1, Math.min(m.pw * kw[k] * (HANG.show + (HANG.fin - HANG.show) * fin), room))
  }

  /** the row parts: the sheet under the hand opens and all those behind it move away from the pair. The edge closest to the pair stays, so the pointer does not slip off while the sheet grows */
  function part(m: Metrics, dt: number, i: HangerInput, fast: boolean) {
    for (let k = 0; k < N; k++) {
      const to = k === i.hover && !i.quiet && i.bd < 0.02 ? 1 : 0
      open[k] = fast ? to : open[k] + (to - open[k]) * Math.min(1, dt * HANG.speed)
      if (open[k] < 0.0005) open[k] = 0
    }
    const extra = (k: number) => open[k] ? open[k] * strip(k - c) * free * (wide(m, k) * Math.cos(TH * HANG.face) - m.ws * Math.cos(TH)) : 0
    const mid = clamp(Math.ceil(c), 0, N)
    for (let k = mid, far = 0; k < N; k++) { const x = extra(k); slide[k] = far + x / 2; far += x }
    for (let k = mid - 1, far = 0; k >= 0; k--) { const x = extra(k); slide[k] = -far - x / 2; far += x }
    // the finale: the row parts from the sheet under the hand equally both ways, the sheet itself stays on its hook
    if (fin > 0) for (let k = 0; k < N; k++) slide[k] *= 1 - fin
    if (fin > 0) for (let j = 0; j < N; j++) {
      const x = extra(j) / 2 * fin
      if (x) for (let k = 0; k < N; k++) if (k !== j && FIN_ROW[k] === FIN_ROW[j]) slide[k] += k > j ? x : -x
    }
    // at the screen edge an open sheet has nowhere to go: it pushes those in front of it towards the pair, like hangers on a real rail
    if (i.hover >= 0) held = i.hover
    if (held < 0 || open[held] < 0.001 || fin > 0) return
    const x0 = (k: number) => cfg(m, k - c, shift, i.bd, kw[k])[0], sg = held >= c ? 1 : -1, pair = shift + sg * (m.pw + m.gap / 2 + MARGIN)
    const x = x0(held) + slide[held], half = wide(m, held) * Math.cos(TH * HANG.face) / 2, len = sg * (x - pair)
    const over = clamp(sg * x + half * 1.1 - m.W / 2, 0, Math.max(0, Math.min(len * 0.8, len - half + 14))) * io(open[held])
    if (over > 0 && len > 1) for (let k = 0; k < N; k++) if (sg * (k - c) > 1) slide[k] -= sg * over * clamp(sg * (x0(k) + slide[k] - pair) / len, 0, 1)
  }

  function step(m: Metrics, dt: number, i: HangerInput) {
    const fast = i.settle || !started
    c = i.c; shift = i.shift; fin = i.fin
    free = fast ? +!i.quiet : free + (+!i.quiet - free) * Math.min(1, dt * 7)
    part(m, dt, i, fast)
    rest = fast ? 0 : Math.min(rest + dt, 0.05)
    const n = Math.floor(rest / STEP); rest -= n * STEP
    for (let k = 0; k < N; k++) {
      // where the hook has moved on the screen and how sharply: a jerk swings the sheet
      const x = (cfg(m, k - c, shift, i.bd, kw[k])[0] + FIN_OFF[k] * m.sp * fin + slide[k]) * i.z, v = dt > 0 && !fast ? (x - hook[k]) / dt : 0, kick = clamp(v - hv[k], -900, 900)
      hook[k] = x; hv[k] = v
      if (fast || i.calm || Math.abs(x) > m.W) { yaw[k] = yv[k] = yb[k] = 0; continue }
      const near = i.inside ? Math.exp(-Math.pow((m.W / 2 + x - i.mx) / (80 * i.z), 2)) : 0
      const w = 2 * Math.PI * HANG.freq * (1 + 0.13 * Math.sin(k * 2.4))      // every sheet has its own rhythm, the row does not sway in unison
      yv[k] += i.vx * near * HANG.hand - kick * HANG.push
      for (let s = 0; s < n; s++) { yv[k] += (-w * w * yaw[k] - 2 * HANG.damp * w * yv[k]) * STEP; yaw[k] += yv[k] * STEP }
      yaw[k] = clamp(yaw[k], -HANG.max, HANG.max)
      yb[k] += (yaw[k] - yb[k]) * Math.min(1, dt * 11)
    }
    started = true
  }

  /** put sheet k in place: top and bottom already lie on the rail (t is its position), the hanger adds the shift, the turn to the viewer and the sway */
  function pose(m: Metrics, k: number, t: number, top: Cfg, bot: Cfg) {
    const s = strip(t) * free, o = io(open[k]) * s, w = wide(m, k)
    for (const q of [top, bot]) { q[0] += slide[k]; q[2] *= 1 - (1 - HANG.face) * o; q[3] += (w - q[3]) * o }
    top[2] += yaw[k] * s; bot[2] += yb[k] * 1.25 * s
  }

  return {
    step, pose,
    /** how much the hanger controls the row now: 0 the rail is busy with the Show or the field, 1 it is free */
    free: () => free,
    /** how far the hook of sheet k is shifted: the section labels in the finale stand still and do not repeat the shift */
    slide: (k: number) => slide[k],
  }
}
