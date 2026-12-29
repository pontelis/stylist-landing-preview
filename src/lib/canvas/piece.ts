// “Piece and look”: six full-screen spreads. On the left one piece, on the right the look built around it.
//
// The place of the spreads on the page is in timeline.ts (SPREADS: each has its own stop, SPREAD_STEP of a screen between them). The first one rises as a curtain
// when the figures of the Show have already landed back in the cards of the rail, then the halves change from the bottom up: the piece first, the look after it. After the last one the whole block goes up, and under it
// the next stop already stands. On a phone it is the same, only the piece stands above the look. The frames are 720×1280.
import { SPREADS, STOP_R, spreadAt, spreadEdge, clamp, sstep } from './timeline'
import { WORKS } from './works'
import { T } from './i18n'
import { putText } from './at'
import { GATE } from './load'
import { PHONE, POCKET, vh, safe } from './view'
import type { Cover } from './d3'
import type { View } from './scene'

/** a frame: a file in public/canvas/piece, the zoom (1: by the width of the half), the point of the frame that keeps to the middle of the half; m: the zoom and the vertical point
 *  on a phone, where the half with the piece is low and the face must not be cut by the edge */
interface Shot { f: string; z: number; cx: number; cy: number; m?: [number, number] }
interface Spread { thing: Shot & { n: string; by?: string }; look: Shot }

/** the spreads, the key is the id of a work (works.ts): the frame of the piece, its name and brand, the frame of the look */
const PAIRS: Record<string, Spread> = {
  '20': { thing: { f: '0130a', z: 1, cx: 0.52, cy: 0.42, m: [1, 0.475], n: 'Piece 1', by: '@brand' }, look: { f: '0130b', z: 1, cx: 0.5, cy: 0.44 } },
  '21': { thing: { f: '0110a', z: 1.25, cx: 0.45, cy: 0.44, n: 'Piece 2', by: '@brand' }, look: { f: '0110b', z: 1, cx: 0.5, cy: 0.49 } },
  '22': { thing: { f: '0132a', z: 1, cx: 0.5, cy: 0.45, m: [1, 0.385], n: 'Piece 3', by: '@brand' }, look: { f: '0132b', z: 1, cx: 0.5, cy: 0.385 } },
  '23': { thing: { f: '0122a', z: 1.12, cx: 0.55, cy: 0.43, m: [1, 0.365], n: 'Piece 4', by: '@brand' }, look: { f: '0122b', z: 1, cx: 0.5, cy: 0.435 } },
  '24': { thing: { f: '0108a', z: 1, cx: 0.36, cy: 0.36, n: 'Piece 5', by: '@brand' }, look: { f: '0108b', z: 1, cx: 0.5, cy: 0.385 } },
  '25': { thing: { f: '0145a', z: 1.08, cx: 0.5, cy: 0.42, m: [1, 0.4], n: 'Piece 6', by: '@brand' }, look: { f: '0145b', z: 1, cx: 0.5, cy: 0.4 } },
}
/** height of a frame to its width */
const TALL = 16 / 9
/** how many stops ahead the frames start loading; a phone lets them go when the block is farther than FAR */
const NEAR = 5, FAR = 9
/** phone: the piece stands above the look; what share of the screen it takes. An upright tablet is wide enough, there they are side by side, as on a computer */
const STACK = PHONE && POCKET, SPLIT = 0.42
/** a new frame moves slower than its half, the old one under it rises a little */
const LAG = 0.65, LIFT = 0.18
/** what share of the segment between spreads goes into the change of one half; the second one starts later than the first */
const WIPE = 0.62

const CSS = `
.spread{inset:0;z-index:1;overflow:hidden;visibility:hidden;color:#fff}
.spread .in,.spread .half,.spread .p,.spread .p>div{position:absolute;inset:0}
.spread .half,.spread .p{overflow:hidden}
/* the background while a frame is loading. It is transparent by a hair: next to a fully opaque layer Chrome without a graphics card left a piece of the canvas black */
.spread .p{background:rgb(58 50 43/.996);visibility:hidden}
.spread .p.on{visibility:inherit}
/* only the halves that are changing now have their own layer in the graphics card: for all twelve at once it would eat up its memory */
.spread.near .in,.spread .p.on,.spread .p.on>div{will-change:transform}
.spread img{position:absolute;left:0;top:0;max-width:none}
.spread .p>div:before,.spread .p>div:after{content:"";position:absolute;left:0;right:0;z-index:1}
.spread .p>div:before{top:0;height:140px;background:linear-gradient(rgba(18,14,11,.42),rgba(18,14,11,0))}
.spread .p>div:after{bottom:0;height:min(330px,46vh);background:linear-gradient(rgba(18,14,11,0),rgba(18,14,11,.3) 45%,rgba(18,14,11,.62))}
.spread .c{position:absolute;z-index:2;left:40px;right:40px;bottom:92px}
.spread .c b{display:block;font:500 clamp(28px,2.5vw,48px)/1.1 var(--f);letter-spacing:var(--lh);text-wrap:balance}
.spread .c p{margin-top:12px;min-height:1.3em;opacity:.86}
@media (max-height:680px){.spread .c{bottom:70px}}
.low .spread .c{bottom:calc(var(--low) + 22px)}
.phone .spread .p>div:before{display:none}
.phone .spread .p>div:after{height:190px}
.phone .spread .c{left:var(--e);right:var(--e)}
.phone .spread .c b{font-size:clamp(24px,4.4vw,38px);line-height:1.15}
.phone .spread .c p{margin-top:5px}
`

interface Pane { el: HTMLElement; inn: HTMLElement; im: HTMLImageElement; cap: HTMLElement; shot: Shot; side: 0 | 1; h: number; on: string }

function createBlock(from: number, to: number, o: { all: boolean }) {
  const el = document.createElement('div'), inn = document.createElement('div'), halves = [0, 1].map(() => document.createElement('div'))
  el.className = 'spread'; inn.className = 'in'; halves.forEach(h => { h.className = 'half' }); inn.append(...halves); el.append(inn); document.getElementById('ruler')!.before(el)
  const panes: Pane[][] = []
  for (let st = from; st <= to; st++) {
    const w = WORKS[STOP_R[st] - 1], s = PAIRS[w.id]
    if (!s) throw new Error(`piece.ts: work ${w.id} has spread, but there is no entry for it in PAIRS`)
    panes.push(([0, 1] as const).map(side => {
      const p = document.createElement('div'), box = document.createElement('div'), im = new Image(), cap = document.createElement('div'), n = document.createElement('b'), by = document.createElement('p')
      p.className = 'p'; cap.className = 'c'; im.alt = ''; im.draggable = false; im.decoding = 'async'
      putText(n, T(side ? w.t : s.thing.n)); putText(by, side ? T(w.d.split(' · ').pop()!) : s.thing.by ?? '')
      cap.append(n, by); box.append(im, cap); p.append(box); halves[side].append(p)
      return { el: p, inn: box, im, cap, shot: side ? s.look : s.thing, side, h: 0, on: '' }
    }))
  }

  let laid = '', /** the block covers the whole screen: the links in the captions work */ live = false
  /** the frames and the halves by the size of the window */
  function layout() {
    const W = innerWidth, H = vh(), key = `${W}x${H}x${safe()}`
    if (key === laid) return
    laid = key
    const cut = Math.round(H * SPLIT), box = STACK ? [[0, 0, W, cut], [0, cut, W, H - cut]] : [[0, 0, Math.round(W / 2), H], [Math.round(W / 2), 0, W - Math.round(W / 2), H]]
    halves.forEach((e, i) => { const [x, y, w, h] = box[i]; Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', right: 'auto', bottom: 'auto' }) })
    for (const p of panes.flat()) {
      const [, , w, h] = box[p.side], { cx, m } = p.shot, [z, cy] = STACK && m || [p.shot.z, p.shot.cy]; p.h = h
      const ih = Math.max(w * TALL * z, h), iw = ih / TALL
      // the look keeps to the top of the frame and not to its middle: in a wide window less of the height is seen, and the face must not go over the edge
      const x = clamp(w / 2 - cx * iw, w - iw, 0), y = clamp(p.side ? -(cy - 0.3516 / z) * ih : h / 2 - cy * ih, h - ih, 0)
      Object.assign(p.im.style, { width: iw.toFixed(1) + 'px', height: ih.toFixed(1) + 'px', transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` })
      // phone: the caption of the piece at the bottom of its half, the caption of the look above the ruler, higher than the bar of the browser
      p.cap.style.bottom = PHONE ? (p.side || !STACK ? H - safe() + 44 : 18) + 'px' : ''
    }
  }

  /** the frames load ahead of time, the nearest ones first, and are decoded before they are shown */
  function load(s: number) {
    if (GATE.shut && !o.all) return
    panes.forEach((pair, i) => {
      const d = Math.abs(s - (from + i))
      for (const p of pair) {
        const src = `/canvas/piece/${p.shot.f}.webp`, has = p.im.hasAttribute('src')
        if (!has && (o.all || d < NEAR)) { p.im.src = src; p.im.decode().catch(() => { /* did not arrive: retryImages will ask for it again (load.ts) */ }) }
        else if (has && POCKET && !o.all && d > FAR) p.im.removeAttribute('src')
      }
    })
  }

  function update(v: View): Cover | null {
    load(v.us)
    // near the screen the block already stands beyond its edge: the browser has time to draw the frames before they are needed
    const [a, l] = spreadEdge(v.us, { from, to }), near = v.us > from - 1.4 && v.us < to + 1.4, H = vh()
    if (near !== el.classList.contains('near')) { el.classList.toggle('near', near); el.style.visibility = near ? 'visible' : 'hidden'; if (!near) for (const p of panes.flat()) show(p, -1, 0) }
    if (!near) return null
    layout(); live = a > 0.9 && l < 0.1
    // on the way in the block rises together with the page, on the way out it goes up in the same way
    const top = (1 - a) * H, bot = (1 - l) * H
    inn.style.transform = `translateY(${(top - l * H).toFixed(1)}px)`
    const k = clamp(Math.floor(v.us), from, to), f = k < to ? clamp(v.us - k, 0, 1) : 0
    panes.forEach((pair, i) => {
      for (const p of pair) {
        const g = sstep(p.side ? 1 - WIPE : 0, p.side ? 1 : WIPE, f), j = from + i
        // its own change: j stands, the next one is still under the bottom edge of the half or has already covered it
        if (j < k || j > k + 1) show(p, -1, 0); else if (j === k) show(p, g < 1 ? 1 : -1, g); else show(p, g, 0)
      }
    })
    return a > 0 && l < 1 ? { top: top / H, bot: bot / H } : null
  }
  /** a half of a spread: a is how far it has risen (below zero: it is not there), b how far the next one has covered it */
  function show(p: Pane, a: number, b: number) {
    const key = a < 0 ? '' : `${a.toFixed(4)}/${b.toFixed(4)}/${p.h}/${live}`
    if (key === p.on) return
    p.on = key; p.el.classList.toggle('on', !!key)
    if (!key) { p.cap.classList.remove('at-on'); return }
    const y = p.h * (1 - a)
    p.el.style.transform = `translateY(${y.toFixed(1)}px)`; p.inn.style.transform = `translateY(${(-LAG * y - LIFT * p.h * b).toFixed(1)}px)`
    p.cap.classList.toggle('at-on', live && a > 0.9 && b < 0.1)
  }
  return { update, loaded: () => Promise.all(panes.flat().map(p => p.im.decode().catch(() => { /* the check will see an empty frame */ }))) }
}

export function createSpreads(o: { all: boolean }) {
  if (!SPREADS.length) return { full: () => false, update: () => null, loaded: () => Promise.resolve([]) }
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
  const all = SPREADS.map(b => createBlock(b.from, b.to, o))
  return {
    /** the canvas under the spreads is covered entirely: the scene need not be drawn */
    full: (u: number) => { const b = spreadAt(Math.round(u)); if (!b) return false; const [a, l] = spreadEdge(u, b); return a === 1 && l === 0 },
    /** a frame step; called after the scene, returns what is covered */
    update(v: View): Cover | null { let c: Cover | null = null; for (const b of all) c = b.update(v) ?? c; return c },
    /** check: the pictures have arrived */
    loaded: () => Promise.all(all.map(b => b.loaded())),
  }
}
