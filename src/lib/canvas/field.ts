// The field of frames: the second state of the same canvas. From any point of the page the sheets come off the rail and form
// a concave wall, one frame per work; a section gathers only its own works, large; a click returns to the rail, to the pair of that work.
// Here are the places of the sheets, flight timing and pointer hits; scene.ts draws the sheets, the text of the field is DOM (createFieldUI below).
import { WORKS, SECTIONS } from './works'
import { T } from './i18n'
import { clamp, NW } from './timeline'
import { TALL, EDGE, type Metrics } from './layout'
import { PHONE, safe } from './view'

/** the place of a sheet: middle (x, y from the centre of the screen, y up), depth, turn, width and height; v what share of the frame width is visible (a strip on the rail, the whole frame in the field); a from 0 to 1 how much of the sheet is there, f haze */
export interface Pose { x: number; y: number; z: number; ry: number; w: number; h: number; v: number; a: number; f: number }
/** what is gathered now: the rail, the wall with all works, or one section (its number in SECTIONS) */
export type FieldMode = 'rail' | 'wall' | number

/** The wall. Sizes in pixels of a 1440×900 window and for a camera at a distance of 1000: rows, h sheet height, gap, r arc radius, half angle to the outer column, z how far away the arc centre is */
const WALL = { rows: 3, h: 196, gap: 16, r: 1050, half: 53.95 * Math.PI / 180, z: 250 }
/** A section: up to `one` works stand in one row, more in two; h1 and h2 sheet height, w1 and w2 the largest row width, r radius of the slight bend */
const SECT = { one: 7, h1: 352, h2: 232, w1: 1220, w2: 1200, r: 1500, gap: 16 }
/** the middle of the field is this much above the middle of the screen: the title goes below */
const UP = 54
/** the flight: dur seconds per sheet, gap delay for each work farther from the open pair, max the largest delay, bend how many seconds the bottom of a sheet lags behind the top */
const FLY = { dur: 1.15, gap: 0.018, max: 0.45, bend: 0.035 }
/** changing the section: the same, but shorter */
const PICK = { ...FLY, dur: 0.85, gap: 0.014, max: 0.2 }
/** the sheet under the pointer comes forward this much, the others fade by dim */
const HOVER = { z: 46, dim: 0.38 }

/** phone: room for the header at the top and for the title with the sections at the bottom */
const PTOP = 62, PLOW = 164

const COLS = Math.ceil(NW / WALL.rows)
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** frame width of a work in shares of its height */
const ratio = (wi: number) => WORKS[wi].tall ? 0.75 * TALL : 0.75
const inSec = (s: number) => WORKS.map((_, i) => i).filter(i => WORKS[i].s === s)

export function createField() {
  let mode: FieldMode = 'rail', on = false, clk = 0, end = 0, plan = FLY, dim = 0, hover = -1, key = -1
  /** overall progress: 0 rail, 1 field; the eye, the finale scale and the rail line follow it */
  let f0 = 0, second = 1
  /** sheets that were not visible in the field: they do not fly to the rail, they appear in place */
  const anew: boolean[] = []
  const from: Pose[] = [], del = new Float32Array(NW), hv = new Float32Array(NW)
  const go = () => ease(clamp(clk / 0.95, 0, 1)), F = () => mix(f0, mode === 'rail' ? 0 : 1, go())

  /** phone: a grid from the header to the title, with as many columns as make the frames largest */
  function grid(wi: number, m: Metrics): Pose {
    const mine = mode === 'wall' || WORKS[wi].s === mode, all = mode === 'wall' || !mine ? WORKS.map((_, i) => i) : inSec(mode as number)
    const n = all.length, gap = 6, w0 = m.W - 2 * EDGE, h0 = safe() - PTOP - PLOW
    let per = 1, w = 0
    for (let c = 1; c <= 7; c++) { const r = Math.ceil(n / c), x = Math.min((w0 - (c - 1) * gap) / c, ((h0 - (r - 1) * gap) / r) * 0.75); if (x > w + 0.5) { w = x; per = c } }
    const i = all.indexOf(wi), c = i % per, row = Math.floor(i / per), rows = Math.ceil(n / per), inRow = Math.min(per, n - row * per), h = w / 0.75
    const x = (c - (inRow - 1) / 2) * (w + gap) - (mode === 'wall' ? (per - inRow) * (w + gap) / 2 : 0), y = m.H / 2 - PTOP - (h0 - rows * h - (rows - 1) * gap) / 2 - row * (h + gap) - h / 2
    return { x, y, z: mine ? 0 : -0.2 * m.D, ry: 0, w: w * (WORKS[wi].tall ? TALL : 1), h, v: 1, a: mine ? 1 : 0, f: 0 }
  }

  /** the place of a work in the field */
  function place(wi: number, m: Metrics): Pose {
    if (PHONE) return grid(wi, m)
    // g fits the field to the window, zk converts depth to the canvas camera: the picture on the screen is the same as with a camera at 1000
    const g = Math.min(m.W / 1440, m.H / 900), zk = m.D / 1000, up = UP * g, ar = ratio(wi)
    // the canvas camera stretches depth more than width, so a turned sheet stands both steeper and longer: that way its width on the screen is the same
    const turn = (a: number) => ({ ry: -Math.atan2(Math.sin(a) * zk, Math.cos(a) * g), long: Math.hypot(Math.cos(a) * g, Math.sin(a) * zk) / g })
    if (typeof mode === 'number' && WORKS[wi].s === mode) {
      const all = inSec(mode), rows = all.length <= SECT.one ? 1 : 2, per = Math.ceil(all.length / rows), i = all.indexOf(wi), row = Math.floor(i / per)
      const line = all.slice(row * per, (row + 1) * per), h = rows === 1 ? SECT.h1 : SECT.h2, wide = (a: number[]) => a.reduce((x, k) => x + h * ratio(k) + SECT.gap, -SECT.gap)
      // both rows have one height: they shrink by the widest one
      const fit = Math.min(1, (rows === 1 ? SECT.w1 : SECT.w2) / Math.max(wide(all.slice(0, per)), wide(all.slice(per)))), left = wide(line.slice(0, i % per)) + SECT.gap
      const x = (-wide(line) / 2 + (i % per ? left : 0) + h * ar / 2) * fit, a = x / SECT.r, H = h * fit * g, { ry, long } = turn(a)
      return { x: SECT.r * Math.sin(a) * g, y: up - (row - (rows - 1) / 2) * (H + SECT.gap * g), z: SECT.r * (1 - Math.cos(a)) * zk, ry, w: H * ar * long, h: H, v: 1, a: 1, f: 0 }
    }
    const c = Math.floor(wi / WALL.rows), r = wi % WALL.rows, sz = Math.min(1, 14 / COLS), a = COLS > 1 ? (c / (COLS - 1) * 2 - 1) * WALL.half : 0, H = WALL.h * sz * g, away = mode !== 'wall', { ry, long } = turn(a)
    // works of other sections step back and fade away
    return { x: WALL.r * Math.sin(a) * g, y: up - (r - 1) * (H + WALL.gap * g), z: (WALL.z - WALL.r * Math.cos(a) - (away ? 220 : 0)) * zk, ry, w: H * ar * long, h: H, v: 1, a: away ? 0 : 1, f: 0 }
  }

  /** the sheet of work wi at moment t of this flight; rail is its place on the rail in this frame */
  function at(wi: number, t: number, m: Metrics, rail: (wi: number) => Pose): Pose {
    const goal = mode === 'rail' ? rail(wi) : place(wi, m), k = clamp((t - del[wi]) / plan.dur, 0, 1), e = ease(k)
    if (e >= 1) return goal
    if (anew[wi]) return { ...goal, a: goal.a * e }
    const a = from[wi], p = {} as Pose
    for (const n of ['x', 'y', 'z', 'ry', 'w', 'h', 'v', 'a', 'f'] as const) p[n] = mix(a[n], goal[n], e)
    // each sheet follows its own arc, so on the way they spread apart instead of cutting through each other
    const arc = Math.sin(Math.PI * e) * (plan === FLY ? PHONE ? 0.4 : 1 : 0.25), g = m.H / 900      // on a phone the full arc would throw a sheet above the top of the screen
    p.z += arc * (120 + (wi * 37 % 5) * 38) * m.D / 1000; p.y -= arc * (wi % WALL.rows - 1) * 60 * g
    return p
  }

  let last: { m: Metrics; rail: (wi: number) => Pose } | null = null
  /** change the state: every sheet remembers where it is now and flies from there. cur is the work the wave starts from */
  function set(to: FieldMode, cur: number) {
    if (!last || to === mode) return
    const now = WORKS.map((_, i) => on ? at(i, clk, last!.m, last!.rail) : last!.rail(i))
    f0 = on ? F() : 0
    if (!on) second = 1
    plan = mode === 'rail' || to === 'rail' ? FLY : PICK
    const prev = mode; mode = to; on = true; clk = 0; end = 0; hover = key = -1
    now.forEach((p, i) => {
      from[i] = p; anew[i] = to === 'rail' && p.a < 0.05
      const far = plan === FLY ? Math.abs(i - cur) : typeof to === 'number' && WORKS[i].s === to ? inSec(to).indexOf(i) : typeof prev === 'number' && WORKS[i].s === prev ? 0 : typeof to === 'number' ? 0 : 6
      del[i] = Math.min(plan.max, far * plan.gap); end = Math.max(end, del[i] + plan.dur)
    })
    end += FLY.bend
  }

  return {
    /** the field is visible: flying or standing */
    on: () => on,
    mode: () => mode,
    /** the sheets have arrived */
    still: () => clk >= end,
    hover: () => hover,
    set,
    /** choosing with the keyboard: a sheet acts as if it were under the pointer */
    key(wi: number) { key = wi },
    /** works that need the full frame in the field: a section stands large and a thumbnail is not enough for it */
    wants: (wi: number) => on && typeof mode === 'number' && WORKS[wi].s === mode,
    /** a time step; returns true when the sheets are back on the rail and the field is over */
    step(dt: number, m: Metrics, rail: (wi: number) => Pose): boolean {
      last = { m, rail }
      if (!on) return false
      clk += dt
      const back = mode === 'rail'
      second = clamp(second + (back ? (clk > end - 0.5 ? dt / 0.45 : 0) : -dt / 0.4), 0, 1)
      if (back && clk >= end) { on = false; second = 1; hv.fill(0); dim = 0; return true }
      return false
    },
    /** check: straight to the end of the flight */
    finish() { clk = Math.max(clk, end); second = mode === 'rail' ? 1 : 0 },
    /** where all the sheets are now: top and bottom (the bottom lags a little, the sheet bends) */
    poses(dt: number, settle: boolean) {
      const { m, rail } = last!, kh = settle ? 1 : 1 - Math.exp(-dt * 11), live = mode !== 'rail'
      dim += ((live && hover >= 0 ? HOVER.dim : 0) - dim) * kh
      return WORKS.map((_, i) => {
        hv[i] += ((live && hover === i ? 1 : 0) - hv[i]) * kh
        const top = at(i, clk, m, rail), bot = at(i, clk - FLY.bend, m, rail), lift = hv[i] * HOVER.z * m.D / 1000
        top.z += lift; bot.z += lift
        top.f = Math.min(1, top.f + dim * (1 - hv[i]))
        return { top, bot }
      })
    },
    F, second: () => second,
    /** the height of the eye in the field: the middle of the wall */
    eyeY: (m: Metrics) => PHONE ? 0 : UP * Math.min(m.W / 1440, m.H / 900),
    /** which sheet is under the pointer; box is the sheets on the screen: left, right, top and bottom edge */
    hit(box: [number, number, number, number][], mx: number, my: number, inside: boolean) {
      let w = -1, best = Infinity
      if (mode !== 'rail' && clk > end * 0.75) {
        if (inside) for (let i = 0; i < NW; i++) {
          if (typeof mode === 'number' && WORKS[i].s !== mode) continue
          const [l, r, t, b] = box[i], pad = PHONE ? 10 : i === hover ? 6 : 0      // phone: a finger that hits a gap gets the nearest frame
          if (mx < l - pad || mx > r + pad || my < t - pad || my > b + pad) continue
          const d = Math.abs(mx - (l + r) / 2) - (i === hover ? 12 : 0); if (d < best) { best = d; w = i }
        }
        if (w < 0) w = key; else key = -1
      }
      hover = w
    },
    /** the next sheet for the arrow keys */
    next(d: 'l' | 'r' | 'u' | 'd') {
      const all = typeof mode === 'number' ? inSec(mode) : WORKS.map((_, i) => i), i = all.indexOf(hover)
      if (i < 0) return all[0]
      const per = typeof mode === 'number' ? (all.length <= SECT.one ? all.length : Math.ceil(all.length / 2)) : WALL.rows
      const step = typeof mode === 'number' ? { l: -1, r: 1, u: -per, d: per }[d] : { l: -per, r: per, u: -1, d: 1 }[d]
      return all[i + step] ?? all[i]
    },
  }
}
export type Field = ReturnType<typeof createField>

const two = (n: number) => String(n).padStart(2, '0')
const el = (id: string) => document.getElementById(id) as HTMLElement

/** The text of the field: a large title, a line about the work under the pointer, the sections; and the button in the header. ask changes the state, pick opens a work. */
export function createFieldUI(field: Field, o: { ask: (to: FieldMode) => void; pick: (wi: number) => void; busy: () => boolean }) {
  const btn = el('pbtn') as HTMLButtonElement, secs = Array.from(document.querySelectorAll<HTMLButtonElement>('#psec button')), tip = el('ptip'), big = el('pbig')
  let shown = -2, mode: FieldMode = 'rail', swap = 0
  const toMode = (i: number): FieldMode => i ? i - 1 : 'wall'
  btn.addEventListener('click', () => o.ask(field.mode() === 'rail' ? 'wall' : 'rail'))
  secs.forEach((b, i) => b.addEventListener('click', () => o.ask(toMode(i))))
  addEventListener('keydown', e => {
    if (field.mode() === 'rail' || o.busy() || e.metaKey || e.ctrlKey || e.altKey) return
    const d = ({ ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' } as const)[e.key as 'ArrowLeft']
    if (e.key === 'Escape') { o.ask(typeof field.mode() === 'number' ? 'wall' : 'rail'); btn.focus({ preventScroll: true }) }      // from a section to all works, from there to the rail
    else if (d) { e.preventDefault(); btn.focus({ preventScroll: true }); field.key(field.next(d)) }      // focus leaves the section button so that Enter opens the work
    else if (e.key === 'Enter' && field.hover() >= 0 && !(e.target as HTMLElement).closest?.('button:not(#pbtn),a')) { e.preventDefault(); o.pick(field.hover()) }
  })
  const title = () => {
    const s = typeof mode === 'number' ? mode : -1
    big.firstElementChild!.textContent = T(s < 0 ? 'All works' : SECTIONS[s]); big.lastElementChild!.textContent = String(s < 0 ? NW : inSec(s).length)
    // phone: the title takes one row, a long one is smaller
    if (PHONE) { big.style.fontSize = ''; const w = (big.firstElementChild as HTMLElement).offsetWidth, room = innerWidth - 2 * EDGE - 30; if (w > room) big.style.fontSize = Math.floor(44 * room / w) + 'px' }
  }
  return {
    /** the state changed: button, sections, title */
    mode(to: FieldMode, now: boolean) {
      const open = to !== 'rail'
      btn.textContent = T(open ? 'Close' : 'All works'); btn.setAttribute('aria-expanded', String(open))
      if (!open) { mode = to; return }
      secs.forEach((b, i) => b.setAttribute('aria-pressed', String(toMode(i) === to)))
      // phone: the sections stand in a row that moves under the finger; the chosen one is always in view
      if (PHONE) { const i = secs.findIndex((_, i) => toMode(i) === to), row = secs[i].parentElement!; row.scrollTo({ left: secs[i].offsetLeft - (row.clientWidth - secs[i].offsetWidth) / 2, behavior: now ? 'auto' : 'smooth' }) }
      const fresh = mode === 'rail'; mode = to; clearTimeout(swap)
      if (fresh || now) { big.classList.remove('sw'); title() }
      else { big.classList.add('sw'); swap = window.setTimeout(() => { title(); big.classList.remove('sw') }, 180) }
    },
    /** the line about a work: in a single row it stands under its sheet, otherwise in the middle under the field */
    update(box: [number, number, number, number][], H: number) {
      const h = mode === 'rail' ? -1 : field.hover()
      if (h !== shown) {
        shown = h; tip.style.opacity = h < 0 ? '0' : '1'
        if (h >= 0) { const w = WORKS[h], [n, t, d] = Array.from(tip.children); n.textContent = two(h + 1); t.textContent = T(w.t); d.textContent = T(w.d) }
      }
      if (h < 0) return
      const under = typeof mode === 'number' && inSec(mode).length <= SECT.one, W = innerWidth, w = tip.offsetWidth
      if (PHONE) return void (tip.style.transform = `translate(${EDGE}px,${safe() - PLOW + 12}px)`)
      const x = under ? clamp(box[h][0], 40, W - 40 - w) : (W - w) / 2, low = Math.max(...box.filter((_, i) => mode === 'wall' || WORKS[i].s === mode).map(b => b[3]))
      tip.style.transform = `translate(${Math.round(x)}px,${Math.round(Math.min(under ? box[h][3] + 12 : low + 22, H * 0.79))}px)`
    },
  }
}
