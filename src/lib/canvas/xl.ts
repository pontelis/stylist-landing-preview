// A large work: at its stop the pair opens to the full screen, without margins, and lands back on the rail.
// Each one can be arranged in its own way (LARGE below), here are three kinds:
//   half()                two frames across the full screen, a spread without white margins;
//   from: 2               a third frame opens between the two sheets of the pair;
//   black + whole + items one whole photo on black and the pieces with their names.
//
// How it works. Large sheets are drawn by the same shader as the rail (scene.ts, large): each has a place on the rail in this frame and a place on the screen,
// and it travels between them. So there is no seam, the sheet grows right out of the pair, with its relief and bend. Here are only the places, the frames and the captions.
import { T } from './i18n'
import { WORKS } from './works'
import { sstep, type Row } from './timeline'
import { putText } from './at'
import type { View } from './scene'

export interface Panel {
  /** the work whose sheet this is (a row of works); without it, a sheet of the large work itself */
  wi?: number
  /** where it grows from: 0 the left sheet of the pair, 1 the right one, 2 the seam between them */
  from: 0 | 1 | 2
  /** its own frame larger than the sheet, public/canvas/xl (and xl/depth if the sheet has no depth); without it the frame of the sheet is taken */
  src?: string
  /** the depth map: a name in public/canvas/depth or xl/depth; the frame of a sheet has its own */
  depth?: string
  /** a black sheet instead of a photo: it grows and fades to black on the way */
  black?: true
  /** the place on the screen: the left edge and the width in shares of the screen width */
  x: number; w: number
  /** the whole photo is shown: the top and the height in shares of the screen height, the width follows from its proportions (w is not needed then) */
  whole?: [number, number]
  /** which point of the photo stays when the screen crops it, like object-position */
  at: [number, number]
  /** proportions of the photo, width to height */
  a: number
  /** the sheet of the pair does not show the whole of this frame: the middle of its piece (x, y) and how many times narrower it is */
  was?: [number, number, number]
}
/** a garment on a photo shown whole: the point in shares of the photo and the side of the label */
export interface Item { n: string; by: string; uv: [number, number]; side: -1 | 1 }
/** d: its own caption line; up: the bottom of the caption is higher than usual, a share of the screen height (if there is already lettering at the bottom of the frame) */
export interface Large { panels: Panel[]; d?: string; items?: Item[]; up?: number }

const half = (a?: string, b?: string): Panel[] => [
  { from: 0, src: a, x: 0, w: .5, at: [.5, .5], a: .75 }, { from: 1, src: b, x: .5, w: .5, at: [.5, .5], a: .75 },
]
/** the key is the id of a work (works.ts). The order of the sheets is the order of drawing */
export const LARGE: Record<string, Large> = {
  '02': { panels: half(), up: .16 },
  '30': { panels: half('0125', '0123') },
  '01': { panels: [
    { from: 2, src: '0030', depth: 'xl/depth/0030', x: .31, w: .38, at: [.58, .5], a: .75 },
    { from: 0, src: '0027', x: 0, w: .31, at: [.5, .5], a: .75 }, { from: 1, src: '0028', x: .69, w: .31, at: [.5, .5], a: .75 },
  ] },
  '03': {
    d: 'One photo on black',
    panels: [
      { from: 1, black: true, x: 0, w: 1, at: [.5, .5], a: .75 },
      { from: 0, src: 'h0003', depth: 'xl/depth/h0003', x: .33, w: 0, whole: [0, .92], at: [.5, .5], a: 636 / 844, was: [.467, .4905, .9386] },
    ],
    items: [
      { n: 'Piece 1', by: '@brand', uv: [.66, .48], side: 1 },
      { n: 'Piece 2', by: '@brand', uv: [.33, .48], side: -1 },
      { n: 'Piece 3', by: '@brand', uv: [.39, .82], side: -1 },
    ],
  },
}
export const largeOf = (wi: number): Large | null => LARGE[WORKS[wi]?.id] ?? null

// A row of works (row in works.ts): works in a row stand as one row of full-screen strips and not as separate stops.
// A strip is the left sheet of a work; the open one is wider, and the second sheet comes out from behind its edge, so the work stands as a pair again, whole.
/** the sheets of the row: those farthest from the middle first, and in every work the second sheet is under the first */
export const rowPanels = (r: Row): Panel[] => Array.from({ length: r.n }, (_, i) => i).sort((a, b) => Math.abs(b - r.n / 2 + .5) - Math.abs(a - r.n / 2 + .5))
  .flatMap(i => [1, 0].map(f => ({ wi: r.from + i, from: f as 0 | 1, x: 0, w: 0, at: [.5, .5] as [number, number], a: 9 / 16 })))
/** the state of the row in this frame: the left edge and the width of every strip, px, and how far it is open */
export interface RowView { from: number; x: number[]; w: number[]; o: number[] }
/** the strips of the row: o is how far each is open. The open one shows both frames whole (a 9:16 frame as tall as the screen), the others share what is left */
export function rowLayout(from: number, o: number[], W: number, H: number): RowView {
  const n = o.length, S = o.reduce((a, b) => a + b, 0), open = Math.min(.72, 2 * H * 9 / 16 / W), rest = (1 - open) / (n - 1)
  const w = o.map((_, i) => W * ((1 - S) / n + o.reduce((s, v, k) => s + v * (k === i ? open : rest), 0))), x = [0]
  for (let i = 1; i < n; i++) x.push(x[i - 1] + w[i - 1])
  return { from, x, w, o }
}
/** the place of sheet f of work i on the screen */
export const rowPlace = (r: RowView, i: number, f: number, H: number): [number, number, number, number] => {
  const one = r.w[i] * (1 - r.o[i] / 2)
  return f ? [r.x[i] + one, 0, r.w[i] - one, H] : [r.x[i], 0, one, H]
}

/** the place of the sheet on the screen, px: left edge, top, width, height */
export function place(p: Panel, W: number, H: number): [number, number, number, number] {
  if (!p.whole) return [p.x * W, 0, p.w * W, H]
  const h = p.whole[1] * H; return [p.x * W, p.whole[0] * H, h * p.a, h]
}
/** the window in the frame for a sheet of w by h: the shares of the frame seen along x and y, like object-fit: cover */
export const cover = (w: number, h: number, a: number): [number, number] => { const c = w / h / a; return c < 1 ? [c, 1] : [1, 1 / c] }

const CSS = `
#xl{inset:0;color:#fff;opacity:0;translate:0 var(--sy,0px)}
#xl .c{position:absolute;left:40px;right:40px;bottom:74px}
#xl .c b{font-weight:500;margin-right:18px}
#xl .c span{opacity:.86}
#xl .r{position:absolute;bottom:74px;left:0}
#xl .r>*{position:absolute;left:0;bottom:0;white-space:nowrap;line-height:1.4}
#xl .r b{font-weight:500;white-space:normal;text-wrap:balance}
#xl .r p b{white-space:nowrap;margin-right:18px}
#xl .r p span{opacity:.86}
#xl .i{position:absolute;height:0}
#xl .i i{position:absolute;left:0;right:0;top:0;height:1px;background:rgba(255,255,255,.55)}
#xl .i u{position:absolute;top:-2px;width:5px;height:5px;border-radius:50%;background:#fff}
#xl .i p{position:absolute;top:9px;white-space:nowrap;line-height:1.4}
#xl .i b{display:block;font-weight:500}
#xl .i.l u{right:-2px}#xl .i.l p{left:0}#xl .i.l i{transform-origin:100% 0}
#xl .i.r u{left:-2px}#xl .i.r p{right:0;text-align:right}#xl .i.r i{transform-origin:0 0}
@media (max-height:500px){#xl .c{bottom:20px}}
`
/** captions of a large work: white over the photo, at the bottom left; on a photo with pieces a line goes from each piece to its name */
export function createLarge() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
  const box = document.createElement('div'); box.id = 'xl'
  const cap = document.createElement('div'), t = document.createElement('b'), d = document.createElement('span')
  cap.className = 'c'; cap.append(t, d); box.append(cap)
  const ov = document.querySelector('.ov')!; ov.insertBefore(box, ov.querySelector('#ruler'))      // on a phone the ruler lies in another layer (stage.ts)
  // a row of works: a strip has a number, an even row has titles, an open strip has the title and the line about the work
  let row: { box: HTMLElement; n: HTMLElement; t: HTMLElement; p: HTMLElement }[] = [], rowFrom = -1
  function rowCaps(r: RowView, W: number) {
    if (rowFrom !== r.from) {
      rowFrom = r.from; row.forEach(o => o.box.remove())
      row = r.o.map((_, i) => {
        const wi = r.from + i, box2 = document.createElement('div'), n = document.createElement('i'), t = document.createElement('b'), p = document.createElement('p'), pt = document.createElement('b'), pd = document.createElement('span')
        box2.className = 'r'; n.style.fontStyle = 'normal'; n.textContent = String(wi + 1).padStart(2, '0'); putText(t, T(WORKS[wi].t)); t.setAttribute('aria-hidden', 'true'); putText(pt, T(WORKS[wi].t)); putText(pd, T(WORKS[wi].d))
        p.append(pt, pd); box2.append(n, t, p); box.append(box2); return { box: box2, n, t, p }
      })
    }
    const S = r.o.reduce((a, b) => a + b, 0)
    row.forEach((o, i) => {
      const a = r.o[i], x = i ? r.x[i] + 16 : 40
      o.box.style.transform = `translateX(${x.toFixed(1)}px)`
      o.t.style.width = Math.round(W / r.o.length - (i ? 32 : 56)) + 'px'
      o.t.style.opacity = (1 - sstep(0, .25, S)).toFixed(3); o.n.style.opacity = (sstep(.4, .8, S) * (1 - sstep(.1, .5, a)) * .8).toFixed(3)
      o.p.style.opacity = sstep(.6, 1, a).toFixed(3); o.p.classList.toggle('at-on', a > .9)
    })
  }
  let shown = -1, laid = '', els: { el: HTMLElement; it: Item }[] = []
  return {
    update(v: View) {
      const { w, t: k } = v.xl, on = w >= 0 && k > 0
      box.style.opacity = on ? sstep(.86, .99, k).toFixed(3) : '0'; box.classList.toggle('at-on', on && k > .9)
      if (!on) return
      const { W, H } = v.m, r = v.xl.row
      row.forEach(o => { o.box.hidden = !r }); cap.hidden = !!r
      if (r) { rowCaps(r, W); els.forEach(e => e.el.remove()); els = []; shown = -1; return }
      const L = largeOf(w)!
      if (shown !== w) {
        shown = w; laid = ''; putText(t, T(WORKS[w].t)); putText(d, T(L.d ?? WORKS[w].d)); cap.style.bottom = L.up ? L.up * 100 + '%' : ''
        els.forEach(e => e.el.remove())
        els = (L.items ?? []).map(it => {
          const el = document.createElement('div'); el.className = it.side < 0 ? 'i l' : 'i r'
          const n = document.createElement('b'), by = document.createElement('span'), p = document.createElement('p')
          n.textContent = T(it.n); putText(by, it.by); p.append(n, by); el.append(document.createElement('i'), document.createElement('u'), p); box.append(el)
          return { el, it }
        })
      }
      const ph = L.panels.find(p => p.whole)
      if (ph && laid !== `${W}x${H}`) {
        laid = `${W}x${H}`; const [x, y, w, h] = place(ph, W, H)
        for (const { el, it } of els) {
          const px = Math.round(x + it.uv[0] * w), l = it.side < 0 ? 40 : px
          Object.assign(el.style, { left: l + 'px', width: (it.side < 0 ? px - 40 : W - 40 - px) + 'px', top: Math.round(y + it.uv[1] * h) + 'px' })
        }
      }
      // the lines grow out of the pieces when the photo is in place
      els.forEach(({ el }, n) => { const g = sstep(.88 + n * .02, .955 + n * .02, k); (el.firstElementChild as HTMLElement).style.transform = `scaleX(${g.toFixed(3)})`; (el.lastElementChild as HTMLElement).style.opacity = sstep(.6, 1, g).toFixed(3) })
    },
  }
}
