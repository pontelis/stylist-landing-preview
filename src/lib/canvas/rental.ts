// The row under the rental work (RENT in works.ts): five pieces stand in a full-screen row and open one by one with the scroll.
// An open piece is a general frame, the piece up close and a line about it under the frame (things.ts).
// The block is as tall as the screen: it comes from below, stands for PASS screens of scrolling while the pieces open, and goes up. story.ts places it.
// A mosaic instead of the row: ?rent=old
import { sstep, clamp } from './timeline'
import { T, quote } from './i18n'
import { THINGS } from './things'
import { SITE, profile } from './site'
import { PHONE, vh, safe } from './view'
import { clip, run } from './clip'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const N = THINGS.length
/** in screens of scrolling: how long the closed row stands, how long a piece takes to open, how long it stays open */
const REST = 0.15, MOVE = 0.36, STAY = 0.26
/** the whole pass while the block stands on the screen */
export const PASS = REST + N * (MOVE + STAY)
/** share of the screen width for an open piece */
const OPEN = 0.68
/** phone: share of the width for the large frame of an open piece */
const BIG = 0.6

/** scroll inside the pass → state: 0 the row is closed, k piece k is open, a fraction in between */
export function stateAt(x: number) {
  const y = x - REST; if (y <= 0) return 0
  const k = Math.min(N - 1, Math.floor(y / (MOVE + STAY)))
  return k + sstep(0, MOVE, y - k * (MOVE + STAY))
}

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }

export function createRental() {
  const root = el('article', 'st rent'); root.setAttribute('aria-label', T('Five pieces and rental'))
  const row = el('div', 'rent-row'), foot = el('div', 'rent-foot'); root.append(row, foot)
  const panels = THINGS.map(th => {
    const box = el('div', 'rent-piece'), vids: HTMLVideoElement[] = []
    const pics = th.pics.map(p => {
      const name = `/canvas/rental/${p.f}`, at = `${p.x}% ${p.y ?? 50}%`
      if (p.v) { const k = clip(name); k.still.style.objectPosition = k.v.style.objectPosition = at; vids.push(k.v); box.append(k.box); return k.box }
      const e = document.createElement('img'); e.alt = ''; e.decoding = 'async'; e.dataset.src = name + '.webp'
      e.style.objectPosition = at; box.append(e); return e
    })
    const tag = el('span', 'rent-tag', T(th.t)); if (PHONE) box.append(tag)
    row.append(box)
    const name = el('div', 'rent-name'); name.append(el('b', '', T(th.t)), el('span', 'm', T(th.d)))
    const say = el('p', 'rent-quote', quote(T(th.q)))
    foot.append(name, say)
    return { box, pics, vids, name, say, tag }
  })
  const link = el('a', 'rent-link m', SITE.rent) as HTMLAnchorElement
  link.href = profile(SITE.rent); link.target = '_blank'; link.rel = 'noopener'; foot.append(link)

  /** W: the length the pieces share: the screen width, on a phone the height of the row; full the screen width */
  let W = 1, full = 1, wide: number[][] = []
  /** widths of the five pieces in state s (integer): 0 all equal, k the k-th is open */
  const widths = (s: number) => THINGS.map((_, i) => s === 0 ? W / N : i === s - 1 ? W * OPEN : W * (1 - OPEN) / (N - 1))
  function layout(w: number, h: number) {
    // phone: the header at the top, the name of the piece and the line about it at the bottom, above the browser bar
    const rt = 60, rf = 172 + vh() - safe()
    if (PHONE) { root.style.setProperty('--rt', rt + 'px'); root.style.setProperty('--rf', rf + 'px') }
    W = PHONE ? h - rt - rf : w; full = w; root.style.height = h + 'px'; wide = Array.from({ length: N + 1 }, (_, s) => widths(s))
    panels.forEach(p => {
      if (PHONE) {
        // phone: the pieces lie as strips one under another, the open one has a large frame on the left and the other two on the right, one above the other
        const H = Math.ceil(W * OPEN), x = Math.round(w * BIG)
        p.pics.forEach((e, k) => { e.style.height = (k ? Math.ceil(H / 2) : H) + 'px'; if (k) { e.style.left = x + 'px'; e.style.width = w - x + 'px'; e.style.top = Math.round(H / 2) * (k - 1) + 'px' } })
        return
      }
      const one = W * OPEN / p.pics.length
      p.pics.forEach((e, k) => { if (k) { e.style.width = Math.ceil(one) + 1 + 'px'; e.style.left = Math.round(one * k) + 'px' } })
      p.name.style.width = W / N - 24 + 'px'
    })
    prev = NaN
  }
  let prev = NaN
  /** x: how many screens of scrolling have passed since the block stopped */
  function update(x: number) {
    const s = stateAt(clamp(x, 0, PASS)); if (s === prev) return
    prev = s
    const a = Math.floor(s), b = Math.min(N, a + 1), f = s - a, wa = wide[a], wb = wide[b]
    let acc = 0
    panels.forEach((p, i) => {
      const w = lerp(wa[i], wb[i], f), x0 = Math.round(acc); acc += w
      const x1 = i === N - 1 ? W : Math.round(acc), open = clamp(1 - Math.abs(s - (i + 1)), 0, 1)
      if (PHONE) {
        p.box.style.top = x0 + 'px'; p.box.style.height = x1 - x0 + 'px'
        p.pics[0].style.width = Math.ceil(lerp(full, full * BIG, open)) + 'px'; p.pics[0].style.height = Math.max(x1 - x0, 1) + 'px'
        const on = sstep(0.55, 1, open), row0 = clamp(1 - s * 3, 0, 1)
        // while the row is closed, the name lies on its own strip; for an open piece the name and the line stand under the row
        p.tag.style.opacity = String(row0); p.name.style.opacity = p.say.style.opacity = String(on); p.box.dataset.on = open > 0.5 ? '1' : ''
        return
      }
      p.box.style.left = x0 + 'px'; p.box.style.width = x1 - x0 + 'px'
      // the first frame of a closed piece takes all of it; when the piece opens, the frame shrinks to its share and the others come out from under it
      p.pics[0].style.width = Math.ceil(lerp(x1 - x0, W * OPEN / p.pics.length, open)) + 'px'
      // captions: in a closed row the name stands under its piece, for an open one on the left with the line about it next to it
      const row0 = clamp(1 - s * 3, 0, 1), on = sstep(0.55, 1, open)
      p.name.style.opacity = String(Math.max(row0, on))
      p.name.style.transform = `translateX(${row0 > 0 ? Math.round(W / N * i + (i ? 14 : 40)) : 40}px)`
      p.say.style.opacity = String(on)
      p.box.dataset.on = open > 0.5 ? '1' : ''
    })
  }
  /** only the clip of the open piece plays; seen: whether the block is visible */
  function play(seen: boolean) {
    for (const p of panels) for (const v of p.vids) if (seen && p.box.dataset.on) run(v); else if (!v.paused) v.pause()
  }
  return { el: root, row, layout, update, play }
}
export type Rental = ReturnType<typeof createRental>
