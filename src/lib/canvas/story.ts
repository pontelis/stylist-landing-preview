// A story under a work: at some stops the canvas can be scrolled down, where more is told about the work
// (the caption, the pieces, all frames of the series), and at the end the rail moves on to the next work already on a new level, like stairs.
//
// How it works. The page is still a stack of stops as tall as the screen (ui.ts), but after the last stop of such a work
// story.ts inserts a spacer L screens tall. Here the page scroll (page, in screens) is converted to the u
// that timeline.ts and the scene understand: while the person goes down the story, u stands at the stop of the work
// (for a breakdown and a close-up it shifts a little so that they have time to close), and on the way out u goes to the next stop.
// Nobody touches the scene: the whole WebGL canvas and its captions are shifted vertically by the CSS property translate
// (the --sy variable in canvas.css). Going down a story, the canvas goes up together with the pair; on the way out it rises from below
// while the rail moves sideways, so the next pair comes in diagonally and the previous one leaves to the upper left.
import { WORKS, RENT } from './works'
import { T, day, frames, say } from './i18n'
import { STORIES, type Story, type StoryItem } from './story-data'
import { STOP_R, STOPS, BD_STOP, CU_STOP, SHOW_STOP, XL_STOP, ROWS, FLIGHTS, SPREAD_STEP, spreadAt, flightAt, flightKeys, CU_STOPS, SHOW_STOPS, NW, sstep, clamp, railAt } from './timeline'
import { measure } from './layout'
import { PIN } from './pin'
import { createStage, type Pinned } from './stage'
import { GATE } from './load'
import { putText } from './at'
import { PHONE, TOUCH, vh } from './view'
import { clip, run, drop, empty } from './clip'
import { serPx } from './closeup'
import { LARGE } from './xl'
import { createRental, PASS, type Rental } from './rental'

const two = (n: number) => String(n).padStart(2, '0')
/** where on the screen the story begins while the canvas stands at the pair (a share of the screen height): its first line peeks in under the caption of the pair */
const TOP = 0.86
/** c1: the whole block stands below the bottom edge while the canvas is at the pair, and comes out only with the scroll */
const TOP_C1 = 1.0
const top0 = () => C1 ? TOP_C1 : TOP
/** where the story ends on the screen at the end of the descent: the way out begins after that */
const END = 0.38
/** a row of frames: the desired height (a share of the screen) and the gap */
const ROW = 0.42, GAP = 10
/** at a stop with a breakdown or a close-up u shifts by this much at the start of the descent so that they close (see bdAt and cuAt in timeline.ts) */
const Q_BD = 0.35, Q_CU = 0.5
/**
 * The pin (the hold) of every stop, in pixels of scrolling: the page moves by this much while the canvas stands at the work.
 * The hold is on both sides
 * of the stop: for the last HOLD pixels on the way in and the first HOLD pixels on the way out the canvas does not move
 */
const HOLD = 60
/** separate pins for the Show and for close-ups, px */
const HOLD_BIG = PHONE ? 130 : 300
/** the pin of a pair before it goes down into a story, px */
const HOLD_STORY = 220
/**
 * A live pin: inside a pin the picture does not stand dead but moves a little in the direction of the scroll.
 * LIVE: the speed of the rail in the pin of an ordinary pair (a share of a step per screen of scrolling; 60 px of pin is about 10 px of movement), LIVE_BIG: the Show, a pin of 300;
 * LIFT: a pair with a story below it rises a little in its long pin, pixels per pixel of scrolling
 */
const HOLD_XL = 260      // a large work (xl.ts): it fills the screen for two or three clicks of the wheel
const HOLD_ROW = 460     // a row of works: time to move the pointer over the strips
/** the Show (show.ts): the way to it and from it is longer than usual by this many screens. On the way in the cards of the rail turn into figures, on the way out the figures land back in the cards: this has to be seen */
const WAY_IN = 0.4, WAY_OUT = 1
const LIVE = 0.18, LIVE_BIG = 0.04, LIFT = 0.1
/** a live pin, the gaze: how many px from the stop it goes farthest and at how many it comes back */
const GAZE_PEAK = 140, GAZE_END = 400
/** the start screen (start.ts) lies before stop 0 and takes this many screens of scrolling: it goes up, the first screen rises after it */
const START_ZONE = 1
/** length of speeding up and braking at the edges of a pin, in screens */
const RAMP = 0.22
/** speeding up on the way down into a story. On a phone the canvas unhooks from the screen and moves with the page at once: the browser itself drives it (stage.ts) */
const RAMP_DOWN = PHONE ? 0 : RAMP
/** phone: how many screens before the story and after it the story is already on the page: a swing of the finger must not outrun the script */
const NEAR_ST = 1.5
/** phone: how many screens before the story its photos are decoded. Safari gives this work to another thread and leaves empty paper in place of a photo until it is done */
const EARLY = 3.5
/**
 * A story is a mosaic of frames across the full width, edge to edge, without paper or seams, screen after screen; the title and the facts stand above it.
 * ?story=old shows another layout: a narrow column on paper
 */
const C1 = new URLSearchParams(location.search).get('story') !== 'old'
/** the rental work: a row of pieces (rental.ts) instead of a mosaic. The mosaic: ?rent=old */
const RENTAL = C1 && new URLSearchParams(location.search).get('rent') !== 'old' ? RENT : ''
/** c1: frames appearing inside the mosaic (reveal) */
const REVEAL = false
/** c1: captions of the mosaic (the heading, “next”), placeMosaic lays them out again */
const SO = new WeakMap<HTMLElement, HTMLElement[]>()
const big = (k: number) => SHOW_STOP.has(k) || CU_STOP.has(k)
/** the pin on the way to stop k, px */
const holdIn = (k: number) => PHONE && spreadAt(k) ? 0 : big(k) ? HOLD_BIG : PHONE ? (BD_STOP.has(k) ? 20 : 0) : HOLD
/** the pin on the way from stop k, px. A close-up: the picture leaves only when the caption has reached the top edge of the screen,
 *  so the pin = the top of the caption, but no less than 300 */
const OUT = new Map<number, number>()
/** scrolling of the close-up tape at stop k, px (closeup.ts, serPx): the face and the caption stand still, the tape moves; then the pin as before */
const serLen = (k: number) => { const w = CU_STOP.get(k); return w === undefined ? 0 : serPx(w) }
/** 3D stops (d3.ts): a flight goes on inside the pin, so the pin is long */
const d3Px = (k: number) => flightAt(k)?.px ?? 0
/** the Show followed by “Piece and look” spreads: after the stop the figures land in the cards at once (show.ts), the title leaves by itself and needs no long pin */
const still = (k: number) => SHOW_STOP.has(k) && !!spreadAt(k + 1)
const holdOut = (k: number) => still(k) ? HOLD : d3Px(k) || (OUT.get(k) ?? (ROWS.some(r => r.stop === k) ? HOLD_ROW : XL_STOP.has(k) ? HOLD_XL : holdIn(k)))

/**
 * Phone. One sheet is open on the rail, so a work has two places: first the first frame of the pair, then the second. The second is shown inside
 * the stop: the page moves, u stands still, and the rail moves to the neighbouring sheet (PIN.pan, from −0.5 to 0.5). For a work with a breakdown the first frame
 * stands at the stop of the pair and is taken apart, and the second frame arrives already in the breakdown, with its own garments.
 * Ordinary works have no pins: a sheet near the middle moves slowly anyway (cfg in layout.ts), and under a finger a dead stretch feels like a fault.
 */
/** how many screens of scrolling from frame to frame */
const PITCH = 0.52
/** how many px a frame that has been taken apart stands: time to read what is worn */
const READ = 150
/** where the rail stands on the way to stop k and on the way from it */
const panIn = (k: number) => spreadAt(k) ? -0.5 : k === 0 || CU_STOP.has(k) || !!flightAt(k) || k >= STOPS - 1 && STOP_R[k] > NW ? 0.5 : -0.5
const panOut = (k: number) => spreadAt(k) || SHOW_STOP.has(k) || BD_STOP.has(k + 1) ? -0.5 : 0.5
/** the stop of an ordinary pair: neither a curtain nor a breakdown */
const plain = (k: number) => k > 0 && !big(k) && !BD_STOP.has(k) && !flightAt(k) && !spreadAt(k)
/** from stop k to the next one a “Piece and look” spread changes (piece.ts): this is shorter than a screen */
const turn = (k: number) => !!spreadAt(k) && !!spreadAt(k + 1)
/** the move of the rail from stop k to the next one, in screens, without pins */
const ride = (k: number) => turn(k) ? SPREAD_STEP : plain(k) && plain(k + 1) ? PITCH : k === 0 ? 0.8 : BD_STOP.has(k + 1) || BD_STOP.has(k) && !big(k + 1) && !flightAt(k + 1) ? 0.75 : 1
export interface StoryAt {
  /** u for timeline.ts and the scene */
  u: number
  /** the stop with a story under it, or -1 */
  j: number
  /** how many screens have been passed from this stop */
  local: number
  /** the last stop passed */
  st: number
}

/** D: the descent through the story in screens; L: its spacer on the page, that is the descent plus the hold at the stop */
interface Col { j: number; wi: number; s: Story; el: HTMLElement; grids: { el: HTMLElement; items: StoryItem[] }[]; h: number; D: number; L: number; loaded: boolean; /** the photos have been decoded ahead of time (EARLY) */ early: boolean; rent: Rental | null; /** phone: what stands on the page in place of the story (its segment for a row of pieces, otherwise el itself) */ at: HTMLElement }

/** an el where handles become links */
const nick = (tag: string, cls: string, text: string) => { const e = el(tag, cls); putText(e, text); return e }
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }

export function createStory() {
  const stage = PHONE ? createStage() : null
  // the last stop of every work with a story (after the pair, the breakdown and the close-up)
  const cols: Col[] = []
  const box = el('div'); box.id = 'story'; box.setAttribute('aria-hidden', 'false')
  const band = el('div'); band.id = 'storyband'      // on a large screen a darkening under the white header, on a phone a strip of paper (head.ts)
  if (C1) document.documentElement.classList.add('story-c1')
  document.body.append(box, band)
  const byStop = new Map<number, Col>()
  for (const s0 of STORIES) {
    // a frame already shown large between the sheets of the pair (xl.ts) is not repeated in the mosaic
    const big = PHONE ? [] : (LARGE[s0.id]?.panels ?? []).filter(p => p.from === 2).map(p => p.src)
    const s = big.length ? { ...s0, items: s0.items.filter(it => !big.includes(it.f)) } : s0
    const wi = WORKS.findIndex(w => w.id === s.id); if (wi < 0) continue
    let j = -1; STOP_R.forEach((r, i) => { if (r === wi + 1 && !SHOW_STOP.has(i) && !flightAt(i)) j = i })
    const rent = s.id === RENTAL ? createRental() : null
    const own = rent ? rent.el : build(s, wi)
    const c: Col = { j, wi, s, el: own, at: own, grids: [], h: 0, D: 1, L: 1, loaded: false, early: false, rent }
    c.el.classList.toggle('xlu', XL_STOP.has(j))
    c.grids = rent ? [] : C1 ? [{ el: c.el.querySelector<HTMLElement>('.sg')!, items: [...s.items, ...s.extra.flatMap(e => e.items)] }]
      : Array.from(c.el.querySelectorAll<HTMLElement>('.sg')).map((g, k) => ({ el: g, items: k === 0 ? s.items : s.extra[k - 1].items }))
    if (PHONE && c.rent) { c.at = el('div', 'stw'); c.at.append(c.el) }
    box.appendChild(c.at); cols.push(c); byStop.set(j, c)
  }
  cols.sort((a, b) => a.j - b.j)      // in page order: the canvas moves along its segments in it (stage.ts)

  function build(s: Story, wi: number) {
    if (C1) return buildC1(s, wi)
    const a = el('article', 'st'); a.setAttribute('aria-label', say.story(T(WORKS[wi].t)))
    // the first line, the one that peeks in under the pair: what is below
    a.append(el('div', 'sk m', s.credits.length ? 'below: pieces and the whole post ↓' : `below: the whole post, ${s.n} frames ↓`))
    const head = el('div', 'sh'), left = el('div')
    left.append(el('h3', '', T(WORKS[wi].t)))
    const cap = s.cap.trim(), same = cap === WORKS[wi].t
    if (cap && !same) left.append(el('blockquote', '', '«' + cap.replace(/(\.\.\.|…)$/, '') + (s.cut ? '…»' : '»')))
    left.append(el('p', 'm sn', same ? 'the title is the post caption' : s.cut ? 'post caption, the beginning' : cap ? 'post caption in full' : 'a post without a caption'))
    const dl = el('dl'), vids = s.items.filter(i => i.v).length
    const facts: [string, string][] = [['Work', `${two(wi + 1)} / ${two(WORKS.length)}`], ['Post', day(s.date)], ['In the post', `${s.n} ${s.n % 10 === 1 && s.n !== 11 ? 'frame' : s.n % 10 >= 2 && s.n % 10 <= 4 && (s.n < 12 || s.n > 14) ? 'frames' : 'frames'}${vids ? `, videos among them ${vids}` : ''}`]]
    if (s.credits.length) facts.push(['Pieces', `${s.credits.length}`])
    for (const [k, v] of facts) { const r = el('div'); r.append(el('dt', 'm', k), el('dd', '', v)); dl.append(r) }
    head.append(left, dl); a.append(head)
    if (s.credits.length) {
      a.append(label('What is worn'))
      const ul = el('ul', 'sc')
      for (const [n, by] of s.credits) { const li = el('li'); li.append(el('span', '', n), nick('span', 'm', by)); ul.append(li) }
      a.append(ul, el('p', 'm sn', s.extra.length ? 'from the captions of this series' : 'from the post caption'))
    }
    if (s.items.length) { a.append(label('The post in order, without the two frames of the pair', `${s.items.length}`)); a.append(el('div', 'sg')) }
    for (const e of s.extra) {
      a.append(label(`The same look, one more series · ${day(e.date)}`, `${e.items.length} frames`))
      a.append(el('div', 'sg'))
    }
    const end = el('div', 'se'), nx = WORKS[wi + 1]
    end.append(el('span', 'm', 'End of the story'), el('span', '', say.next(nx ? `${two(wi + 2)} ${T(nx.t)}` : '')))
    a.append(end)
    return a
  }
  /** c1: the “below” line, the mosaic under it; placeMosaic lays the captions (.so) over the first and the last screen */
  function buildC1(s: Story, wi: number) {
    const a = el('article', 'st c1'); a.setAttribute('aria-label', say.story(T(WORKS[wi].t)))
    const all = s.items.length + s.extra.reduce((n, e) => n + e.items.length, 0)
    a.append(el('div', 'sk m', say.below(frames(all), !!s.part)))
    const g = el('div', 'sg'), cap = s.cap.trim(), vids = s.items.filter(i => i.v).length
    const head = el('div', 'so'); head.append(el('h3', '', T(WORKS[wi].t)))
    const facts = [`${two(wi + 1)} / ${two(WORKS.length)}`, day(s.date), frames(s.n) + (vids ? `, ${T('video')} ${vids}` : '')]
    if (cap && cap !== WORKS[wi].t) facts.push('«' + cap.split('\n')[0].replace(/(\.\.\.|…)$/, '') + (s.cut || cap.includes('\n') ? '…»' : '»'))
    head.append(el('p', '', facts.join('   ·   ')))
    if (s.credits.length) head.append(el('p', 'cr', s.credits.map(([n, by]) => `${T(n)} ${by}`).join('   ·   ')))
    const nx = WORKS[wi + 1], end = el('div', 'so se1', say.next(nx ? `${two(wi + 2)} ${T(nx.t)}` : ''))
    // the ruler of frames above the mosaic: the title, a line about the series and a scale 01..N, as on a contact sheet;
    // the numbers of frames that are on the screen now get darker (rulerOn in update)
    const n = s.items.length + s.extra.reduce((k, e) => k + e.items.length, 0)
    const ru = el('div', 'sru'), top = el('div', 'srt')
    top.append(el('h2', '', T(WORKS[wi].t)), el('span', 'm', s.note ? T(s.note) : say.post(frames(n), day(s.date), !!s.part)))
    const ol = el('ol', PHONE && n > 9 ? 'many' : '')
    const its = [...s.items, ...s.extra.flatMap(e => e.items)]
    its.forEach((it, i) => ol.append(el('li', '', two(i + 1) + (it.v && !s.rows && !PHONE ? '  ' + T('video') : ''))))
    ru.append(top)
    // the team of the shoot: role, name, account
    if (s.team) {
      const dl = el('dl', 'srm')
      for (const [role, name, at] of s.team) { const d = el('div'); d.append(el('dt', 'm', T(role)), nick('dd', '', name || at)); if (name) d.append(nick('dd', 'm', at)); dl.append(d) }
      ru.append(dl)
    }
    // parts of the series above the ruler: each stands over its first frame, dark while its frames are on the screen
    if (s.rows?.some(r => r.c)) {
      const cs = el('div', 'src'), by: { c: string; n: number }[] = []
      for (const r of s.rows) { const k = r.cols.flat().length, p = by[by.length - 1]; if (p?.c === r.c) p.n += k; else by.push({ c: r.c, n: k }) }
      let i = 0
      for (const b of by) { const e = el('span', '', T(b.c)); e.style.flex = `${b.n} 0 0`; e.dataset.a = String(i); e.dataset.b = String(i += b.n); cs.append(e) }
      ru.append(cs)
    }
    ru.append(ol); a.append(ru)
    a.append(g); SO.set(g, [head, end])
    return a
  }
  function label(t: string, r = '') { const d = el('div', 'sl m'); d.append(el('span', '', t), el('span', '', r)); return d }

  /** P[k]: where on the page (in screens) stop k begins */
  let P: number[] = [], E: number[] = [], held: Pinned[] = [], H = 1, prevSy = '', prevOn: Col | null = null, x0 = 0, cw = 0

  /** a story right under a close-up tape: the tape has reached its bottom, and the page goes on at the same speed,
   *  without a pin and without speeding up, and the close-up goes up as a whole and closes only when it is off the screen */
  const after = (k: number) => serLen(k) > 0 && byStop.has(k)
  /** after a close-up tape the next stop lies right under it. On a phone it is always so, on a large screen before a flight (d3.ts):
   *  otherwise the tape goes up, the flight already rises from below, and the pair that has just been shown is seen between them once more */
  const under = (k: number) => CU_STOP.has(k) && !byStop.has(k) && (PHONE || !!flightAt(k + 1) && serLen(k) > 0)

  function layout() {
    const W = innerWidth; H = vh()
    const m = measure(W, H); cw = 2 * m.pw + m.gap; x0 = Math.round(W / 2 - cw / 2)
    // c1: a mosaic across the full width; --side = the margin of the pair on each side, the block opens from it to the edges (see update)
    if (C1) { box.style.setProperty('--side', Math.max(0, x0) + 'px'); cw = W; x0 = 0 }
    box.style.left = x0 + 'px'; box.style.width = cw + 'px'
    // the top of the close-up caption for every such stop: put its title into #cu and measure
    OUT.clear()
    const cu = document.getElementById('cu')
    if (cu) {
      const t = cu.children[0] as HTMLElement, d = cu.children[1] as HTMLElement, t0 = [...t.childNodes], d0 = [...d.childNodes]
      for (const [k, wi] of CU_STOP) { t.textContent = T(WORKS[wi].t); d.textContent = T(WORKS[wi].d); const L = serLen(k); OUT.set(k, L > 0 ? (byStop.has(k) ? L : L + 120) : Math.max(HOLD_BIG, cu.offsetTop)) }   // with a tape the caption has already faded: a short pin after the tape and the curtain leaves
      t.replaceChildren(...t0); d.replaceChildren(...d0)
    }
    if (PHONE) for (let k = 1; k < STOPS - 1; k++) if (panIn(k) !== panOut(k)) OUT.set(k, Math.round(PITCH * H) + (BD_STOP.has(k) ? 2 * READ : 0))
    for (const c of cols) {
      for (const g of c.grids) (C1 ? placeMosaic : placeGrid)(g.el, g.items, c)
      c.el.style.visibility = 'hidden'; c.el.style.display = 'block'
      c.h = c.el.offsetHeight
      c.el.style.display = ''; c.el.style.visibility = ''
      if (c.rent) c.rent.layout(W, H)
      c.D = c.rent ? 1 + PASS : Math.max(C1 ? 0.5 : 1.1, (top0() * H + c.h - (C1 ? 1 : END) * H) / H); if (!OUT.has(c.j)) OUT.set(c.j, Math.max(holdIn(c.j), HOLD_STORY)); else if (PHONE && !CU_STOP.has(c.j)) OUT.set(c.j, OUT.get(c.j)! + 90)
      const q = holdOut(c.j) / H + RAMP_DOWN; c.L = q + c.D - descend(q, c.j)   // the descent begins with the pin and a smooth start, so it is a little longer than the story itself
    }
    // spacers after the stops
    const stops = document.querySelectorAll<HTMLElement>('.stop')
    if (!PHONE) document.querySelectorAll('.stsp').forEach(e => e.remove())
    // E[k]: an addition to segment k when the pin at its edges is longer than usual (the hold does not eat up the move itself)
    P = [START_ZONE]; E = []
    if (!PHONE) { const sp = el('div', 'stsp'); sp.style.height = START_ZONE * 100 + 'vh'; stops[0]?.before(sp) }
    for (let k = 0; k < STOPS; k++) {
      const c = byStop.get(k)
      E[k] = under(k) ? serLen(k) / H : PHONE ? (c ? 1 : ride(k) + holdOut(k) / H) + (k + 1 < STOPS ? holdIn(k + 1) / H : 0) - 1 : ((c ? 0 : holdOut(k) - HOLD) + (k + 1 < STOPS ? holdIn(k + 1) - HOLD : 0)) / H + (turn(k) ? SPREAD_STEP - 1 : 0)
      E[k] += SHOW_STOP.has(k + 1) ? WAY_IN : SHOW_STOP.has(k) ? WAY_OUT : 0
      const extra = (c ? c.L : 0) + E[k]
      if (!PHONE && stops[k]) stops[k].style.height = extra < 0 ? (1 + extra) * 100 + 'vh' : ''      // the spreads stand closer to each other than a screen
      if (!PHONE && extra > 0 && stops[k]) { const sp = el('div', 'stsp'); sp.style.height = (extra * 100) + 'vh'; stops[k].after(sp) }
      P.push(P[k] + 1 + extra)
    }
    // on a phone the stops are not equal to the screen: they have no height of their own (canvas-phone.css), one spacer holds the whole length of the page
    if (PHONE) (document.querySelector<HTMLElement>('.stsp') ?? document.body.appendChild(el('div', 'stsp'))).style.height = Math.round((P[STOPS - 1] + 1) * H) + 'px'      // stays in place: without it the page would become short for a moment and the scroll would fall back to the start
    if (PHONE) {
      // the stories stand in their places on the page, and the canvas on the segments between them (stage.ts)
      held = [{ from: P[0], to: P[STOPS - 1] }]
      for (const c of cols) {
        const y = P[c.j] + holdOut(c.j) / H
        held[held.length - 1].to = y; held.push({ from: P[c.j] + c.L + 1, to: P[STOPS - 1] })
        c.at.style.top = Math.round((y + top0()) * H) + 'px'
        if (c.rent) c.at.style.height = Math.round(c.D * H) + 'px'      // the row of pieces sticks to the top of the screen and stands while they open
      }
      held[held.length - 1].end = true
    }
  }

  function fig(it: StoryItem, c: Col, x: number, y: number, w: number, h: number) {
    const f = el('figure'); f.style.cssText = `left:${x}px;top:${Math.round(y)}px;width:${w}px;height:${Math.round(h)}px`
    // a video of the series plays by itself (without sound) while it is visible: a silent clip from story/clip over its first frame (clip.ts)
    let img: HTMLImageElement
    if (it.v) { const k = clip(`/canvas/story/clip/${it.f}`); img = k.still; f.append(k.box, el('figcaption', '', T('video'))) }
    else { img = el('img') as HTMLImageElement; img.alt = ''; img.decoding = 'async'; img.dataset.src = `/canvas/story/${it.f}.webp`; f.append(img) }
    if (c.loaded) img.src = img.dataset.src!
    return f
  }
  /** c1: a mosaic in columns across the full width, taller than the screen. Frames go to columns as in masonry: each next one to the shortest column, the frame height
   *  follows from its proportions. Then every column is stretched or shrunk a little to the common height T (the frame is cropped by object-fit: cover
   *  by a few percent). The edges come from rounding running sums, so neighbouring frames meet at one pixel:
   *  no seams and no paper. The wide column is on the left in even stories and on the right in odd ones */
  const COLW: Record<number, number[]> = { 1: [1], 2: [.55, .45], 3: [.42, .29, .29], 4: [.34, .22, .22, .22] }
  function placeMosaic(g: HTMLElement, items: StoryItem[], c: Col) {
    empty(g)
    if (c.s.rows) { placeRows(g, items, c, c.s.rows); return }
    const n = items.length, k = n <= 1 ? 1 : n <= 3 || PHONE ? 2 : n <= 9 ? 3 : 4
    const ws = PHONE && k === 2 ? [.5, .5] : c.j % 2 ? [...COLW[k]].reverse() : COLW[k], wpx = ws.map(f => f * cw)
    const colItems: StoryItem[][] = ws.map(() => []), hs = ws.map(() => 0)
    for (const it of items) { let m = 0; hs.forEach((h, i) => { if (h < hs[m]) m = i }); colItems[m].push(it); hs[m] += wpx[m] / it.a }
    const T = Math.max(1.25 * H, hs.reduce((x, y) => x + y, 0) / k)
    let acc = 0, col = 0
    ws.forEach((wf, i) => {
      const xa = Math.round(acc * cw), xb = Math.round((acc + wf) * cw); acc += wf
      const nat = colItems[i].map(it => wpx[i] / it.a), sum = nat.reduce((x, y) => x + y, 0) || 1
      let y = 0
      colItems[i].forEach((it, r) => {
        const ya = Math.round(y * T / sum), yb = Math.round((y + nat[r]) * T / sum); y += nat[r]
        const f = fig(it, c, xa, ya, xb - xa, yb - ya); f.dataset.c = String(col); f.dataset.i = String(items.indexOf(it)); g.append(f)
      })
      col++
    })
    g.style.height = Math.round(T) + 'px'
    // the captions lie in the mosaic itself: the heading at the bottom of the first screen, “next” at the very bottom
    const [head, end] = SO.get(g) ?? []
    if (head) { head.style.top = Math.min(H, T) + 'px'; g.append(head) }
    if (end) { end.style.top = Math.round(T) + 'px'; g.append(end) }
  }
  /** phone: the frames of each part stand in two columns, each next one in the shorter column; the order of parts is the same */
  function twoCols(rows: NonNullable<Story['rows']>, items: StoryItem[]) {
    const by: { c: string; all: number[] }[] = []
    for (const r of rows) { const p = by[by.length - 1]; if (p?.c === r.c) p.all.push(...r.cols.flat()); else by.push({ c: r.c, all: r.cols.flat() }) }
    return by.map(({ c, all }) => {
      if (all.length < 2) return { c, cols: [all] }
      const cols: number[][] = [[], []], h = [0, 0]
      for (const i of [...all].sort((a, b) => a - b)) { const k = h[0] <= h[1] ? 0 : 1; cols[k].push(i); h[k] += 1 / items[i].a }
      return { c, cols: cols.filter(x => x.length) }
    })
  }
  /** a mosaic laid out by hand (rows): every row takes the full width, and the column widths are chosen so that all columns of a row
   *  come out equal in height without cropping: a column of width w with frames of proportions a has height w·Σ(1/a), so w ~ 1/Σ(1/a) */
  function placeRows(g: HTMLElement, items: StoryItem[], c: Col, rows: NonNullable<Story['rows']>) {
    let y0 = 0
    if (PHONE) rows = twoCols(rows, items)
    for (const { cols: cs } of rows) {
      const sum = cs.map(col => col.reduce((s, i) => s + 1 / items[i].a, 0)), T = cw / sum.reduce((s, v) => s + 1 / v, 0)
      const y1 = y0 + T; let x = 0
      cs.forEach((col, j) => {
        const xa = Math.round(x), xb = j === cs.length - 1 ? cw : Math.round(x + T / sum[j]); x += T / sum[j]
        let y = y0
        for (const i of col) {
          const h = T / sum[j] / items[i].a, ya = Math.round(y), yb = Math.round(y + h); y += h
          const f = fig(items[i], c, xa, ya, xb - xa, yb - ya); f.dataset.c = String(j); f.dataset.i = String(i); g.append(f)
        }
      })
      y0 = y1
    }
    g.style.height = Math.round(y0) + 'px'
  }
  /** c1: dark numbers on the ruler for frames that are at least a third visible now */
  function rulerOn(c: Col) {
    const lis = c.el.querySelectorAll<HTMLElement>('.sru li'); if (!lis.length) return
    const on = new Set<number>()
    for (const f of c.el.querySelectorAll<HTMLElement>('.sg figure')) {
      const r = f.getBoundingClientRect(), vis = (Math.min(r.bottom, H) - Math.max(r.top, 0)) / Math.max(1, r.height)
      if (vis > 0.33) on.add(Number(f.dataset.i))
    }
    lis.forEach((li, i) => li.classList.toggle('on', on.has(i)))
    c.el.querySelectorAll<HTMLElement>('.src span').forEach(s => { const a = Number(s.dataset.a), b = Number(s.dataset.b); s.classList.toggle('on', [...on].some(i => i >= a && i < b)) })
  }
  /** c1: frames appear with the scroll. While a frame comes in from below, the picture opens from top to bottom (the opening edge runs ahead of the visible part, so the dark background of the frame is almost not seen)
   *  (not out of paper) and settles from a zoom of 1.35 to 1.08, coming up from 70 px below; after that it moves inside the frame a little slower than the page (parallax).
   *  The columns are late one after another by REV_LAG of the screen, so a row opens as a wave and not all at once */
  const REV = 0.45, REV_LAG = 0.06
  function reveal(c: Col) {
    for (const f of c.el.querySelectorAll<HTMLElement>('.sg figure')) {
      const r = f.getBoundingClientRect()   // and off the screen too: below, a frame has to wait closed, above, open
      const lag = Number(f.dataset.c || 0) * REV_LAG
      const t = clamp((H - r.top) / H / REV - lag / REV, 0, 1), e = 1 - (1 - t) ** 3
      const py = ((r.top + r.height / 2) / H - 0.5) * -0.06 * r.height
      f.style.setProperty('--r', e.toFixed(3)); f.style.setProperty('--py', py.toFixed(1) + 'px')
    }
  }
  // rows of frames by the column width: the frames of a row have one height, a row is filled until it is lower than ROW of the screen
  function placeGrid(g: HTMLElement, items: StoryItem[], c: Col) {
    empty(g)
    const want = ROW * H; let y = 0, i = 0
    while (i < items.length) {
      let sum = 0, k = i
      while (k < items.length) { sum += items[k].a; k++; if ((cw - GAP * (k - i - 1)) / sum <= want) break }
      let h = (cw - GAP * (k - i - 1)) / sum; const last = k >= items.length && h > want * 1.15
      if (last) h = want
      let x = 0
      for (let n = i; n < k; n++) {
        const it = items[n], w = n === k - 1 && !last ? cw - x : Math.round(h * it.a)
        g.append(fig(it, c, x, y, w, h))
        x += w + GAP
      }
      y += h + GAP; i = k
    }
    g.style.height = Math.max(0, Math.round(y - GAP)) + 'px'
  }

  /** where on the page a stop is (in screens); −1 is the start screen, the very top */
  const page = (stop: number) => stop < 0 ? 0 : P[clamp(Math.round(stop), 0, P.length - 1)] ?? stop

  /** the speed of the rail in the pin of stop k. A close-up stands still (the tape moves there), over a story the pair moves up (LIFT), at the end of the canvas we stand still too */
  const live = (k: number) => PHONE || k >= STOPS - 1 || CU_STOP.has(k) || byStop.has(k) || XL_STOP.has(k) || spreadAt(k) || d3Px(k) ? 0 : SHOW_STOP.has(k) ? LIVE_BIG : LIVE
  /**
   * The way along segment k, len screens long, 0..1. The speed: slow in the pin of stop k (va), after the pin it grows to full over RAMP of the screen,
   * then it is constant and falls the same way to the speed of pin k + 1 (vb). The speed has no jumps, so the picture does not jerk at the edges of a pin.
   * out: the segment begins with pin k (after a story there is none, the canvas is still below); scale: what share of a step of u is left for this segment
   */
  const pin = (x: number, k: number, len: number, out: boolean, scale = 1) => {
    if (PHONE && out && (turn(k) || plain(k) && plain(k + 1))) return clamp((x - holdOut(k) / H) / ride(k), 0, 1)      // from frame to frame without speeding up: the sheet itself moves slowly near the middle
    const va = out ? live(k) : 0, vb = live(k + 1) / scale
    const lo = out ? holdOut(k) / H : 0, hi = len - (k + 1 < STOPS ? holdIn(k + 1) : 0) / H, L = hi - lo, r = Math.min(RAMP, L / 2)
    const V = (1 - va * lo - vb * (len - hi) - (va + vb) / 2 * r) / (L - r)
    if (x <= lo) return va * x
    if (x >= hi) return 1 - vb * (len - x)
    if (x < lo + r) { const y = x - lo; return va * lo + va * y + (V - va) * y * y / (2 * r) }
    if (x > hi - r) { const y = hi - x; return 1 - vb * (len - hi) - vb * y - (V - vb) * y * y / (2 * r) }
    return va * lo + (va + V) / 2 * r + V * (x - lo - r)
  }
  /** the descent into a story: how many screens are passed over x screens of scrolling. In the pin the pair rises a little (LIFT), after it speeds up to the speed of the page over RAMP of the screen */
  const lift = (k: number) => PHONE || CU_STOP.has(k) || XL_STOP.has(k) ? 0 : LIFT
  const descend = (x: number, k: number) => {
    if (after(k)) return Math.max(0, x - holdOut(k) / H)   // after a close-up tape the page is already moving, the story picks up its speed without a start
    const v = lift(k), h = holdOut(k) / H, e = Math.min(h, 40 / H)
    if (x < e) return v * x * x / (2 * e)
    if (x < h) return v * (x - e / 2)
    const y = x - h, d = v * (h - e / 2)
    return y < RAMP_DOWN ? d + v * y + (1 - v) * y * y / (2 * RAMP_DOWN) : d + (1 + v) / 2 * RAMP_DOWN + y - RAMP_DOWN
  }
  function at(p: number): StoryAt {
    let k = 0
    while (k < STOPS - 1 && P[k + 1] <= p) k++
    const local = p - P[k], c = byStop.get(k)
    // after the tape the next stop already stands under it, and the tape goes up as an ordinary page (PIN.out)
    if (under(k)) return { u: local > serLen(k) / H ? k + 1 : k, j: -1, local: 0, st: k }
    if (!c) { const len = 1 + E[k]; return { u: k + pin(clamp(local, 0, len), k, len, true), j: -1, local: 0, st: k } }
    const q = BD_STOP.has(k) ? Q_BD : CU_STOP.has(k) ? Q_CU : 0
    // the descent: for the first HOLD pixels the canvas stands at the work, then it moves; local is the descent covered
    if (local < c.L) { const d = descend(local, k); return { u: k + q * (after(k) ? sstep(1.05, 1.4, d) : sstep(0, 0.35, d)), j: k, local: d, st: k } }
    // the way out: a hold only on the way to the next work (on the way from this one the canvas is still below, off the screen)
    const len = 1 + E[k]; return { u: k + q + (1 - q) * pin(clamp(local - c.L, 0, len), k, len, false, 1 - q), j: k, local: c.D + (local - c.L), st: k }
  }

  /** phone: where on the page sheet k of the rail stands (0 is the first frame of the first work): the finger leads there */
  const pageOfSheet = (k: number) => {
    const st = STOP_R.findIndex((r, i) => r === (k >> 1) + 1 && !SHOW_STOP.has(i) && !flightAt(i)); if (spreadAt(st)) return P[st]      // a spread has one place: the piece and the look are on it together
    const bd = BD_STOP.has(st + 1) ? st + 1 : st
    return k % 2 ? P[bd] + PITCH + (bd !== st ? READ + READ / 2 : 0) / H : P[st]
  }
  /** phone: all the places a sideways finger goes through: frames of pairs, breakdowns, the Show, close-ups, the gates, the name and the end */
  const places = () => [...new Set([0, ...P.slice(0, STOPS), ...WORKS.flatMap((_, i) => [pageOfSheet(2 * i), pageOfSheet(2 * i + 1)])])].sort((a, b) => a - b)
  /** phone: which frame of the pair is in the middle. Inside a stop the rail goes from the first to the second, on the way to the next work c = 2r − 1.5 + pan grows by one sheet */
  function panAt(p: number, a: StoryAt) {
    const k = a.st, A = panIn(k), B = panOut(k), y = (p - P[k]) * H - (BD_STOP.has(k) ? READ : 0), t = clamp(y / (PITCH * H), 0, 1)
    if (A !== B && t < 1) return A + (B - A) * (BD_STOP.has(k) ? sstep(0, 1, t) : t)
    if (k >= STOPS - 1) return B
    if (CU_STOP.has(k) && a.u > k) return panIn(k + 1)
    const dr = STOP_R[k + 1] - STOP_R[k]
    return B + (panIn(k + 1) - B) * (dr ? (railAt(a.u) - STOP_R[k]) / dr : clamp(a.u - k, 0, 1))
  }
  /** shifts the canvas and the story; p is the page scroll in screens */
  /** the shift of the page (px) from the nearest stop of list (no farther than one and a half screens) */
  const pinY = (p: number, list: number[]) => {
    let best = 0, bd = Infinity
    for (const st of list) { const d = Math.abs(p - P[st]); if (d < bd) { bd = d; best = st } }
    return clamp((p - P[best]) * H, -1.5 * H, 1.5 * H)   // without a stop at the edges of the pin: the text moves on with the page, otherwise it halts with a jerk
  }
  /** videos of an open story: those at least a third visible play, no more than MAXV at once (the most visible ones); those that have left are paused.
   *  A clip starts loading only when it has to play for the first time; stories far from the canvas let their clips go (update does it) */
  const MAXV = 4
  function videos(c: Col) {
    const list = c.el.querySelectorAll<HTMLVideoElement>('video'); if (!list.length) return
    const H = vh(), on: [number, HTMLVideoElement][] = []
    for (const v of list) {
      const r = v.getBoundingClientRect(), vis = r.height > 0 ? (Math.min(r.bottom, H) - Math.max(r.top, 0)) / r.height : 0
      if (vis > 0.33 && !PIN.shut) on.push([vis, v]); else if (!v.paused) v.pause()
      if (TOUCH && v.getAttribute('src') && (r.top > 2.5 * H || r.bottom < -1.5 * H)) drop(v)      // a phone scrolls a mosaic for a long time, and it has few players
    }
    on.sort((a, b) => b[0] - a[0])
    on.forEach(([, v], n) => {
      if (n < MAXV) run(v); else if (!v.paused) v.pause()
    })
  }
  /**
   * The header over a story. While the pair, the heading and the ruler pass under it, it is hidden; over the mosaic it is white on a dark
   * band, and under the bottom edge of the mosaic it fades and comes back black on paper. On a phone it does not turn white but leaves and returns (head.ts).
   */
  const HEAD_IN = 64      // phone: the canvas has this many px left at the bottom, the bottom edge of the mosaic is already above the header, and it returns
  const SHOW_OUT = 285    // phone: this many px after the Show its title is entirely above the header
  let prevHead = '', pg = 0
  const topEl = document.querySelector<HTMLElement>('.top')!
  function head(c: (typeof cols)[number] | null, sy: number, feed: boolean) {
    let show = 1, white = 0
    if (PHONE) {
      // the pair goes up from the first pixels; the story leaves when the canvas is almost in place; a row of pieces keeps room for the header by itself
      const r = c?.rent?.el.getBoundingClientRect()
      PIN.under = !c ? PIN.show > 3 && PIN.show < SHOW_OUT ? 2 : 0 : Math.abs(sy) < 3 || r && Math.abs(r.top) < 10 ? 0 : sy < 0 || sy > HEAD_IN ? 2 : 1
      // the start screen: the name and the portrait go up through the header, it lets them pass and returns on paper
      if (pg < 1) show = Math.max(1 - sstep(0.02, 0.09, pg), sstep(0.93, 0.99, pg))
      const key = show.toFixed(3); if (key === prevHead) return
      prevHead = key; topEl.style.setProperty('--ho', key); root.classList.toggle('nohead', show < 0.3)
      return
    }
    // a row of pieces stands under the header on paper: the header is black, it fades on the way in and out
    if (c?.rent) { const r = c.rent.el.getBoundingClientRect(); show = r.top >= 0 ? Math.max(1 - sstep(4, 44, -sy), sstep(60, 0, r.top)) : Math.max(1 - sstep(0, 60, -r.top), sstep(60, 10, r.bottom)) }
    if (c && C1 && c.grids.length) {
      const r = c.grids[0].el.getBoundingClientRect(), T = r.top, B = r.bottom
      if (T > 40) show = 1 - (feed ? sstep(60, 120, -sy) : sstep(4, 44, -sy))
      else if (B > 60) { white = 1; show = Math.min(sstep(40, -20, T), sstep(60, 150, B)) }
      else show = sstep(60, 10, B)
    }
    PIN.head = white
    const key = show.toFixed(3) + white
    if (key === prevHead) return
    prevHead = key
    topEl.style.setProperty('--ho', show.toFixed(3)); band.style.setProperty('--hb', (show * white).toFixed(3))
    root.classList.toggle('nohead', show < 0.3)
  }
  /** to a screen pixel: on retina that is half a pixel, and slow movement in a pin does not go in steps */
  const half = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio
  let prevCu = NaN, prevSd = '', capCu: HTMLElement | null = null
  const root = document.documentElement
  function update(p: number) {
    const a = at(p), c = a.j >= 0 ? byStop.get(a.j)! : null
    pg = p
    if (PHONE) PIN.pan = panAt(p, a)
    PIN.out = under(a.st) ? clamp(p - P[a.st] - serLen(a.st) / H, 0, 1) : 0; PIN.outW = CU_STOP.get(a.st) ?? -1
    let sy = 0, depth = 0
    PIN.row = ROWS.some(r => r.stop === a.st) ? clamp((p - P[a.st]) * H / HOLD_ROW, 0, 1) : 0
    PIN.xl = c && a.local >= c.D ? c.wi : -1
    // a live pin, the gaze: leaves at the first click, is farthest at GAZE_PEAK px from the stop and comes back by GAZE_END. In a close-up the tape moves, the gaze is left alone
    { const i = P[a.st + 1] !== undefined && p - P[a.st] > (P[a.st + 1] - P[a.st]) / 2 ? a.st + 1 : a.st, y = (p - P[i]) * H, x = y / GAZE_PEAK
      PIN.gaze = PHONE || i >= STOPS || CU_STOP.has(i) || d3Px(i) || Math.abs(y) > GAZE_END ? 0 : x * Math.exp((1 - x * x) / 2) * (1 - (y / GAZE_END) ** 2) }
    if (c) {
      sy = a.local < c.D ? -a.local * H : Math.max(0, 1 - (a.local - c.D)) * H
      depth = a.local < c.D ? sstep(0, 0.1, a.local) : 1 - sstep(0, 0.6, a.local - c.D)
      // a row of pieces comes in, stands for PASS screens of scrolling and leaves; other stories move with the page
      const y = c.rent ? (a.local < 1 ? 1 - a.local : Math.min(0, c.D - a.local)) : top0() - a.local
      if (!PHONE) c.el.style.transform = `translateY(${half(y * H)}px)`
      if (c.rent) c.rent.update(a.local - 1)
      // c1, the block appears: while the pair goes up, the mosaic
      // opens from the width of the pair to the screen edges and grows a little from 0.94; by 0.8 of a screen of the descent it has the full width
      if (C1) c.el.style.setProperty('--open', after(a.j) ? '1' : sstep(0, 0.9, a.local).toFixed(4))
    }
    else if (p < P[0]) sy = (P[0] - p) * H      // the start screen has not left yet: the canvas is under it, below the bottom edge
    // the pin of a large stop: the text moves with the page while the picture stands
    // the Show: the title stands at 0.17 of the screen and the pin is 300, so on the way out it moves slower than the page and reaches the top exactly at the end of the pin
    const ys = pinY(p, SHOW_STOPS); PIN.show = ys > 0 ? still(clamp(Math.floor(a.u), 0, STOPS - 1)) ? 0 : ys * Math.min(1, 0.17 * H / HOLD_BIG) : ys; {
      // a close-up: on the way out the series scrolls first for serLen pixels (the caption stands), then the caption goes up
      // the stop whose pin is on now: the last one passed, until its tape and pin are over; otherwise the next one (the way in).
      // If the nearest one were taken, on a long tape it would jump to the next
      let k = -1
      for (const st of CU_STOPS) if (P[st] <= p) k = st
      if (k < 0 || (p - P[k]) * H > serLen(k) + holdOut(k) + 0.5 * H) { const nx = CU_STOPS.find(st => P[st] > p); if (nx !== undefined) k = nx }
      const L = k < 0 ? 0 : serLen(k), y = k < 0 ? 0 : clamp((p - P[k]) * H, -1.5 * H, L + 1.5 * H)
      PIN.ser = y <= 0 || L <= 0 ? 0 : clamp(y / L, 0, 1); PIN.cu = y <= 0 ? y : after(k) ? 0 : Math.max(0, y - L)
    }
    FLIGHTS.forEach((f, i) => { PIN.fly[i] = (p - P[f.stop]) * H })
    if (PIN.cu !== prevCu) { prevCu = PIN.cu; (capCu ??= document.getElementById('cu'))?.style.setProperty('--pin', Math.round(-PIN.cu) + 'px') }
    if (c !== prevOn) {
      if (prevOn) { prevOn.el.classList.remove('on'); for (const v of prevOn.el.querySelectorAll('video')) if (!v.paused) v.pause() }
      if (c) c.el.classList.add('on')
      prevOn = c
    }
    // frames of a story load when the canvas comes near its work
    const u = a.u
    for (const o of cols) if (o.loaded && Math.abs(u - o.j) > 4) for (const v of o.el.querySelectorAll('video')) if (v.getAttribute('src')) drop(v)
    for (const o of cols) if (!o.loaded && !GATE.shut && Math.abs(u - o.j) < 2.2) {
      o.loaded = true; o.el.querySelectorAll<HTMLImageElement>('img[data-src]').forEach(i => { i.src = i.dataset.src! })
    }
    // frames appearing inside the mosaic are switched off. The block as a whole appears anyway (--open). To switch on: REVEAL = true
    if (c?.rent) c.rent.play(!PIN.shut && a.local > 0.3 && a.local < c.D + 0.9)
    else if (c) { videos(c); if (C1 && REVEAL) reveal(c); if (C1) rulerOn(c) }
    PIN.sy = sy
    PIN.away = !!c && a.local > 1 && c.D - a.local > 0.5
    if (stage) {
      // the canvas is moved to the next segment in the middle of a story, when neither of the two places can be seen behind it
      let n = 0
      for (const o of cols) {
        const y = P[o.j] + holdOut(o.j) / H
        if (p >= y + (o.D < 1 ? o.D : (1 + o.D) / 2)) n++      // a story lower than the screen: right after its end, like the shift PIN.sy
        o.at.classList.toggle('near', p > y - NEAR_ST && p < P[o.j] + o.L + 1 + NEAR_ST)
        // gone far, and the browser may have dropped the finished frames from memory: decode them again on the next approach
        const early = o.loaded && p > y - EARLY && p < P[o.j] + o.L + 1 + EARLY
        if (early && !o.early) for (const i of o.el.querySelectorAll('img')) if (i.src) i.decode().catch(() => { /* did not arrive: it will show, as before, when it does */ })
        o.early = early
      }
      stage.put(held[n], H)
    }
    head(c, sy, c !== null && after(c.j))
    const s = half(sy) + 'px'
    // variables on html recalculate the styles of the whole page: write them only when they have changed; a phone does not need the shift, the canvas moves by itself
    if (s !== prevSy && !PHONE) root.style.setProperty('--sy', s)
    prevSy = s
    const sd = depth.toFixed(3)
    if (sd !== prevSd) { prevSd = sd; root.style.setProperty('--sd', sd) }
    return a
  }

  /** points where the scroll settles (stops and ends of stories) and zones of free scrolling (the stories themselves), in page screens */
  const anchors = () => { const out: number[] = [0]; for (let k = 0; k < STOPS; k++) { out.push(P[k]); const f = flightAt(k); if (f) out.push(...flightKeys(f).map(x => P[k] + x * f.px / H)); const c = byStop.get(k); if (c) out.push(P[k] + c.L) } return out }
  const zones = (): [number, number][] => cols.map(c => [P[c.j], P[c.j] + c.L])

  /** a key takes longer to go to the Show and from it: on the way the cards turn into figures and back */
  const pace = (a: number, b: number) => SHOW_STOPS.some(k => Math.min(a, b) > P[k - 1] - 0.05 && Math.max(a, b) < P[k + 1] + 0.05) ? 1.9 : undefined
  return { layout, at, update, page, pageOfSheet, places, anchors, zones, pace, stops: () => cols.map(c => c.j) }
}
export type StoryCtl = ReturnType<typeof createStory>
