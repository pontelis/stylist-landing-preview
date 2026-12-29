// All the text of the canvas is ordinary DOM over it: the browser draws the font, the text can be selected and read by a screen reader.
// After every frame the scene passes its geometry here (View), and the captions take their places.
import { WORKS, SECTIONS } from './works'
import { T } from './i18n'
import { clamp, io, sstep, NW, STOPS, STOP_R, BD_STOP, SHOW_SECS, workOfStop, rowOf, partsOf, spreadAt } from './timeline'
import { proj, cfg, zoomed, ZOOM, TH, LEAD, RAIL, EDGE, finLink, FIN_ROW, type Metrics } from './layout'
import { createSig } from './sig'
import { createShowUI } from './show'
import { PIN } from './pin'
import { putText } from './at'
import { PHONE, LOW, vh, safe } from './view'
import type { Plane, View } from './scene'

const NS = 'http://www.w3.org/2000/svg'
const el = (id: string) => document.getElementById(id) as HTMLElement
const two = (n: number) => String(n).padStart(2, '0')
/** the section of a stop: a number in SECTIONS; the name and the end have no section */
const secOf = (stop: number) => { const wi = STOP_R[stop] - 1; return wi >= 0 && wi < NW ? WORKS[wi].s : -1 }
/** the numbers of the works of a section: “01–03” */
const range = (s: number) => {
  const all = WORKS.map(w => w.s), a = all.indexOf(s) + 1, b = all.lastIndexOf(s) + 1
  return a === b ? two(a) : two(a) + '–' + two(b)
}

export function createUI(planes: Plane[], roll: boolean) {
  const ruler = el('ruler'), lead = el('lead'), sig = createSig(roll), showUI = createShowUI(SHOW_SECS)
  // scroll stops and a tick of the ruler for each; there is a gap in the ruler between sections
  for (let i = 0; i < STOPS; i++) {
    const stop = document.createElement('div'); stop.className = 'stop'; document.body.appendChild(stop)
    const tick = document.createElement('i'); if (i > 0 && secOf(i) !== secOf(i - 1)) tick.className = 'g'
    // a hint above a tick: where a click leads (main.ts)
    const tw = workOfStop(i); tick.title = i === 0 ? T('Start') : tw >= NW ? T('All works') : `${two(tw + 1)} ${T(WORKS[tw].t)}`
    ruler.appendChild(tick)
  }
  // captions of the pieces for every work with a breakdown: the text in the DOM, the line and the dot in SVG, all follow a point on the raised layer
  const labs = WORKS.flatMap((_, wi) => (partsOf(wi)?.layers ?? []).map((l, _i, all) => {
    const box = document.createElement('div'); box.className = 'lab'
    const n = document.createElement('span'); n.className = 'b'; n.textContent = T(l.label.n)
    const by = document.createElement('span'); by.className = 'm'; putText(by, T(l.label.by))
    box.append(n, by); lead.parentNode!.insertBefore(box, lead)
    const line = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle')
    dot.setAttribute('r', '2.5'); lead.append(line, dot)
    // phone: instead of lines a piece has a dot with a number, and it is named under the photo with the same number
    const no = document.createElementNS(NS, 'text'), num = 1 + [...all].sort((p, q) => p.f - q.f || p.label.uv[1] - q.label.uv[1]).indexOf(l)      // in order from top to bottom, the first frame first
    if (PHONE) { dot.setAttribute('r', '9'); no.textContent = String(num); lead.append(no); const i = document.createElement('i'); i.textContent = String(num); box.prepend(i) }
    return { wi, l, num, box, line, dot, no, n, by, x: 0, y: 0, w1: 0, w2: 0, two: false }
  }))
  // the finale: the section titles stand above the rail of their row, each above its own works
  const fsec = SECTIONS.flatMap((name, s) => {
    if (!WORKS.some(w => w.s === s)) return []      // a section without works
    const box = document.createElement('div'); box.className = 'fsec'
    const n = document.createElement('span'); n.className = 'b'; n.textContent = T(name)
    const no = document.createElement('span'); no.className = 'm'; no.textContent = range(s)
    box.append(n, no); lead.parentNode!.insertBefore(box, lead)
    // k and e: the first and the last sheet of the section; w and wn: the width of the title with the numbers of the works and without them
    const k = WORKS.findIndex(w => w.s === s) * 2, e = WORKS.map(w => w.s).lastIndexOf(s) * 2 + 1
    return [{ box, k, e, row: FIN_ROW[k], w: 0, wn: 0, x: 0 }]
  })
  let shownStop = -1, shownSec = -1, shownFin = 1

  /** phone: everything in one column from the EDGE margin. The caption of a work is under the sheet, the section above the rail, the name on the first screen above the rail across the full width */
  function phone(m: Metrics) {
    const px = (id: string, o: Record<string, number>) => { for (const k in o) el(id).style.setProperty(k, Math.round(o[k]) + 'px') }
    el('sig').style.fontSize = '100px'
    const fs = Math.min(100, 100 * (m.W - 2 * EDGE) / sig.width())
    el('sig').style.fontSize = fs.toFixed(1) + 'px'
    // the line “Scroll” remains between the name and the rail; if the name does not fit, the rail of the first screen hangs lower
    const need = 72 + el('intro').offsetHeight + 62, sheets = Math.max(m.topPx + m.drop, need)
    m.drop = sheets - m.topPx
    px('intro', { left: EDGE, top: 72 + (sheets - need) * 0.35 })
    px('hint', { top: m.topPx + m.drop - RAIL - 30 })
    px('cap', { left: EDGE, width: m.W - 2 * EDGE, top: m.topPx + m.ph + 14 })
    px('sec', { left: EDGE, top: m.topPx - RAIL - 25 })
    const yb = zoomed(m, m.fit, 0, m.finB)[1], say = (el('outro').lastElementChild as HTMLElement).offsetHeight + 8
    el('outro').style.fontSize = finLink() + 'px'
    px('outro', { left: EDGE, top: yb + 26 + say })
    for (const o of fsec) { o.w = o.box.offsetWidth; o.wn = (o.box.firstElementChild as HTMLElement).offsetWidth }
    for (const o of labs) o.w1 = Math.ceil(o.box.getBoundingClientRect().width)
  }

  /** the window size has changed: the text blocks take their places at the pair */
  function layout(m: Metrics) {
    if (PHONE) return phone(m)
    // the signature on the first screen: its longest word has to fit between the left margin and the first strip of the rail
    const strip = m.W / 2 + cfg(m, 1.5, -m.W * LEAD, 0)[0] - m.ws * Math.cos(TH) / 2, base = Math.min(132, m.W * 0.092)
    el('sig').style.fontSize = base + 'px'
    const fs = Math.min(base, base * (strip - 84 - 44) / sig.width())
    el('sig').style.fontSize = fs.toFixed(1) + 'px'
    el('intro').style.top = Math.round(m.topPx + m.ph * 0.5 - (fs * 2 + 112) / 2) + 'px'
    // the finale: the link stands under the row of works, from its left edge, in the same size as the signature on the first screen if there is enough room under the row
    const yb = zoomed(m, m.fit, 0, m.finB)[1], say = (el('outro').lastElementChild as HTMLElement).offsetHeight + 10, [up, down] = LOW ? [6, m.H - safe() + 14] : [44, 76], room = m.H - down - yb - up - say, os = Math.min(fs, room / 2)   // say: the line “what to write about” above the link
    el('outro').style.fontSize = os.toFixed(1) + 'px'
    el('outro').style.left = Math.round((m.W - m.finW) / 2) + 'px'
    el('outro').style.top = Math.round(yb + up + say + (room - os * 2) / 2) + 'px'
    for (const o of fsec) { o.box.classList.remove('tight'); o.w = o.box.offsetWidth; o.wn = (o.box.firstElementChild as HTMLElement).offsetWidth }
    // the width of a garment label in one line and in two (the brand under the name): update decides by them how the labels fit in the margin
    for (const o of labs) { o.box.classList.remove('two'); o.w1 = o.box.offsetWidth; o.w2 = Math.max(o.n.offsetWidth, o.by.offsetWidth); o.box.classList.toggle('two', o.two) }
    const c = el('cap').style
    c.left = Math.round(m.W / 2 - m.pw - m.gap / 2) + 'px'; c.width = (2 * m.pw + m.gap) + 'px'; c.top = (m.topPx + m.ph + 18) + 'px'
    const s = el('sec').style
    s.left = c.left; s.top = (m.topPx - 18 - 26) + 'px'           // the section stands above the rail, at the left edge of the pair
    if (LOW) { s.left = Math.max(parseInt(c.left), 40 + el('brand').offsetWidth + 24) + 'px'; s.top = '16px' }      // in landscape there is room only in the line of the header
  }

  function update(v: View, settle: boolean) {
    const { m, cf, us, r, bt, bb, ex, ey, hover } = v
    showUI.update(v.sh)
    // garment labels: a line from the label in the margin to a point on the raised layer
    const show = String(sstep(0.6, 0.97, v.bdT)), mu = (x: number) => 0.5 + (x - 0.5) / (1 - ZOOM)
    lead.style.opacity = show
    const on = labs.filter(o => {
      const hit = o.wi === v.bdW
      o.box.style.opacity = hit ? show : '0'; o.line.style.display = o.dot.style.display = hit ? '' : 'none'
      return hit
    })
    if (!PHONE) for (const o of on) {
      const l = o.l, { top, bot } = cf[o.wi * 2 + l.f], sd = l.f ? 1 : -1, zt = l.lz * m.ph * bt, zb = l.lz * m.ph * bb
      const au = mu(l.label.uv[0]), av = mu(l.label.uv[1])
      const a = v.pin(o.wi, l, false) ?? proj(m, top, bot, au, av, zt, zb, ex, ey), rest = v.pin(o.wi, l, true) ?? proj(m, top, bot, au, av, zt, zb, 0, 0)     // the place of a label does not depend on the gaze
      const edge = proj(m, top, bot, l.f ? 1 : 0, av, 0, 0, 0, 0)[0]
      // a label stands in the margin 8.5% of the window width away from the sheet; in a narrow window it moves closer to the sheet so as not to go beyond the edge of the screen,
      // and if it still does not fit, the brand goes to the second line
      const x0 = edge + sd * m.W * 0.085, fit = (w: number) => sd < 0 ? Math.max(x0, 30 + w) : Math.min(x0, m.W - 30 - w)
      let x = fit(o.w1)
      o.two = sd * (x - edge) < 28
      if (o.two) x = fit(o.w2)
      o.box.classList.toggle('two', o.two); o.box.style.textAlign = sd < 0 ? 'right' : 'left'
      o.x = Math.round(x) + 0.5; o.y = rest[1]
      o.dot.setAttribute('cx', a[0].toFixed(1)); o.dot.setAttribute('cy', a[1].toFixed(1))
      o.line.setAttribute('x2', a[0].toFixed(1)); o.line.setAttribute('y2', a[1].toFixed(1))
    }
    // labels of one side must not run into each other: from top to bottom at least 9 px stay between neighbours
    if (!PHONE) for (const f of [0, 1]) {
      let prev = -1e9
      for (const o of on.filter(o => o.l.f === f).sort((p, q) => p.y - q.y)) {
        const sd = f ? 1 : -1, h = o.two ? 40 : 20, ly = Math.round(Math.max(o.y, prev + 9 + h / 2)) + 0.5
        prev = ly + h / 2
        o.box.style.left = (o.x + sd * 10) + 'px'; o.box.style.top = ly + 'px'
        o.box.style.transform = sd < 0 ? 'translate(-100%,-50%)' : 'translate(0,-50%)'
        o.line.setAttribute('x1', String(o.x)); o.line.setAttribute('y1', String(ly))
      }
    }
    // the name, the caption of a work, the end
    const stop = clamp(Math.round(us), 0, STOPS - 1), wi = STOP_R[stop] - 1
    el('intro').style.opacity = String(1 - (PHONE ? sstep(0.04, 0.34, r) : sstep(0.05, 0.55, r))); el('intro').style.transform = PHONE ? `translateY(${-r * 90}px)` : `translateX(${-r * 260}px)`
    el('brand').style.opacity = String(sstep(0.4, 0.8, r) * (LOW ? 1 - sstep(NW + 0.3, NW + 0.6, r) : 1))      // in landscape the section title takes its place in the finale
    sig.live(r < 0.3 && PIN.sy < vh() * 0.5)      // under the start screen the words stand still
    el('outro').style.opacity = String(sstep(NW + 0.5, NW + 0.95, r)); el('outro').style.pointerEvents = r > NW + 0.8 ? 'auto' : 'none'
    // until the finale opens, the link and “Back to start” are invisible: Tab skips them
    const finOn = r > NW + 0.8 ? 0 : -1
    if (finOn !== shownFin) { shownFin = finOn; (el('outro').firstElementChild!.firstElementChild as HTMLElement).tabIndex = finOn; (el('up') as HTMLButtonElement).tabIndex = finOn; el('made').tabIndex = finOn }
    // the section: stays in place inside a section, on the border of sections it fades and lights up with the new title
    const s0 = Math.floor(clamp(us, 0, STOPS - 1)), s1 = Math.min(STOPS - 1, s0 + 1), sec = secOf(stop)
    el('sec').style.opacity = sec < 0 ? '0' : secOf(s0) === secOf(s1) ? '1' : String(io(Math.abs(1 - 2 * (us - s0))))
    if (sec >= 0 && sec !== shownSec) { shownSec = sec; el('sn').textContent = T(SECTIONS[sec]); el('sr').textContent = range(sec) }
    sig.head(sec, settle)
    el('hint').style.opacity = String(PHONE ? 1 - sstep(0, 0.25, r) : 1 - sstep(NW + 0.4, NW + 0.8, r))
    if (PHONE) ruler.style.opacity = String(sstep(0.4, 0.9, r) * (1 - Number(show)) * (1 - sstep(NW + 0.3, NW + 0.7, r)) * (1 - (v.sh?.t ?? 0)) * (1 - sstep(4, 60, Math.abs(PIN.sy))))      // on the first screen there would be photos under it, and when the canvas moves up or down, the caption of the work
    // the finale: the sections stand above the row, and at the bottom left the way back to the start appears instead of “Scroll”
    const fo = String(sstep(NW + 0.6, NW + 0.95, r)), half = m.ws * Math.cos(TH) / 2 * v.z
    for (const o of fsec) { o.x = Math.round(cf[o.k].x0 - half); o.box.style.opacity = fo }
    // a title with the numbers of the works may be wider than its section: then the numbers hide in all sections.
    // Neighbours are sections of one row: every row of the finale has its own rail and its own line of titles
    const tight = fsec.some((o, i) => i + 1 < fsec.length && fsec[i + 1].row === o.row && o.x + o.w + 14 > fsec[i + 1].x)
    // If it is tight even without numbers, a title shifts to the right while it stays above its own sheets, otherwise it goes one line up.
    // right: where the last title ends in the line of the row and in the line above it
    let right = [-1e9, -1e9]
    if (PHONE) {
      // every section has a line above its first row; in a shared row small sections stand each above its own sheets,
      // and if the last one lacks room at the right edge, its neighbours step back to the left
      const own = (o: typeof fsec[number]) => fsec.filter(q => q.row === o.row).length < 2
      let end = 0, row = -1
      for (const o of fsec) { o.x = own(o) ? EDGE : o.row === row ? Math.max(o.x, end) : o.x; row = o.row; end = o.x + o.wn + 10 }
      row = -1
      for (const o of [...fsec].reverse()) {
        o.x = Math.min(o.x, (o.row === row ? end : m.W - 8) - o.wn); row = o.row; end = o.x - 8
        o.box.classList.toggle('tight', !own(o)); o.box.style.left = o.x + 'px'
        o.box.style.top = Math.round(zoomed(m, v.z, 0, m.topPx - RAIL + cf[o.k].dy)[1] - 17) + 'px'
      }
      // the link stands under the last row and rises with it while the rows shrink: otherwise it would move over the photos
      const low = zoomed(m, v.z, 0, m.topPx + m.ph + cf[cf.length - 1].dy)[1] - zoomed(m, m.fit, 0, m.finB)[1]
      el('outro').style.transform = low > 0.5 ? `translateY(${low.toFixed(1)}px)` : ''
    } else fsec.forEach((o, i) => {
      o.box.classList.toggle('tight', tight)
      if (!i || fsec[i - 1].row !== o.row) right = [-1e9, -1e9]
      const w = tight ? o.wn : o.w, wide = cf[o.e].x0 + half - o.x, need = right[0] + 14 - o.x
      const line = need > wide * 0.7 ? 1 : 0, x = Math.max(o.x, right[line] + 14)
      right[line] = x + w
      o.box.style.left = x + 'px'
      o.box.style.top = Math.round(zoomed(m, v.z, 0, m.topPx - RAIL + cf[o.k].dy)[1] - 26 - line * 18) + 'px'
    })
    el('up').style.opacity = PHONE ? String(sstep(NW + 0.9, NW + 1, r)) : fo; el('up').style.pointerEvents = r > NW + 0.8 ? 'auto' : 'none'
    el('made').style.opacity = el('up').style.opacity; el('made').style.pointerEvents = el('up').style.pointerEvents      // the credit of the studio comes together with “Back to start”
    const near = 1 - Math.min(1, Math.abs(us - stop) * 2.6)
    el('cap').style.opacity = wi >= 0 && wi < NW && !(rowOf(wi) && !PHONE) && !spreadAt(stop) ? String(io(near) * (PHONE ? sstep(0.8, 1, r) : 1)) : '0'      // a row of works (ROWS) and the spreads (SPREADS) have their own captions, on the photo; phone: the first work is still rising from the first screen, its caption waits for it
    if (stop !== shownStop) {
      shownStop = stop
      if (wi >= 0 && wi < NW) {
        const d = T(BD_STOP.has(stop) ? WORKS[wi].bd!.note : WORKS[wi].d)
        putText(el('ct'), T(WORKS[wi].t)); putText(el('cd'), PHONE ? d.replaceAll(' · ', '\u00a0· ') : d)      // phone: the caption takes two lines, the dot between its parts does not begin a line
        el('cn').textContent = two(wi + 1); el('cm').textContent = '/ ' + two(NW)
      }
      Array.from(ruler.children).forEach((e, i) => e.classList.toggle('on', i === stop))
    }
    if (PHONE) {
      // the dot with a number follows the garment; the lines stand under the caption of the work. The pieces of the frame that is in the middle now are visible
      let y = 0, x = 0, side = -1
      for (const o of on.sort((p, q) => p.num - q.num)) {
        const l = o.l, { top, bot } = cf[o.wi * 2 + l.f], see = l.f ? sstep(0.2, 0.45, PIN.pan) : 1 - sstep(-0.45, -0.2, PIN.pan)
        const a = v.pin(o.wi, l, false) ?? proj(m, top, bot, mu(l.label.uv[0]), mu(l.label.uv[1]), l.lz * m.ph * bt, l.lz * m.ph * bb, ex, ey)
        for (const [e, x, t] of [[o.dot, 'cx', 'cy'], [o.no, 'x', 'y']] as const) { e.setAttribute(x, a[0].toFixed(1)); e.setAttribute(t, a[1].toFixed(1)); e.style.opacity = String(see) }
        o.line.style.display = 'none'; o.box.style.opacity = String(see * Number(show))
        // the lines run on while they fit in width; every frame has its own, so they start from the same place
        if (l.f !== side) { side = l.f; x = EDGE; y = el('cap').offsetTop + el('cap').offsetHeight + 12 }
        if (x > EDGE && x + o.w1 > m.W - EDGE) { x = EDGE; y += 24 }
        o.box.style.left = x + 'px'; o.box.style.top = y + 'px'; x += o.w1 + 18
      }
      for (const o of labs) if (!on.includes(o)) o.no.style.opacity = '0'
    }
    // the title of the work at the strip under the pointer
    const tip = el('tip')
    if (hover >= 0) {
      const w = planes[hover].wi, left = hover < 2 * r - 1.5, end = v.fin > 0.5
      el('tn').textContent = two(w + 1); el('tt').textContent = T(WORKS[w].t)
      // to the left of the pair the title is pressed to the right edge of the strip, to the right to the left one: this way it does not run into the caption of the pair.
      // In the finale it stands under its own work, from its left edge
      const tx = cf[hover].sx + (left ? 1 : -1) * Math.max(30, cf[hover].hw - 4), edge = m.pw + m.gap / 2 + 14      // and no closer than 14 px to the caption of the open pair
      tip.style.left = Math.round(end ? cf[w * 2].sx - cf[w * 2].hw : wi < 0 ? tx : left ? Math.min(tx, m.W / 2 - edge) : Math.max(tx, m.W / 2 + edge)) + 'px'; tip.style.transform = left && !end ? 'translateX(-100%)' : ''
      tip.style.top = Math.round(zoomed(m, v.z, 0, m.topPx + m.ph + cf[hover].dy)[1] + 18) + 'px'; tip.style.opacity = '1'
    } else tip.style.opacity = '0'
  }

  return { layout, update, sig: sig.set }
}
