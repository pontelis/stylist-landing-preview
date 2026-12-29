// The screen: a phone or a large one, a finger or a pointer, and the height everything is counted from.
// The canvas measures the scroll and the layout in screens. On a large screen a screen is simply innerHeight, as before.
// On a phone the browser hides and shows its bars right during the scroll, and innerHeight changes with it:
// the page would jump under the finger. So there the height is constant (100lvh, the screen without the bars), and everything important
// is laid out in the part that is visible with the bars too (100svh, this is safe()).

const query = new URLSearchParams(location.search)
/** the page is scrolled with a finger: there is no pointer and no hover */
export const TOUCH = query.has('touch') || matchMedia('(hover: none) and (pointer: coarse)').matches
/** a vertical screen: its own layout (the class phone is set by a script in the head of Canvas.astro before the first paint) */
export const PHONE = document.documentElement.classList.contains('phone')
/** the same condition as in Canvas.astro (an upright tablet with the bars of the browser is almost square, so for a finger “taller than wide” is enough):
 *  the phone was turned, and the view has changed (main.ts opens the page anew at the same work) */
export const portrait = () => matchMedia('(max-aspect-ratio: 4/5), (orientation: portrait) and (hover: none) and (pointer: coarse)').matches

let big = 0, small = 0, wide = 0, last = 0, seen = 0, tall = 0, units = ''
/** the measures 100lvh and 100svh. They are always on the page: they show that the browser has corrected these units (watchScreen) */
const marks = TOUCH ? ['100lvh', '100svh'].map(h => { const e = document.createElement('div'); e.style.cssText = `position:absolute;top:0;left:0;width:0;height:${h};visibility:hidden;pointer-events:none`; document.documentElement.append(e); return e }) : []
/** how much the visible part of an iPhone grows when Safari hides its bar (the ordinary view, iOS 26 and 27) */
const PANEL = 40
/**
 * measure the screen anew; true if the size really is different and it is not just the bar of the browser that has hidden.
 * The units are trusted until innerHeight disproves them. A link opened from another app is shown by Safari before it decides where its bars are:
 * lvh and svh are then both equal to the whole screen of the phone (874 instead of 754 and 714), and everything tied to the bottom goes under the bar.
 * Less than svh is never visible, so such an innerHeight means that the units lie, and from then on the screen is measured by it
 */
export function measureScreen(): boolean {
  if (!TOUCH) return true
  const now = last = innerHeight, [l, s] = marks.map(e => e.offsetHeight || now), key = `${l}/${s}/${innerWidth}`
  if (key !== units) { units = key; seen = tall = 0 }
  if (now < s - 4 && (visualViewport?.scale ?? 1) < 1.01) { seen = Math.min(seen || now, now); tall = Math.max(tall, now) }      // the page was zoomed with fingers: innerHeight is not about the bars then
  const b = Number(query.get('vh')) || (seen && PHONE && l - s < 4 ? Math.max(seen + PANEL, tall) : l)      // ?vh=754: the screen without the bars is taller than what is visible now
  const v = Math.min(b, seen || s) - (Number(query.get('bars')) || 0)                                       // ?bars=40: as if the bars of the browser took 40 px
  const same = b === big && v === small && wide === innerWidth
  big = b; small = v; wide = innerWidth
  document.documentElement.style.setProperty('--vh', big + 'px'); document.documentElement.style.setProperty('--safe', small + 'px')
  return !same
}
/** the browser corrects the sizes silently too, without a resize event: f is called when it is time to measure the screen (the height is new and no longer changes) */
export function watchScreen(f: () => void) {
  if (!TOUCH) return
  const o = new ResizeObserver(f); marks.forEach(e => o.observe(e))
  let before = last
  setInterval(() => { const now = innerHeight; if (now !== last && now === before) f(); before = now }, 300)
}
/** the height of the screen, px: in all calculations instead of innerHeight */
export const vh = () => big || innerHeight
/** the height that is always visible, even with the bars of the browser */
export const safe = () => small || innerHeight
measureScreen()
/** a phone in landscape: the view is as on a large screen, but only the frames and the caption fit in height, the ruler and the hints hide (the class low) */
export const LOW = TOUCH && !PHONE && safe() < 500

/** a phone, upright or in landscape (not a tablet): a small screen, little memory */
export const POCKET = PHONE ? innerWidth < 600 : LOW

/** a note for the lifetime of the tab; the storage may be closed by the settings of the browser, then there are simply no notes */
export const note = (k: string, v?: string | null) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v) } catch { /* closed */ } return null }
/** last time the page closed right on the screen without saying goodbye: the note about an open page was left behind */
export const DIED = TOUCH && !query.has('qa') && note('canvas-open') === '1'
/**
 * The light view: photos are smaller, fewer of them are in memory, the edges of the sheets are not smoothed. It turns on by itself when the phone has run out of memory.
 * Then the system closes either the graphics context of the page (main.ts opens it anew) or the whole page (the browser itself opens it anew, this is DIED).
 * The view stays like this until the tab is closed. ?lite turns it on by hand
 */
export const LITE = DIED || TOUCH && (query.has('lite') || !query.has('qa') && note('canvas-lite') === '1')
if (TOUCH && !query.has('qa')) {
  if (DIED) note('canvas-lite', '1')
  let left = false
  const open = () => note('canvas-open', left || document.hidden ? null : '1')
  open(); document.addEventListener('visibilitychange', open)
  addEventListener('pagehide', () => { left = true; open() }); addEventListener('pageshow', () => { left = false; open() })
}
/** how many canvas pixels there are per page pixel. We do not take more than two: it cannot be seen on the canvas, and it takes twice as much memory */
export const dots = () => Math.min(devicePixelRatio || 1, LITE ? 1.5 : 2)

const asleep = new Set<HTMLVideoElement>()
/** start a video. In power saving an iPhone does not let a page start a video by itself: such a video stands as a still and wakes up from a touch */
export function playVideo(v: HTMLVideoElement) {
  if (!asleep.has(v)) v.play().catch((e: Error) => { if (TOUCH && e.name === 'NotAllowedError') asleep.add(v) })
}
if (TOUCH) addEventListener('touchend', () => { const all = [...asleep]; asleep.clear(); all.forEach(playVideo) }, { passive: true })

/** let a video go: a phone has few players per page (an iPhone about sixteen), and every loaded one holds memory */
export const unload = (v: HTMLVideoElement) => { asleep.delete(v); v.pause(); v.removeAttribute('src'); v.load() }
