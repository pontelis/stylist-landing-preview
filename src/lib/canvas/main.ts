// Starting the canvas: connects the scroll and the pointer with the scene, and the scene with the captions.
import { createScene, type Input } from './scene'
import { createUI } from './ui'
import { createToc } from './toc'
import { createCloseUp } from './closeup'
import { createLarge } from './xl'
import { STOP_R, BD_STOPS, CU_STOPS, XL_STOP, FLIGHTS, stopOfWork, workOfStop, rowOf } from './timeline'
import { WORKS } from './works'
import { LANG, LANGS } from './i18n'
import { url, textOf, workAt } from './addr'
import { createD3 } from './d3'
import { createSpreads } from './piece'
import { PIN } from './pin'
import { nickLinks } from './at'
import { PHONE, TOUCH, LOW, LITE, DIED, vh, portrait, measureScreen, watchScreen, note } from './view'
import { createGovernor, LEVELS } from './quality'
import { createSmooth, type Smooth } from './scroll'
import { createStory } from './story'
import { createHead } from './head'
import { createStart, TIME } from './start'
import { retryImages } from './load'
import { createFieldUI, type FieldMode } from './field'

/** phone: farther than this many screens a sideways finger does not drag the canvas but cuts to the place */
const FAR_P = 1.7
/** this many first sheets of the rail are visible on the first screen: the start screen holds the page until their photos have arrived */
const FIRST = PHONE ? 3 : 11
/** at what share of the start screen the entrance of the first screen begins */
const ENTER_AT = 0.35
/** at what share of it the rail comes in from the right: earlier its place is still covered and nobody would see it. On a phone the rail hangs lower, under the name */
const RAIL_AT = PHONE ? 0.72 : 0.5

export function runCanvas() {
  const query = new URLSearchParams(location.search), qa = query.has('qa')
  retryImages()
  const cv = document.getElementById('c') as HTMLCanvasElement, root = document.documentElement
  /** there is no scene, or it is gone: show the works as a plain page (#plain, it is already in the HTML), the canvas is no longer drawn */
  let dead = false
  // smooth scrolling (scroll.ts) exists only live; in the check mode (?qa) the scroll is set by hand
  let sm: Smooth | null = null
  const plain = () => {
    dead = true; sm?.stop()
    // nothing of the canvas stays: neither a header hidden under a story or turned white over a photo, nor an open field
    for (const c of Array.from(root.classList)) if (!['phone', 'touch', 'low'].includes(c)) root.classList.remove(c)
    root.style.removeProperty('--cuh'); document.body.classList.add('nogl')
  }
  if (TOUCH) root.classList.add('touch')
  if (LOW) root.classList.add('low')
  // on a phone the gates and the circle of light land on the first frame of their work, so its frames swap places: only one sheet is ever open
  if (PHONE) for (const f of FLIGHTS) if (f.kind !== 'street' && f.kind !== 'looks') WORKS[f.work].im.reverse()
  // native snap is switched off before the stops appear: otherwise the browser sticks to the first of them and skips the start screen
  root.style.scrollSnapType = 'none'
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene = (() => {
    try { return createScene(cv, { preserve: qa, calm, all: qa, first: FIRST, slow: Number(query.get('slow')) || 0 }) }   // ?slow=800: every file travels 0.8 s longer, as on a slow network
    catch (e) { if (!cv.getContext('webgl2')?.isContextLost()) console.error(e); return null }      // the graphics card rejected a shader: take the same way as without WebGL
  })()
  if (!scene) {
    // the graphics card failed from the very first moment: a phone tries once more with the light version
    if (TOUCH && !qa && !LITE) { note('canvas-lite', '1'); if (note('canvas-lite')) { location.reload(); return } }
    plain(); return
  }
  const ui = createUI(scene.planes, !qa && !calm), cu = createCloseUp((stop, px) => { if (sm) sm.toPage(story.page(stop) + px / vh()) })
  // stories under the works: they insert spacers after the stops (ui.ts) and convert the page scroll to u
  const story = createStory(), head = PHONE ? createHead() : null
  // the start screen (start.ts). Its assembly is seen by those who opened the site from the top; a link to a work and a reload in the middle of the page skip it
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined, PLACE = 'canvas-page', STOP = 'canvas-stop'
  const again = (DIED || !!nav && nav.type !== 'navigate') && Number(note(PLACE)) > ENTER_AT
  const skip = qa || again || workAt(location) >= 0 || scrollY > vh() * ENTER_AT
  const start = createStart({ calm, skip, ready: () => scene.ready(FIRST) })
  // captions of the large works (xl.ts)
  const xl = createLarge()
  // the 3D stops, the flights (d3.ts)
  const d3 = createD3({ calm, all: qa })
  // “Piece and look”, spreads of the home videos (piece.ts)
  const spreads = createSpreads({ all: qa })
  const input: Input = { u: 0, mx: -1e4, my: -1e4, inside: false, eyeLock: null }
  let hover = -1, last = 0, cy = -1e4
  /** the place of the page in screens in the last frame */
  let page = 0
  /** the next frame is drawn at rest at once: the rail goes to its place without a spring, the sheets do not bend */
  let snapNext = false
  const place = (stop: number) => {
    start.release()
    if (sm) sm.to(stop, true); else scrollTo({ top: story.page(stop) * vh(), behavior: 'auto' })
    snapNext = true
  }
  // A far jump (more than CUT stops) is a cut, as in films: the canvas fades to paper, goes to its place and appears.
  // If the rail travelled through dozens of works, the sheets would bend and fly past, and a person would lose track of where they are
  const CUT = 3
  let cutting = 0
  const go = (stop: number, instant = false) => {
    const here = input.u
    if (instant) return place(stop)
    if (Math.abs(stop - here) > CUT && !calm) {
      clearTimeout(cutting); root.classList.add('cut')
      cutting = window.setTimeout(() => { place(stop); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('cut'))) }, 260)
      return
    }
    if (sm) sm.to(stop)
    else scrollTo({ top: story.page(stop) * vh(), behavior: calm ? 'auto' : 'smooth' })
  }
  // a choice in the index: the page goes to the stop of the work at once (the index covers it while fading), the address gets the work number
  // The address (addr.ts): seven works have their own, the others a number at the end; the tab title and the links to other languages change with it, they lead to the same work.
  // Safari throws an error if the address changes too often (a hundred times in half a minute): it will catch up at the next work, and the page must not freeze
  const langs = document.querySelectorAll<HTMLAnchorElement>('.lang a')
  const address = (wi: number) => {
    const to = new URL(url(LANG, wi), location.href); to.search = location.search
    if (to.href !== location.href) try { history.replaceState(null, '', to) } catch { return }
    document.title = textOf(wi).title[LANG]
    langs.forEach((a, i) => { a.href = url(LANGS[i % LANGS.length], wi) })
  }
  // The field of frames (field.ts). fld on html: the field is open, the page does not scroll; fldv: the field is visible, the canvas captions are off
  const field = scene.field, veil = document.getElementById('veil') as HTMLCanvasElement
  /** a snapshot of the canvas on top of itself that dissolves at once: this way the field leaves a place where a close-up or the Show covers the rail without a break */
  const dissolve = () => {
    veil.width = cv.width; veil.height = cv.height; veil.getContext('2d')!.drawImage(cv, 0, 0)
    veil.style.translate = root.classList.contains('fldv') ? '' : `0 ${PIN.sy}px`
    veil.getAnimations().forEach(a => a.cancel()); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: qa ? 0 : 420, easing: 'ease' })
  }
  let last3: ReturnType<typeof d3.update> = null
  // Only one of them is open, the field or the index: each one closes the other when it opens. The field under the index flies back to the rail in an ordinary flight
  const ask = (to: FieldMode, now = calm) => {
    if (to === field.mode()) return
    const open = to !== 'rail'
    if (open) toc.set(false)
    // at rest the canvas is not redrawn, and a snapshot of it would come out black: this frame is always drawn
    if (open && !field.on() && scene.covered()) { input.full = true; frame(0, false); dissolve() }
    fieldUI.mode(to, now)
    root.classList.toggle('fld', open)
    field.set(to, Math.max(0, workOfStop(Math.round(input.u))))
    if (open) root.classList.add('fldv')
    if (now) field.finish()
  }
  const pick = (wi: number) => {
    root.classList.remove('fld')      // first the page scrolls again, then it goes to the work
    address(wi); place(stopOfWork(wi))
    if (field.on()) ask('rail')
  }
  const fieldUI = createFieldUI(field, { ask, pick, busy: () => dead || toc.isOpen() })
  // a work was chosen while the sheets under the index are still flying: they land at once
  const toc = createToc(wi => { if (field.on()) { field.finish(); root.classList.remove('fldv') } pick(wi) }, () => ask('rail'))

  let drawn = false, turn = 0, turning = false
  /** “Index” covers the page, and the frame under it has already passed (tick) */
  let under = false
  { const b = document.getElementById('pbtn')!; for (const e of ['pointerenter', 'pointerdown', 'focus']) b.addEventListener(e, () => scene.wish(), { once: true }) }
  // a new size clears the canvas; live, the next frame redraws it at once, but in the check mode there are no frames, so we draw it ourselves
  const relayout = () => { ui.layout(scene.resize()); story.layout(); start.layout(); if (qa && drawn) frame(0.016, true) }
  /** a place on the page that survives a different screen size: the stop and the share of the way to the next one */
  const spot = (p: number) => { let k = -1; while (k < STOP_R.length - 1 && story.page(k + 1) <= p) k++; const a = story.page(k); return [k, (p - a) / (story.page(k + 1) - a)] }
  const resize = () => {
    if (dead) return
    // the screen measure may already be new here (on a large screen it is innerHeight), so the place is taken from the last frame
    const p = TOUCH ? scrollY / vh() : page
    // phone: the browser hid or showed its bar, the page does not change because of that
    if (!measureScreen() && drawn) return
    // The phone was turned: the view has another layout, the page opens again at the same work. Until then it freezes (turning, tick),
    // otherwise the old scroll in the new size would have time to show another work and write it into the address
    clearTimeout(turn); turning = portrait() !== PHONE; root.classList.toggle('cut', turning)
    if (turning) { turn = window.setTimeout(() => location.reload(), 300); return }
    const [k, t] = spot(p)
    relayout()
    // the window was resized or the zoom changed, or on a phone the screen turned out different on the go (view.ts): the page has another length, but the person stays where they were
    if (sm && p > 0) { const a = story.page(k); page = a + (story.page(k + 1) - a) * t; sm.stay(page); snapNext = true }
  }
  const frame = (dt: number, settle: boolean) => {
    // the canvas cannot be seen: a flight covers it, or on a computer a story does. On a phone the browser scrolls by itself and may show the canvas before the script wakes up, so there it stays ready
    input.hidden = (d3.full(input.u) || spreads.full(input.u) || !PHONE && PIN.away || under) && !field.on()
    const v = scene.frame(input, dt, settle); drawn = true
    if (v.box) fieldUI.update(v.box, v.m.H)
    // the sheets are back on the rail: the captions return; if something else is over the rail (the Show), it appears
    if (v.landed) { if (scene.covered()) dissolve(); root.classList.remove('fldv') }
    if (!v.box) { const c = spreads.update(v); last3 = d3.update(v, dt, settle, input.full) ?? c }      // under the field the 3D stop stands still
    ui.update(v, settle); cu.update(v, last3); xl.update(v); nickLinks(); hover = v.hover; cv.style.cursor = hover >= 0 || scene.videoAt() >= 0 || field.hover() >= 0 ? 'pointer' : ''
    return v
  }
  addEventListener('resize', resize)
  if (!qa) watchScreen(resize)
  // A phone may take the graphics card away from the page, a computer loses it after sleep or a driver update, and the canvas would stay empty. Then the page
  // opens again at the same place: the same version if it happened in the background (the page learns about the loss when it comes back), and on a phone the light one (LITE) if it happened right on the screen: that means memory ran out.
  // It does not open again a second time in a row: the graphics card does not hold, and the person sees an honest message
  if (!qa) {
    let shown = -Infinity
    const returned = () => { if (!document.hidden) shown = performance.now() }
    const reopen = () => {
      if (document.hidden) return
      const now = String(Date.now()); note('canvas-lost', now)
      if (note('canvas-lost') === now) location.reload(); else plain()      // the note cannot be left: the page would keep reopening in a circle
    }
    document.addEventListener('visibilitychange', returned)
    cv.addEventListener('webglcontextlost', () => {
      if (Date.now() - Number(note('canvas-lost')) < 20000) { plain(); return }
      if (TOUCH && !document.hidden && performance.now() - shown > 3000) note('canvas-lite', '1')
      document.addEventListener('visibilitychange', reopen); reopen()
    })
  }
  addEventListener('pointermove', e => { if (TOUCH && !field.on()) return; input.mx = e.clientX; input.my = cy = e.clientY; input.inside = !toc.isOpen() })
  document.documentElement.addEventListener('pointerleave', () => { input.inside = false })
  /** a touch: the scene learns what is under the finger in the same frame, then there is no pointer again */
  const tap = (e: MouseEvent) => {
    input.mx = e.clientX; cy = e.clientY; input.my = cy - (field.on() ? 0 : Math.max(0, PIN.sy)); input.inside = true
    frame(0, false); input.inside = false
    if (field.on()) { if (field.hover() >= 0) pick(field.hover()); return }
    const vw = scene.videoAt()
    if (hover >= 0 && PHONE && input.u < STOP_R.length - 1.5) toSheet(hover)
    else if (hover >= 0) go(stopOfWork(scene.planes[hover].wi))
    else if (vw >= 0) scene.toggleVideo(vw)
  }
  /** phone: the peeking sheet goes to the middle */
  const toSheet = (k: number) => { const p = story.pageOfSheet(k); if (sm) glide(p); else scrollTo({ top: p * vh() }) }
  /** go to a place on the page: a near one by scrolling, through a story or the gates by a cut */
  const glide = (p: number) => {
    if (Math.abs(p - scrollY / vh()) <= FAR_P && !calm) return sm!.toPage(p, 0.55)
    clearTimeout(cutting); root.classList.add('cut')
    cutting = window.setTimeout(() => { sm!.drag(p); snapNext = true; requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('cut'))) }, 220)
  }
  // A sideways finger drives the rail: while it is on the screen, the canvas follows it to the neighbouring frame; released after a third of the way, it goes all the way.
  // The page simply scrolls, so sideways and down are one and the same path. The browser itself scrolls up and down (touch-action in canvas-phone.css)
  if (PHONE && !qa) {
    let x0 = 0, y0 = 0, t0 = 0, p0 = 0, b: number[] = [], side = false, id: number | null = null
    /** the neighbouring place in direction d (forward 1, back −1); the one we already stand at does not count */
    const near = (d: number) => (d > 0 ? b.find(p => p > p0 + 0.12) : [...b].reverse().find(p => p < p0 - 0.12)) ?? p0
    addEventListener('touchstart', e => {
      const t = e.touches[0]; id = null; side = false
      if (dead || e.touches.length > 1 || start.held() || toc.isOpen() || field.on() || (t.target as HTMLElement).closest?.('button,a:not(.at)')) return
      id = t.identifier; x0 = t.clientX; y0 = t.clientY; t0 = performance.now(); p0 = scrollY / vh()
    }, { passive: true })
    addEventListener('touchmove', e => {
      const t = Array.from(e.touches).find(t => t.identifier === id); if (!t) return
      const dx = t.clientX - x0, dy = t.clientY - y0
      if (!side) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { id = null; return }
        if (Math.abs(dx) < 10 || Math.abs(dx) < 1.4 * Math.abs(dy)) return
        side = true; x0 = t.clientX; b = story.places()
      }
      const d = t.clientX - x0, to = near(d < 0 ? 1 : -1), k = Math.min(1, Math.abs(d) / (innerWidth * 0.8))
      if (Math.abs(to - p0) <= FAR_P) sm!.drag(p0 + (to - p0) * k)
    }, { passive: true })
    const end = (e: TouchEvent) => {
      const t = Array.from(e.changedTouches).find(t => t.identifier === id); if (!t || !side) return
      const d = t.clientX - x0, fast = Math.abs(d) / Math.max(1, performance.now() - t0) > 0.35, to = Math.abs(d) > innerWidth * 0.3 || fast && Math.abs(d) > 24 ? near(d < 0 ? 1 : -1) : p0
      id = null; setTimeout(() => glide(to))      // after touchend: otherwise Lenis would take it for an ordinary scroll and stop the glide
    }
    addEventListener('touchend', end, { passive: true })
    // the phone itself took the finger away (the back gesture from the edge, the notification shade): the canvas returns to where it stood
    addEventListener('touchcancel', () => { if (side && id !== null) glide(p0); id = null; side = false }, { passive: true })
  }
  // the field on a phone: the finger slides over the frames and sees their titles, a short tap opens a work (it is an ordinary click)
  if (TOUCH) addEventListener('pointerup', () => { input.inside = false })
  // a click on a strip goes to its work; a click on the video of an open pair pauses it and starts it again
  cv.addEventListener('click', e => {
    if (TOUCH) return tap(e)
    if (field.on()) { if (field.hover() >= 0) pick(field.hover()) }
    else if (hover >= 0) go(stopOfWork(scene.planes[hover].wi))
    else { const vw = scene.videoAt(); if (vw >= 0) scene.toggleVideo(vw) }
  })
  document.getElementById('up')!.addEventListener('click', () => { address(-1); go(-1) })
  // the ruler at the bottom: every tick is a stop, a click goes to it
  document.getElementById('ruler')!.addEventListener('click', e => {
    const t = e.target as HTMLElement, i = Array.prototype.indexOf.call(t.parentElement?.children ?? [], t)
    if (t.tagName === 'I' && i >= 0) go(i)
  })
  resize(); void document.fonts?.ready.then(relayout)   // the close-up caption is measured in story.layout, the font changes its height

  // ?stat: canvasStat() in the console tells how many textures are in memory now
  if (query.has('stat')) (window as unknown as { canvasStat: typeof scene.stat }).canvasStat = scene.stat
  if (!qa) {
    // quality: ?q=0.5 sets it by hand; otherwise the governor watches the frame time itself.
    // For the first three seconds it is silent: the entrance and the loading are there, frames are uneven for reasons other than the graphics card
    const fixed = Math.min(1, Math.max(0, Number(query.get('q')) || 0)), gov = createGovernor()
    const quality = (v: number) => { scene.quality(v); d3.quality(v) }
    if (fixed) quality(Math.max(0.25, fixed))
    sm = createSmooth({ blocked: () => start.held() || toc.isOpen() || field.mode() !== 'rail', map: story })
    // a link with a name (/work-01/) or a number of a work (#13), for example from the index in a new tab: the page opens right at this work
    // The browser restores the scroll after loading by itself, so with a number in the address that is switched off, and we go there once more on load
    const fromHash = () => {
      const w = workAt(location); if (w < 0 || dead) return false
      place(stopOfWork(w)); return true
    }
    if (fromHash()) {
      history.scrollRestoration = 'manual'
      if (document.readyState !== 'complete') addEventListener('load', fromHash, { once: true })
    } else if (TOUCH && again) {
      // phone: the page was reloaded or the screen turned where there is no work number (the name, the end). The page of the other view has another length, so we go not to a pixel but to a stop
      const back = () => place(Number(note(STOP)) || 0)
      history.scrollRestoration = 'manual'; back()
      if (document.readyState !== 'complete') addEventListener('load', back, { once: true })
    }
    addEventListener('hashchange', fromHash)
    let t0 = 0, hashStop = -1, noted = -1, entered = false, nth = 0
    /** how many frames in a row the canvas has been redrawn */
    let solid = 0
    addEventListener('pagehide', () => { try { sessionStorage.setItem(PLACE, page.toFixed(3)); sessionStorage.setItem(STOP, String(Math.round(input.u))) } catch { /* storage is closed: the assembly will simply play once more */ } })
    const tick = (now: number) => {
      if (dead) return
      requestAnimationFrame(tick)      // first of all: an error in one frame must not stop the page
      if (turning) return
      const raw = (now - last) / 1000 || 0.016, dt = Math.min(0.05, raw); last = now
      if (!t0 || start.busy()) t0 = now
      // The index covers the whole page: the clips under it stand still, the canvas is not drawn, and only every eighth frame is computed so that the files keep coming
      const list = toc.covers() && !field.on() && !start.busy()
      PIN.shut = list || field.on() && field.mode() !== 'rail' && field.still()
      if (list && under && ++nth % 8) return
      under = list
      // frame time counts only when the canvas is drawn frame after frame: at rest there are almost no frames, and the graphics card would seem faster than it is
      const lv = fixed || now - t0 < 3000 || solid < 3 ? -1 : gov.tick(raw)
      input.full = raw > 0.25 || !fixed && gov.eager()      // after a pause (the tab was in the background) the picture on the canvas may be lost: draw at once
      if (lv >= 0) quality(LEVELS[lv])
      if (start.held() && scrollY) scrollTo(0, 0)      // the Tab key or the browser itself can move even a held page
      page = sm!.tick(now); input.u = story.update(page).u
      start.update(page, dt)
      // the first screen has shown from under the start screen: the caption rises, and when the place of the rail is visible too, the rail comes in from the right. Back at the very start, the rail leaves and will come in again
      if (!entered && page >= ENTER_AT) { entered = true; root.classList.add('in') }
      if (page >= RAIL_AT) scene.go(input.u); else if (page < 0.02 && !field.on()) scene.park()
      root.classList.toggle('start-top', page < ENTER_AT)
      input.my = cy - (field.on() ? 0 : Math.max(0, PIN.sy))
      // while the canvas is entirely below the bottom edge, every eighth frame is enough: it only takes in loaded photos
      // under a story a phone also draws the canvas rarely: the graphics card is needed for the story clips
      const idle = page <= 0.001 || PHONE && PIN.away
      if (!idle || under || field.on() || snapNext || ++nth % 8 === 0) { solid = frame(dt, snapNext).fresh || d3.fresh() ? solid + 1 : 0; snapNext = false } else solid = 0
      head?.update(page * vh())
      // the canvas has stopped at a work: its number goes to the address, so that a link or a reload brings you back to it
      const st = Math.round(input.u)
      // a phone can close the page by itself, without a goodbye (pagehide): the place is saved along the way
      if (TOUCH && st !== noted) { noted = st; note(PLACE, page.toFixed(3)); note(STOP, String(st)) }
      if (Math.abs(input.u - st) < 0.02 && st !== hashStop) {
        hashStop = st
        const w = workOfStop(st), row = rowOf(w), was = workAt(location)
        if (!row || was < row.from || was >= row.from + row.n) address(w < WORKS.length ? w : -1)      // in a row of works the address of the one opened by a link stays
      }
    }
    // the page does not wait for files: the first frame is drawn at once, the sheets hang as paper, photos appear as they load.
    // The wait class is removed from html; the entrance of the text and the strips (in) begins when the page is scrolled to the first screen (tick)
    root.classList.remove('wait')
    requestAnimationFrame(tick)
    return
  }

  // The check mode (?qa): exact frames without requestAnimationFrame, to look at the page in a hidden tab.
  // u is the scroll in screens: 0 the name, then the stops in order (stops), bdStops are the stops of look breakdowns (bdStop is the first of them).
  root.style.scrollSnapType = 'none'
  root.classList.remove('wait'); root.classList.add('qa', 'in')
  interface FrameQA { u?: number; mx?: number; my?: number; ex?: number; ey?: number }
  interface SimQA { from?: number; to?: number; n?: number; ramp?: number }
  const api = {
    ready: scene.loaded, stops: STOP_R, bdStop: BD_STOPS[0], bdStops: BD_STOPS, cuStops: CU_STOPS, xlStops: [...XL_STOP], flights: FLIGHTS, d3, spreads,
    /** a frame at rest; ex, ey is the gaze from -1 to 1 (without them the gaze comes from the pointer mx, my) */
    frame(o: FrameQA = {}) {
      root.classList.remove('start-qa', 'start-top', 'paged'); input.u = o.u ?? 0
      if (o.mx != null) { input.mx = o.mx; input.my = o.my ?? vh() / 2; input.inside = true } else input.inside = false
      input.eyeLock = o.ex != null ? [o.ex, o.ey ?? 0] : null
      const v = frame(0.016, true)
      return { W: v.m.W, H: v.m.H, u: input.u, hover: v.hover, bd: +v.bdT.toFixed(3), cu: +v.cuT.toFixed(3), err: scene.error() }
    },
    /** n frames of live motion from `from` to `to`: shows how the bottoms of sheets and layers lag */
    sim(o: SimQA = {}) {
      const from = o.from ?? 0, to = o.to ?? 1, n = o.n ?? 30
      input.inside = false; input.eyeLock = null; input.u = from; frame(0.016, true)
      let lag = 0, us = from
      for (let i = 0; i < n; i++) { input.u = from + (to - from) * Math.min(1, (i + 1) / (o.ramp ?? n)); us = frame(0.016, false).us; lag = Math.max(lag, scene.lag()) }
      return { us: +us.toFixed(3), lag: +lag.toFixed(3), bd: scene.bd().map(x => +x.toFixed(3)), err: scene.error() }
    },
    /** both loops of video work wi are set to second t; after that frame() shows this frame */
    video: (wi: number, t: number) => scene.seek(wi, t),
    /** put pose k on the sheets of work wi (works with more in works.ts) and show its stop */
    pose(wi: number, k: number) { scene.pose(wi, k); return api.frame({ u: stopOfWork(wi) }) },
    /** which pose is on the sheets of work wi now and how far it has appeared: [[pose, 0..1], [pose, 0..1]] */
    poses: (wi: number) => scene.planes.filter(pl => pl.wi === wi).map(pl => [pl.pose, +pl.show.toFixed(2)]),
    /** open or close the index */
    index: (on: boolean) => toc.set(on),
    /** the field: go to state to; after t seconds (without t already at rest). mx, my is the pointer */
    field(to: FieldMode, t?: number, mx?: number, my?: number) {
      ask(to, calm || t == null); input.inside = mx != null; if (mx != null) { input.mx = mx; input.my = my! }
      if (t == null) { field.finish(); frame(0, true); frame(0, true) } else for (let i = 0; i < Math.round(t * 60); i++) frame(1 / 60, false)
      return { mode: field.mode(), on: field.on(), hover: field.hover(), err: scene.error() }
    },
    /** the field: choose a work as by a click; t seconds of the flight back */
    pick(wi: number, t: number) { input.u = stopOfWork(wi); pick(wi); for (let i = 0; i < Math.round(t * 60); i++) frame(1 / 60, false); return { on: field.on(), u: input.u, err: scene.error() } },
    /** n live frames of 1/60 s in a row, without a reset to rest: u, mx, my at the end of the path, its start is the previous call. This shows how the hangers part and sway */
    play(o: FrameQA & { n?: number } = {}) {
      const n = o.n ?? 1, u0 = input.u, x0 = input.mx, y0 = input.my, was = input.inside
      input.eyeLock = null; input.inside = o.mx != null
      for (let i = 1; i <= n; i++) {
        const t = i / n; input.u = u0 + ((o.u ?? u0) - u0) * t
        if (o.mx != null) { input.mx = was ? x0 + (o.mx - x0) * t : o.mx; input.my = was ? y0 + ((o.my ?? vh() / 2) - y0) * t : o.my ?? vh() / 2 }
        frame(1 / 60, false)
      }
      return { u: input.u, hover, err: scene.error() }
    },
    /** the entrance: play it again and stop at second t */
    enter(t = 0) {
      scene.park(); input.u = 0; input.inside = false; input.eyeLock = null; frame(1 / 60, false); scene.go(0)
      for (let i = 0; i <= Math.round(t * 60); i++) frame(1 / 60, false)
      return { t, lag: +scene.lag().toFixed(3), err: scene.error() }
    },
    /** frame quality: a share of the full resolution; returns the canvas size in pixels */
    quality(v: number) { scene.quality(v); frame(0.016, true); return [cv.width, cv.height] },
    /** the quality governor on given frame times in ms: at which frame which step was switched on */
    govern(ms: number[]) {
      const g = createGovernor(), out: number[][] = []
      ms.forEach((t, i) => { const lv = g.tick(t / 1000); if (lv >= 0) out.push([i, LEVELS[lv]]) })
      return out
    },
    /** the story under a work: p is the page scroll in screens; a frame at rest, returns u, the stop of the story and the shift */
    page(p: number) { const a = story.update(p); const r = api.frame({ u: a.u }); if (PHONE) { root.classList.add('paged'); scrollTo(0, p * vh()); head!.update(p * vh()) } start.update(p, 0); root.classList.toggle('start-qa', p < 1); root.classList.toggle('start-top', p < ENTER_AT); return { ...r, p, j: a.j, local: +a.local.toFixed(3), sy: PIN.sy + 'px' } },
    /** the start screen at second t of the assembly (at 0 the scatter lies still, startTime is the schedule); pour is a second while the beads are pouring; mx, my the pointer */
    async start(t: number, pour?: number, mx?: number, my?: number) { api.page(0); return start.fix(t, pour, mx, my, mx == null ? 0 : 1) },
    startTime: TIME,
    /** the stops that have a story under them, and where on the page each stop begins */
    storyStops: story.stops(), pageOf: (stop: number) => story.page(stop), anchors: () => story.anchors(), zones: () => story.zones(),
    /** set the word of the signature on the first screen: the number of the word in SIGN */
    sig: (i: number) => ui.sig(i),
  }
  ;(window as unknown as { canvasQA: typeof api }).canvasQA = api
  void scene.loaded.then(() => api.frame({ u: 0 }))
}
