// The 3D stops of the canvas, the flights: through the gates (gates.ts), along a night street (street.ts), a circle of light in a dark studio (spot.ts)
// and one piece in five looks on paper (looks.ts). Here are their place on the page, the curtain and the loading.
//
// A stop rises from below as a curtain, like a close-up, so no scroll position shows a half-empty screen.
// After that the page moves inside the pin (story.ts, each flight has its length in px, the position goes to PIN.fly): flight → the screen shrinks to a sheet of the pair,
// and the real pair already stands under it. The canvas and the model appear when the stop is less than NEAR stops away; farther off the frame is not computed
// and the canvas is shrunk to a dot. On phones and tablets the flight pictures leave memory together with the canvas: four flights would take about 128 MB of it.
import { FLIGHTS, CU_STOP, flightEdge, clamp, sstep, type Flight } from './timeline'
import { proj, ZOOM } from './layout'
import { WORKS } from './works'
import { PIN } from './pin'
import { PHONE, TOUCH, vh, dots } from './view'
import { mix } from './d3gl'
import { GATE } from './load'
import { createGates, type Gates } from './gates'
import { createStreet } from './street'
import { createSpot } from './spot'
import { createLooks } from './looks'
import { largeOf, place, cover } from './xl'
import type { View } from './scene'

/** how many stops ahead to start preparing the model and when to let it go */
const NEAR = 4, FAR = 6
/** what draws the flight, the colour of the curtain until it is ready, and which sheet of the pair it lands on (always the first one on a phone) */
const KIND: Record<Flight['kind'], { make: (cv: HTMLCanvasElement, box: HTMLElement, px: number) => Gates | null; bg: string; f: 0 | 1 }> = {
  gates: { make: createGates, bg: '#1c0c07', f: 1 },
  street: { make: createStreet, bg: '#060607', f: 0 },
  spot: { make: createSpot, bg: '#000', f: 1 },
  looks: { make: createLooks, bg: 'var(--bg)', f: 0 },
}

/** a close-up stands before the flight at stop st, and its tape is going up right now (story.ts, under) */
const feed = (st: number) => PIN.out > 0 && PIN.out < 1 && CU_STOP.get(st - 1) === PIN.outW

/** what a 3D stop covers now: top and bottom in shares of the screen height (captions over it turn white, closeup.ts) */
export interface Cover { top: number; bot: number }

const CSS = `
.d3{inset:0;z-index:1;overflow:hidden;visibility:hidden}
#ruler,#hint,#up,.ov>.br{z-index:2}
.d3 .in{position:absolute;inset:0;will-change:transform}
.d3 canvas{position:absolute;inset:0;width:100%;height:100%}
.d3[data-kind=street] .in:after{content:"";position:absolute;inset:0;opacity:var(--o,1);background:linear-gradient(rgba(4,4,8,.66),rgba(4,4,8,.4) 6%,rgba(4,4,8,0) 17%,rgba(4,4,8,0) 84%,rgba(4,4,8,.5))}
`

/** one flight: its own layer, its own canvas and its own model */
function createFlight(fl: Flight, o: { all: boolean }) {
  const ruler = document.getElementById('ruler')!, kind = KIND[fl.kind], n = FLIGHTS.indexOf(fl)
  const el = document.createElement('div'), inn = document.createElement('div'), cv = document.createElement('canvas')
  el.className = 'd3'; el.dataset.kind = fl.kind; el.style.background = kind.bg; inn.className = 'in'; inn.append(cv); el.append(inn); ruler.before(el)

  let model: Gates | null = null, size = '', tried = false, ready = false, px = 0, py = 0
  /** the flight pictures are in memory or on their way there */
  let here = true
  /** the graphics card gave no context or rejected a shader: this flight is gone, the pair stands in its place at once, and the page goes on */
  let broken = false
  /** the frame that is on the flight canvas now (numbers from model.frame) and how many seconds ago it was drawn: the same one is not drawn twice */
  let shot: number[] = [], age = Infinity
  /** the canvas has the size of the window while the stop is visible or near, and a single dot when it is far */
  const fit = (g: Gates, on: boolean, q: number) => {
    const W = innerWidth, H = vh(), d = on ? dots() * q : 1, key = on ? `${W}x${H}x${d}` : ''
    if (size === key) return
    size = key; age = Infinity; if (on) g.resize(W, H, d); else g.resize(1, 1, 1)
  }

  /** the model is built ahead of time, while it cannot be seen; any step here may fail */
  function prepare(d: number, q: number) {
    if (!tried && !GATE.shut && (o.all || d < NEAR)) { tried = true; model = kind.make(cv, inn, fl.px); broken = !model }
    if (model) {
      if (d > FAR && !o.all) { fit(model, false, q); if (TOUCH && here) { here = ready = false; model.drop() } }
      if (d < NEAR && !here) { here = true; void model.take() }
      // the first frame is drawn ahead of time, while it cannot be seen: the graphics card finishes its preparation on it
      if (d < NEAR || o.all) { const was = ready; ready = model.ready(o.all); if (ready && !was && !o.all) { fit(model, true, q); model.frame({ go: 0, land: 0, photo: [0, 0, 3, 4], mx: 0, my: 0 }) } }
    }
  }

  function update(v: View, dt: number, settle: boolean, q: number, mx: number, my: number, full: boolean): Cover | null {
    const d = Math.abs(v.us - fl.stop), H = v.m.H, W = v.m.W
    if (broken) return null
    try { prepare(d, q) } catch (e) { console.error(e); broken = true }
    if (broken) { el.style.visibility = 'hidden'; return null }
    const [a, l] = flightEdge(v.us, fl.stop), on = a > 0 && l < 1
    el.style.visibility = on ? 'visible' : 'hidden'
    if (!on) { age = Infinity; return null }
    // the sheet the flight lands on: its place on the screen comes from the same projection the captions use
    const s = v.cf[2 * fl.work + (PHONE ? 0 : kind.f)]; let [x0, y0] = proj(v.m, s.top, s.top, 0, 0, 0, 0, 0, 0), [x1, y1] = proj(v.m, s.top, s.top, 1, 1, 0, 0, 0, 0)
    // the sheet shows the photo slightly zoomed in (ZOOM)
    let w = (x1 - x0) / (1 - ZOOM), h = (y1 - y0) / (1 - ZOOM), px0 = (x0 + x1 - w) / 2, py0 = (y0 + y1 - h) / 2
    // the work under the flight is already open (xl.ts): the flight lands on its large sheet, and the photo is cropped the same way as there
    const big = !PHONE && WORKS[fl.work].xl ? largeOf(fl.work)?.panels.find(p => p.from === kind.f) : undefined
    if (big) {
      const [x, y, bw, bh] = place(big, W, H), [sx, sy] = cover(bw, bh, big.a)
      ;[x0, y0, x1, y1] = [x, y, x + bw, y + bh]; w = bw / sx / (1 - ZOOM); h = bh / sy / (1 - ZOOM)
      px0 = x + bw / 2 - (sx / 2 + big.at[0] * (1 - sx)) * w; py0 = y + bh / 2 - (sy / 2 + big.at[1] * (1 - sy)) * h
    }
    // in a spread the photo lands before it starts to dissolve: the sheet is large there, and the slightest shift would show double
    // the top and the bottom move away a little before the sides: the header and the ruler are on paper at once
    // the tape of a close-up is still leaving above the flight, the curtain follows its bottom edge
    const tv = sstep(0, 0.85, l), th = sstep(0, big ? 0.88 : 1, l), top = Math.max((1 - (feed(fl.stop) ? PIN.out : a)) * H, y0 * tv), bot = mix(H, y1, tv)
    el.style.clipPath = `inset(${top.toFixed(1)}px ${((W - x1) * th).toFixed(1)}px ${(H - bot).toFixed(1)}px ${(x0 * th).toFixed(1)}px)`
    el.style.opacity = (1 - sstep(0.9, 1, l)).toFixed(3)      // the last steps: the model dissolves in the real sheet
    inn.style.setProperty('--o', (1 - sstep(0, 0.5, l)).toFixed(3))      // a shadow under the header and the ruler: they cannot be read over bright signs
    if (model && ready) {
      const ke = settle ? 1 : 1 - Math.exp(-dt * 5); px += (mx - px) * ke; py += (my - py) * ke
      fit(model, true, q)
      // the flight starts while the curtain is still rising and ends when the screen is already shrinking to the sheet
      const go = clamp((PIN.fly[n] + 0.9 * H) / (fl.px + 1.2 * H), 0, 1), now = [go, th, px0, py0, w, h, px, py]
      // the scroll and the pointer drive the flight, it does not move by itself: while nobody scrolls, the previous frame stays on the screen. Once a second it is drawn in any case
      if ((age += dt) > 1 || settle || full || now.some((x, i) => Math.abs(x - shot[i]) > (i > 1 && i < 6 ? 0.02 : i < 2 ? 1e-5 : 5e-4))) {
        model.frame({ go, land: th, photo: [px0, py0, w, h], mx: px, my: py }); shot = now; age = 0
      }
    }
    // “One piece” lies on paper: the header and the bottom stay ink over it
    return fl.kind === 'looks' ? null : { top: top / H, bot: bot / H }
  }
  return { update, /** drawn in this frame */ fresh: () => age === 0, broken: () => broken, loaded: () => model?.loaded, error: () => model?.error() }
}

export function createD3(o: { calm: boolean; all: boolean }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
  const all = FLIGHTS.map(f => createFlight(f, o))
  let q = 1, mx = 0, my = 0
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / vh() * 2 - 1 })
  return {
    /** the canvas under the stop is fully covered: the scene need not be drawn */
    full: (u: number) => FLIGHTS.some((f, i) => { const [a, l] = flightEdge(u, f.stop); return a === 1 && l === 0 && !feed(f.stop) && !all[i].broken() }),
    /** a frame; called after the scene, returns what is covered (two flights are never visible at once) */
    update(v: View, dt: number, settle: boolean, full = false): Cover | null { let c: Cover | null = null; for (const f of all) c = f.update(v, dt, settle, q, mx, my, full) ?? c; return c },
    /** at least one flight was drawn in this frame */
    fresh: () => all.some(f => f.fresh()),
    quality(v: number) { q = v },
    /** check: the pictures of all flights have arrived */
    loaded: () => Promise.all(all.map(f => f.loaded())), error: () => all.map(f => f.error()),
  }
}
