// The close-up: caption, series and text colour over the curtain. It has its own DOM and styles and does not touch the canvas markup.
// The curtain (scene.ts, closeUp) covers the screen from the bottom up, so the text at the edges turns white exactly when a photo is under it:
// the bottom (ruler, “Scroll”, years) at once, the header at the very end. --cu fades the pair caption, the section and the hint (show.ts reads them too).
//
// “The whole series”: the photo stands on the left SER_W of the screen, on the paper to the right is the whole series this frame comes from, in order (ser-data.ts).
// While the page is held at the close-up pin, the left column scrolls as a tape: the face (WebGL, with relief) goes up,
// then come all the frames of the series in two columns (#cuf, DOM), and the clips in the tape play. The grid on the right is a map: it outlines the frames
// that are visible now, and a click on a frame scrolls to it. story.ts gives the tape length (serPx) to the pin of the stop, PIN.ser 0..1.
// The header and the bottom lie on two backgrounds at once: what is over the photo turns white as before; what is over the paper (right of SER_W) stays ink.
import { WORKS } from './works'
import { T, framesAndVideos, quote, say } from './i18n'
import { sstep, CU_STOP } from './timeline'
import { SER, SER_CAP, SER_PART, type SerItem } from './ser-data'
import { PIN } from './pin'
import { putText } from './at'
import { PHONE, TOUCH, vh } from './view'
import { clip, run, drop, empty } from './clip'
import type { View } from './scene'
import type { Cover } from './d3'

/** share of the screen width under the photo; on the right is the paper with the series */
export const SER_W = PHONE ? 1 : 0.6      // on a phone the face and the tape fill the screen, and a frame counter replaces the grid on the right (canvas-phone.css)
/** the series of work wi */
export const serOf = (wi: number): SerItem[] => SER[WORKS[wi].cu ?? ''] ?? []
/** the tape: two columns with a gap of FG, a frame goes to the shorter column. Clips in the tape are 3:4, like their files */
const FG = 4
export interface Slot { x: number; y: number; w: number; h: number }
/** The last frame is always large, as wide as the tape and no taller than the screen: otherwise an odd number of frames
 *  would leave black emptiness next to the last one. The columns above it
 *  are evened out: the bottom frame of the shorter column is stretched (object-fit: cover crops it at the edges) */
export function feed(wi: number, W = innerWidth, H = vh()): { slots: Slot[]; len: number } {
  const ser = serOf(wi), PW = Math.round(W * SER_W), cw = (PW - FG) / 2, y = [0, 0], low: (Slot | null)[] = [null, null]
  const slots: Slot[] = ser.slice(0, -1).map(it => {
    const c = y[0] <= y[1] ? 0 : 1, h = Math.round(cw / (it.v ? 0.75 : it.a)), s = { x: Math.round(c * (cw + FG)), y: y[c], w: Math.round(cw), h }
    y[c] += h + FG; low[c] = s; return s
  })
  const top = Math.max(y[0], y[1])
  for (const c of [0, 1]) { const s = low[c]; if (s && y[c] < top) s.h += top - y[c] }
  const last = ser[ser.length - 1]
  if (last) { const h = Math.round(Math.min(PW / (last.v ? 0.75 : last.a), H)); slots.push({ x: 0, y: top, w: PW, h }); return { slots, len: top + h } }
  return { slots, len: 0 }
}
/** how many pixels of scrolling the tape of work wi takes: exactly its length (the face leaves the screen, the tape reaches the bottom) */
export const serPx = (wi: number) => serOf(wi).length ? feed(wi).len : 0

/* the header and the bottom lie on the photo and the paper at once: what is right of the photo (class onp, set by marks()) stays ink */
const CSS = `
#cu{left:40px;right:calc(${(1 - SER_W) * 100}% + 40px);bottom:84px;color:#fff;opacity:0;pointer-events:none;will-change:transform}
#cu h2{font:500 clamp(44px,5.4vw,96px)/1 var(--f);letter-spacing:var(--lh);margin-left:-.05em;text-wrap:balance;max-width:16em}
#cu p{margin-top:16px;font-size:var(--s);opacity:.82}
@media (max-height:760px){#cu{bottom:70px}#cu h2{font-size:clamp(40px,4.6vw,72px)}}
#cuf,#cus{translate:0 var(--sy,0px)}
#cuf{left:0;top:0;width:${SER_W * 100}%;height:100%;pointer-events:none;visibility:hidden}
#cuf .lane{position:absolute;left:0;top:0;width:100%;background:#111110;will-change:transform}
#cuf img{position:absolute;object-fit:cover;background:#1a1918}
#cuf:after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,0) 18%,rgba(0,0,0,0) 55%,rgba(0,0,0,.42))}
#cus{left:${SER_W * 100}%;right:0;top:0;height:100%;background:var(--bg);pointer-events:none;visibility:hidden;padding:0 40px}
#cus .in{position:absolute;left:40px;right:40px;top:0}
#cus .k{color:var(--mute);font-size:var(--s)}
#cus h3{font:500 var(--t)/1.2 var(--f);margin-top:8px}
#cus q{display:block;margin-top:14px;font-size:var(--t);line-height:1.35;max-width:26em;quotes:none}
#cus q+.k{margin-top:4px}
#cus .g{position:relative;margin-top:28px}
#cus .g i{position:absolute;display:block;pointer-events:auto;cursor:pointer;background:#e2dfd8 center/cover no-repeat;outline:0 solid var(--ink);outline-offset:3px;transition:outline-width .2s,opacity .2s;opacity:.72}
#cus .g i.on{outline-width:1.5px;opacity:1}
#cus .g i:hover{opacity:1}
#cuf video{pointer-events:auto;cursor:pointer}
#cus .g i.v:after{content:"";position:absolute;right:6px;bottom:6px;border:5px solid transparent;border-left:8px solid #fff;border-right:0;filter:drop-shadow(0 0 2px rgba(0,0,0,.5))}
#cus .n{position:absolute;left:0;font-size:var(--s);color:var(--mute)}
#cus .n b{font-weight:400;color:var(--ink)}
html{--cu:0;--cuh:0;--cub:0}
.top,.top button{color:color-mix(in srgb,var(--ink),#fff calc(var(--cuh)*100%))}
.top .m,.top a{color:color-mix(in srgb,var(--mute),#fff calc(var(--cuh)*100%))}
.br,#hint,#up{color:color-mix(in srgb,var(--mute),#fff calc(var(--cub)*100%))}
#ruler i,#ruler i.on{background:color-mix(in srgb,var(--ink),#fff calc(var(--cub)*100%))}
html.cus .top .onp{color:var(--ink)}
html.cus .top a.onp,html.cus .br.onp{color:var(--mute)}
html.cus #ruler i.onp{background:var(--ink)}
#cap,#sec,#tip{filter:opacity(calc(1 - var(--cu)))}
/* the first line of the story under the work (story.ts) peeks in at the bottom of the screen: it cannot be seen under the curtain */
html:not(.story-c1) .st.on{filter:opacity(calc(1 - var(--cu)))}
`
const two = (n: number) => String(n).padStart(2, '0')
const count = (s: SerItem[]) => { const v = s.filter(i => i.v).length; return framesAndVideos(s.length - v, v) }

/** jump(stop, px): a click on a grid frame scrolls to the pin of stop, px pixels away from it (main.ts knows the scroll) */
export function createCloseUp(jump: (stop: number, px: number) => void = () => {}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
  const ov = document.querySelector('.ov')!
  const box = document.createElement('div'); box.id = 'cu'; box.setAttribute('aria-live', 'polite')
  const t = document.createElement('h2'), d = document.createElement('p'), more = document.createElement('p')
  box.append(t, d); if (PHONE) { more.className = 'more'; box.append(more) }
  ov.appendChild(box)
  // the tape on the left and the paper with the series on the right: at the start of .ov, under the ruler and the captions
  const fr = document.createElement('div'); fr.id = 'cuf'
  const lane = document.createElement('div'); lane.className = 'lane'; fr.appendChild(lane)
  const pane = document.createElement('div'); pane.id = 'cus'; pane.setAttribute('aria-hidden', 'true')
  ov.prepend(fr, pane)
  const root = document.documentElement
  /** clips a person stopped with a click: they do not start again until the series changes */
  const held = new Set<number>()
  let shown = -2, wiNow = -1, ser: SerItem[] = [], els: { /** what is in the tape: a photo, or a clip with its first frame (clip.ts) */ box: HTMLElement; img: HTMLImageElement; v: HTMLVideoElement | null }[] = [], cells: HTMLElement[] = [], num: HTMLElement | null = null, laid = '', slots: Slot[] = [], len = 0, seen = ''
  const last: Record<string, string> = {}
  const put = (k: string, v: number) => { const s = v.toFixed(3); if (last[k] !== s) { last[k] = s; root.style.setProperty(k, s) } }
  /** how far the curtain covers a line at height y (a share of the screen): 1 when the curtain edge is above it, 0 when it is below or the curtain is gone */
  const over = (v: View, y: number) => v.cuW < 0 ? 0 : sstep(y + 0.02, y - 0.02, v.cuTop + PIN.sy / vh()) * sstep(y - 0.02, y + 0.02, v.cuBot + PIN.sy / vh())   // PIN.sy: a close-up with a mosaic under it goes up together with the canvas

  /** builds the series of work wi: the heading and the grid on the right, empty tape frames on the left (they load when they come near) */
  function build(wi: number) {
    const cu = WORKS[wi].cu ?? ''
    wiNow = wi; ser = serOf(wi); laid = ''; seen = ''
    pane.textContent = ''; empty(lane)
    const inn = document.createElement('div'); inn.className = 'in'
    const k = document.createElement('div'); k.className = 'k'; k.textContent = T(SER_PART.has(cu) ? 'From the post' : 'The whole post')
    const h = document.createElement('h3'); h.textContent = count(ser)
    inn.append(k, h)
    const cap = SER_CAP[cu]
    more.textContent = (cap ? quote(T(cap)) + ' · ' : '') + say.under(count(ser))      // phone: there is no paper on the right, the caption and the number of frames stand under the title
    if (cap) { const q = document.createElement('q'); q.textContent = quote(T(cap)); const s = document.createElement('div'); s.className = 'k'; s.textContent = T('post caption'); inn.append(q, s) }
    const g = document.createElement('div'); g.className = 'g'
    held.clear()
    const stop = [...CU_STOP].find(([, w]) => w === wi)?.[0] ?? -1
    // a click on a grid frame: the tape moves so that the top of the frame stops just below the header
    cells = ser.map((it, n) => {
      const c = document.createElement('i'); if (it.v) c.className = 'v'
      c.addEventListener('click', () => { if (stop >= 0 && slots[n]) jump(stop, Math.max(0, Math.min(len, vh() * 0.88 + slots[n].y))) })
      g.appendChild(c); return c
    })
    num = document.createElement('div'); num.className = 'n'; g.appendChild(num)
    inn.appendChild(g); pane.appendChild(inn)
    // the clips of the series play: the same files as in the stories, /canvas/story/clip; a click pauses them
    els = ser.map((it, n) => {
      if (it.v) {
        const { box, still: img, v } = clip(`/canvas/story/clip/${it.f}`)
        v.addEventListener('click', () => { if (v.paused) { held.delete(n); run(v) } else { held.add(n); v.pause() } })
        lane.appendChild(box); return { box, img, v }
      }
      const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.dataset.src = `/canvas/ser/${it.f}.webp`
      lane.appendChild(img); return { box: img, img, v: null }
    })
  }
  /** the grid of frames under the header (as many columns as make the 3:4 frames largest while they still fit) and the places of frames in the tape */
  function layout() {
    const W = innerWidth, H = vh(), key = `${W}x${H}`
    if (laid === key || !cells.length) return
    laid = key
    marks()
    ;({ slots, len } = feed(wiNow, W, H))
    slots.forEach((s, i) => Object.assign(els[i].box.style, { left: s.x + 'px', top: s.y + 'px', width: s.w + 'px', height: s.h + 'px' }))
    lane.style.height = len + 'px'
    const inn = pane.firstElementChild as HTMLElement, g = inn.querySelector('.g') as HTMLElement
    const pw = W * (1 - SER_W) - 80, top = Math.round(H * 0.17)
    inn.style.top = top + 'px'
    const avail = H - 110 - top - g.offsetTop - 30, n = cells.length, gap = 10
    let best = 0, bc = 1
    for (let c = 2; c <= 8; c++) {
      const r = Math.ceil(n / c), w = Math.min((pw - (c - 1) * gap) / c, ((avail - (r - 1) * gap) / r) * 0.75)
      if (w > best + 0.5) { best = w; bc = c }
    }
    const w = Math.floor(best), h = Math.round(w / 0.75)
    cells.forEach((c, i) => { const x = (i % bc) * (w + gap), y = Math.floor(i / bc) * (h + gap); Object.assign(c.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }) })
    const rows = Math.ceil(n / bc)
    g.style.height = rows * h + (rows - 1) * gap + 'px'
    num!.style.top = rows * (h + gap) + 6 + 'px'
  }
  /** marks the header items, ruler ticks and bottom labels that stand over the paper (their middle is right of the photo) */
  function marks() {
    const X = innerWidth * SER_W
    document.querySelectorAll<HTMLElement>('.top span,.top button,.top a,#ruler i,.br,#hint,#up').forEach(e => {
      const r = e.getBoundingClientRect(); e.classList.toggle('onp', r.width > 0 && r.left + r.width / 2 > X)
    })
  }
  /** the tape is shifted so that its top is at top px on the screen: load what is near, play visible clips, outline visible frames in the grid */
  function sight(top: number, live: boolean) {
    const H = vh(), vis: number[] = [], play: [number, number][] = []
    slots.forEach((s, n) => {
      const a = top + s.y, b = a + s.h, { img, v } = els[n]
      const part = (Math.min(b, H) - Math.max(a, 0)) / s.h
      if (a < 2 * H && b > -H && !img.src) img.src = img.dataset.src!
      if (Math.min(b, 0.9 * H) - Math.max(a, 0.1 * H) > 0.35 * s.h || (part > 0.6)) vis.push(n)
      if (v) { if (live && !PIN.shut && part > 0.33) play.push([part, n]); else if (!v.paused) v.pause()
        if (TOUCH && v.getAttribute('src') && (a > 2.5 * H || b < -1.5 * H)) drop(v) }
    })
    play.sort((p, q) => q[0] - p[0])
    play.forEach(([, n], i) => {
      const v = els[n].v!
      if (i < 4 && !held.has(n)) run(v); else if (!v.paused) v.pause()
    })
    const key = vis.join(',')
    if (key !== seen) {
      seen = key
      cells.forEach((c, n) => c.classList.toggle('on', vis.includes(n)))
      if (PHONE && !vis.length) { if (PIN.ser < 1) num!.textContent = '' }      // phone: the face has no counter, the caption tells about the frames below; on the way out the tape takes the last number with it
      else num!.innerHTML = vis.length ? `<b>${two(vis[0] + 1)}${vis.length > 1 ? '–' + two(vis[vis.length - 1] + 1) : ''}</b> / ${two(ser.length)}` : say.face(ser.length)
    }
  }

  return {
    /** d3: what a 3D stop covers: over it the header and the bottom turn white in the same way, and the pair captions fade */
    update(v: View, d3: Cover | null = null) {
      const H = vh(), on = v.cuW >= 0
      const under = (y: number) => d3 ? sstep(y + 0.02, y - 0.02, d3.top) * sstep(y - 0.02, y + 0.02, d3.bot) : 0
      // a large work (xl.ts): the header and the bottom turn white when its sheets reach the screen edges, the pair caption fades at once
      const X = v.xl, edge = X.w < 0 ? 0 : sstep(0.045, 0.022, Math.max(X.box[0], 1 - X.box[2])), dy = PIN.sy / H
      const xt = edge * sstep(0.07, 0.03, X.box[1] + dy) * sstep(0.03, 0.07, X.box[3] + dy), xb = edge * sstep(0.93, 0.97, X.box[3])
      if (v.cuW !== shown && on) {
        shown = v.cuW; putText(t, T(WORKS[v.cuW].t)); putText(d, T(WORKS[v.cuW].d))
        build(v.cuW)
        // the grid loads all at once (small frames), the tape loads as it comes near
        ser.forEach((it, n) => { cells[n].style.backgroundImage = `url(/canvas/ser/t/${it.f}.webp)` })
      }
      root.classList.toggle('cus', on && ser.length > 0 && !PIN.head)
      const white = Math.max(over(v, 44 / H), under(44 / H), xt)
      if (PHONE) PIN.cover = white; else put('--cuh', Math.max(PIN.head, white))      // on a phone the header does not turn white, it leaves (head.ts)
      put('--cub', Math.max(over(v, 1 - 40 / H), under(1 - 40 / H), xb))
      // the pair caption stands under the pair (at about 76% of the height): it fades when the curtain reaches it and returns when the curtain is gone
      if (PHONE) {
        // phone: the caption stands lower and can take three rows. It fades when the curtain touches its bottom and returns when the edge has gone above it; the section does the same
        const cap = document.getElementById('cap')!, y = (v.m.topPx + v.m.ph + 14) / H, s = (v.m.topPx - 43) / H
        const hid = (a: number, b: number) => PIN.sy < 0 && on ? 1 : Math.max(on ? sstep(b + 0.02, b - 0.02, v.cuTop) * sstep(a - 0.02, a + 0.02, v.cuBot) : 0, d3 ? sstep(b + 0.02, b - 0.02, d3.top) * sstep(a - 0.02, a + 0.02, d3.bot) : 0)
        put('--cuc', hid(y, y + cap.offsetHeight / H)); put('--cu', hid(s, s + 18 / H))
      } else put('--cu', PIN.sy < 0 && on ? 1 : Math.max(over(v, 0.76), over(v, (v.m.topPx - 30) / H), under(0.79), under((v.m.topPx - 30) / H), X.w < 0 ? 0 : sstep(0, 0.2, X.t)))   // and the section over the rail, when the curtain covers it on the way out
      // the paper with the series and the tape are clipped by the curtain
      const clip = on ? `inset(${(v.cuTop * H).toFixed(1)}px 0 ${((1 - v.cuBot) * H).toFixed(1)}px 0)` : ''
      const vis = on && v.cuBot - v.cuTop > 0.001 && ser.length > 0 ? 'visible' : 'hidden'
      if (vis !== pane.style.visibility && vis === 'hidden') for (const { v } of els) if (v && !v.paused) v.pause()
      pane.style.visibility = vis; fr.style.visibility = vis
      if (vis === 'visible') layout()      // before off: the tape length of this series is needed in the very first frame, otherwise it would draw the tape in the wrong place
      const off = on ? PIN.ser * len : 0
      if (vis === 'visible') {
        // on a phone the tape is cut by the height of its block, not by clip-path: there its edge follows the bottom edge of the last frame exactly
        if (PHONE) { fr.style.top = (v.cuTop * H).toFixed(1) + 'px'; fr.style.height = ((v.cuBot - v.cuTop) * H).toFixed(1) + 'px' }
        else fr.style.clipPath = clip
        pane.style.clipPath = clip
        // the tape goes under the face: its top on the screen = bottom of the screen − distance covered; on entry it lags, like the face (uLag).
        // After the tape ends it keeps moving exactly with the page (PIN.cu is the pixels after the tape), and the curtain opens the rail from below.
        // If the tape left together with the curtain, it would move several times faster than the scroll and the photo would jump
        const a = 1 - v.cuTop, lag = 0.3 * a * (1 - a) * (v.cuBot < 1 ? 0 : 1)
        const top = H - off + lag * H - (PIN.ser >= 1 ? Math.max(0, PIN.cu) : 0)
        lane.style.transform = `translateY(${(PHONE ? top - v.cuTop * H : top).toFixed(1)}px)`
        // what is on the paper moves with the curtain on entry and exit and stands still at the pin
        ;(pane.firstElementChild as HTMLElement).style.transform = `translateY(${(v.cuTop * H - (PIN.ser >= 1 ? Math.max(0, PIN.cu) : 0)).toFixed(1)}px)`   // on exit it also moves with the page
        sight(top, v.cuBot - v.cuTop > 0.5)
      }
      // the close-up caption stands at the bottom of the curtain; while the curtain rises, the caption rides its top edge, and on exit it goes up together with it.
      // When the tape starts moving, the caption fades: it is about the face, and the face is leaving
      const y0 = box.offsetTop, gap = H - y0 - box.offsetHeight, top = v.cuTop * H + 40, bot = v.cuBot * H
      const y = on ? Math.max(y0, top) - Math.max(0, y0 + box.offsetHeight + gap - bot) : y0
      box.style.opacity = on ? String(sstep(0.04, 0.14, 1 - v.cuTop) * (1 - sstep(0.05 * H, 0.35 * H, off))) : '0'
      box.style.transform = `translateY(${Math.round(y - y0)}px)`
    },
  }
}
