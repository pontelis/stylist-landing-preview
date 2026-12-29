// Smooth scrolling of the canvas on Lenis (lenis.darkroom.engineering) and our own settling at the stops.
// Lenis takes over the wheel and the trackpad and moves not the page but a target (targetScroll);
// the real scroll (animatedScroll) catches up with the target every frame: pos += (target - pos) * 0.1.
// But the canvas is drawn not from it but from one common spring (SPRING, follow below): its value goes both to WebGL and to the DOM.
// Lenis does not start its own requestAnimationFrame (autoRaf: false): the canvas frame in main.ts calls its step,
// so the scroll and WebGL move in one and the same frame.
//
// The settling is our own (switched off, SETTLE), by three rules:
// 1. While a person scrolls, the canvas moves freely, like an ordinary page. Nothing is blocked.
// 2. When the input is quiet (IDLE ms), the canvas drives up to a stop. A wheel click (a short gesture) goes to the next
//    stop in the direction of the gesture; clicks made on the way add up. A trackpad (a long gesture) goes to the nearest stop
//    corrected for the direction: to move to the next work you have to scroll at least a third of the screen.
// 3. Any new input breaks the drive and goes on from where the canvas is now.
// Arrows, PageUp/Down, Space, Home, End move by exactly one stop.
// A story under a work (story.ts) is a zone of free scrolling: there is no settling inside it, and a gesture runs into its edge
// (the end of the story going down, the stop of the work going up) and only a new gesture gets past it. So one swing cannot skip a story.
// The coordinates here are the page scroll in screens; story.ts gives the stops and the ends of stories on it (anchors, zones, page).
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { TOUCH, vh } from './view'

/** share of the way to the target per frame at 60 Hz: less means more viscous. Lenis has 0.1 by default */
const LERP = 0.1
/**
 * One spring for the whole page, stiffness in rad/s.
 * If the DOM (mosaics, tapes, the canvas shift) followed Lenis directly and the rail and the curtain had one more spring,
 * they would drift apart on a fast swing. More means tighter, less means more viscous
 */
const SPRING = 16
/** the page jumped without the wheel (a scrollbar, the browser restoring the place after loading) farther than this many screens: go there at once, without flying past the works */
const LEAP = 1.5
/** after how many ms of silence the settling begins */
const IDLE = 120
/** a gesture of this many events or fewer counts as a click of a mouse wheel, a longer one is a trackpad */
const CLICKS = 3
/** trackpad: the share of the screen after which the settling goes to the next work and not back */
const PASS = 0.3
/** settling: seconds to start plus seconds per screen of the way, no longer than MAX */
const T0 = 0.45, T1 = 0.35, MAX = 0.9
/** settling speeds up and brakes smoothly (a sine), without a jerk at the start */
const EASE = (t: number) => (1 - Math.cos(Math.PI * t)) / 2

export interface Smooth {
  /** a frame step, now is the time from requestAnimationFrame in ms; returns the page scroll in screens (story.ts converts it to u) */
  tick(now: number): number
  /** go to a stop; instant puts the page there at once, without the way */
  to(stop: number, instant?: boolean): void
  /** go to place p of the page (in screens) by ordinary settling: this is how a click on a series frame in a close-up (closeup.ts) leads to it */
  toPage(p: number, dur?: number): void
  /** a finger drives the canvas sideways: the page goes to place p at once */
  drag(p: number): void
  /** the screen changed its size: the page has been measured again, go to place p at once, without the spring */
  stay(p: number): void
  /** the canvas is gone (main.ts, plain): the wheel and the keys belong to the browser again */
  stop(): void
}

/** the map of the page from story.ts */
export interface PageMap {
  /** where on the page a stop is, in screens */
  page(stop: number): number
  /** settling points in order: stops and ends of stories */
  anchors(): number[]
  /** stories: [start, end] of free scrolling */
  zones(): [number, number][]
  /** how many seconds a key takes from place a to place b if there has to be time to see the way */
  pace(a: number, b: number): number | undefined
}

/**
 * Continuous scrolling: the canvas moves exactly as far
 * as the person has scrolled and stays where they let go. No settling at stops, no hard edge at the end of a story,
 * no large step for a mouse. Keys, the ruler, the index and “Back to start” still go exactly to a stop.
 * false brings back the settling and the edges described above.
 */
const CONTINUOUS = true
/** settling at a stop once the input is quiet (the rules above). Any movement of the wheel or the trackpad breaks it */
const SETTLE = false
const WALLS = !CONTINUOUS
/** the step of a key inside a story, in screens */
const KEY_STEP = 0.8
/** inside a story a click of a mouse wheel moves by this many screens: at 100 pixels a click a story of three screens would take two dozen clicks */
const CLICK_STEP = 0.5
/** a margin at the edges of a zone: closer to the edge counts as standing at the edge */
const EPS = 0.02

export function createSmooth(o: { blocked: () => boolean; map: PageMap }): Smooth {
  document.documentElement.style.scrollSnapType = 'none'   // the native snap of the browser would argue with Lenis
  const lenis = new Lenis({
    autoRaf: false,
    lerp: LERP,
    smoothKeyboard: false,                // we drive the keys ourselves, one stop at a time
    virtualScroll: () => !o.blocked(),    // the index is open: the wheel scrolls its list as usual
  })
  const here = () => lenis.targetScroll / vh()
  const A = () => o.map.anchors()
  /** the story that contains t (edges included), or null */
  const zoneAt = (t: number, lo = true, hi = false) => o.map.zones().find(([a, b]) => (lo ? t >= a - EPS : t > a + EPS) && (hi ? t <= b + EPS : t < b - EPS)) ?? null
  const inside = (t: number) => zoneAt(t, false, false)
  const next = (t: number, d: number) => { const a = A(); return d > 0 ? (a.find(x => x > t + EPS) ?? a[a.length - 1]) : ([...a].reverse().find(x => x < t - EPS) ?? 0) }

  /** where (in page screens) the settling is going now; null if standing or scrolling by hand */
  let aim: number | null = null
  /** the common spring: place of the page (screens), velocity and time of the previous frame; NaN before the first frame */
  let sp = NaN, sv = 0, tp = 0
  /** A step of a critically damped spring by the exact formula: the movement is the same at 60 and 120 Hz and does not blow up on a long frame.
   *  While a person scrolls, it pulls straight to the Lenis target; settling (keys, the ruler) is driven by Lenis itself and the spring follows it */
  const follow = (now: number) => {
    // a finger drives the page itself and the browser has already smoothed it: any spring here only lags behind the finger
    if (TOUCH) return Math.max(0, scrollY) / vh()
    const dt = Math.min(0.1, Math.max(0, (now - tp) / 1000)); tp = now
    const to = (aim !== null ? lenis.animatedScroll : lenis.targetScroll) / vh()
    if (Number.isNaN(sp) || (aim === null && lenis.isScrolling !== 'smooth' && Math.abs(to - sp) > LEAP)) { sp = to; sv = 0; return sp }
    const x = sp - to, k = sv + SPRING * x, e = Math.exp(-SPRING * dt)
    sp = to + (x + k * dt) * e; sv = (sv - SPRING * k * dt) * e
    if (Math.abs(to - sp) < 1e-5 && Math.abs(sv) < 1e-4) { sp = to; sv = 0 }
    return sp
  }
  /** the current gesture: time of the last event, how many events, direction, where the settling was going when the gesture began, the edge it runs into */
  let lastIn = 0, n = 0, dir = 0, aimAtStart: number | null = null, wall: number | null = null, t0 = 0

  const settle = (stop: number, dur?: number) => {
    const a = A(); stop = Math.max(0, Math.min(a[a.length - 1], stop))
    const d = dur ?? Math.min(MAX, T0 + T1 * Math.abs(stop - lenis.animatedScroll / vh()))
    aim = stop
    lenis.scrollTo(stop * vh(), {
      duration: d, easing: EASE, force: true,
      onComplete: () => { if (aim === stop) aim = null },
    })
  }

  lenis.on('virtual-scroll', ({ deltaY, event }: { deltaY: number; event: Event }) => {
    if (o.blocked() || (event as WheelEvent).ctrlKey || !deltaY || event.type !== 'wheel') return
    const d = Math.sign(deltaY)
    if (!n || d !== dir) {
      // a new gesture has begun (or the direction has changed). If it began in a story or at its edge, it will run into the edge of the story
      n = 0; dir = d; aimAtStart = aim; t0 = aim ?? here()
      const t = aim ?? here(), z = d > 0 ? zoneAt(t, true, false) : zoneAt(t, false, true)
      wall = z ? (d > 0 ? z[1] : z[0]) : null
    }
    n++; lastIn = performance.now(); aim = null
    if (WALLS && wall !== null && (here() + deltaY / vh() - wall) * d > 0) {
      // the edge: the target goes to the edge of the story, and Lenis skips its own step
      if (Math.abs(here() - wall) > 0.001) lenis.scrollTo(wall * vh(), { programmatic: false, lerp: LERP })
      ;(event as Event & { lenisStopPropagation?: boolean }).lenisStopPropagation = true
      if (event.cancelable) event.preventDefault()
    }
  })

  // a finger touched the page: settling no longer drives it
  if (TOUCH) addEventListener('touchmove', () => { aim = null }, { passive: true })

  const onKey = (e: KeyboardEvent) => {
    if (o.blocked() || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target as HTMLElement
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
    if (e.key === ' ' && t?.closest?.('button')) return      // Space on a button presses the button
    const from = aim ?? here()
    let to: number | null = null
    const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)
    const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)
    // in a story a key scrolls by KEY_STEP of the screen but not beyond its edge; outside a story by exactly one stop
    if (down) { const z = zoneAt(from, true, false); to = z ? Math.min(z[1], from + KEY_STEP) : next(from, 1) }
    else if (up) { const z = zoneAt(from, false, true); to = z ? Math.max(z[0], from - KEY_STEP) : next(from, -1) }
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') { const a = A(); to = a[a.length - 1] }
    if (to === null) return
    e.preventDefault(); n = 0; settle(to, o.map.pace(from, to))
  }
  addEventListener('keydown', onKey)

  return {
    tick(now) {
      // the input is quiet: decide where to drive up
      if (!SETTLE) n = 0
      else if (n && performance.now() - lastIn > IDLE) {
        const t = here()
        // there is no settling inside a story: it reads like an ordinary page. Only mouse clicks step further, CLICK_STEP of the screen per click
        const z = inside(t), z0 = zoneAt(t0, true, true)
        // the gesture came into the story from outside (from the previous work, or from below, from the next one): stop at its edge and not in the middle
        if (z && z0?.[0] !== z[0]) settle(dir > 0 ? z[0] : z[1])
        else if (z && n <= CLICKS) { const step = t0 + dir * CLICK_STEP * n; settle(Math.max(z[0], Math.min(z[1], dir > 0 ? Math.max(t, step) : Math.min(t, step)))) }   // a large click (a mouse with a big step) does not pull back
        else if (!z || aimAtStart !== null && !inside(aimAtStart)) {
          let stop: number
          if (n <= CLICKS) {
            // a wheel click: the next point in the direction of the gesture; if the settling was already going there, one more
            stop = next(t0, dir)   // from the place where the gesture began: even a large click goes to exactly one point
            if (aimAtStart !== null && Math.sign(aimAtStart - t) === dir) stop = next(aimAtStart, dir)
            // a click down from a stop enters the story and does not jump over it
            const z = zoneAt(t, true, false)
            if (dir > 0 && z && stop > z[1] - EPS && aimAtStart === null) stop = t
          } else {
            // trackpad: the nearest point shifted in the direction of the gesture; the share of the screen is counted inside the segment between points
            const a = A(), lo = [...a].reverse().find(x => x <= t + 1e-6) ?? 0, hi = a.find(x => x > t + 1e-6) ?? lo
            const f = hi > lo ? (t - lo) / (hi - lo) : 0
            stop = f + dir * (0.5 - PASS) >= 0.5 ? hi : lo
          }
          if (Math.abs(stop - lenis.animatedScroll / vh()) > 0.002 && !inside(stop)) settle(stop)
        }
        n = 0; aimAtStart = null; wall = null
      }
      lenis.raf(now)
      return follow(now)
    },
    to(stop, instant = false) {
      n = 0; const p = o.map.page(stop)
      if (instant) { aim = null; lenis.scrollTo(p * vh(), { immediate: true, force: true }); sp = NaN; sv = 0 }
      else settle(p, 1.2)
    },
    toPage(p, dur) { n = 0; settle(p, dur) },
    drag(p) { n = 0; aim = null; lenis.scrollTo(p * vh(), { immediate: true, force: true }) },
    stay(p) { lenis.resize(); this.drag(p); sp = NaN; sv = 0 },
    stop() { removeEventListener('keydown', onKey); lenis.destroy() },
  }
}
