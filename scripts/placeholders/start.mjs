// The start screen (public/canvas/start): a mannequin in a cape of beads, the beads themselves and their maps. src/lib/canvas/start.ts reads the formats.
import { channel, figure, flat, grey, join, paints, raster, rnd, svg } from './draw.mjs'

/** the cape frame, the clip frame and where the cape begins in it: the same numbers as in start.ts */
const FW = 496, FH = 660, VW = 720, VH = 640, X0 = 112
const TONE = 150, body = { cx: FW / 2, y0: 14, H: 1150, pose: [0, 0], wear: ['cape'], base: 646 / 1150 }
const CAPE = (w, h) => svg(w, h, `<rect width="${w}" height="${h}"/><g transform="scale(${w / FW})">${figure(body, p => p === 'cape' ? '#fff' : null)}</g>`)

/** beads of the cape: rows along the threads from top to bottom, x, y and radius in pixels of the cape frame */
async function beads() {
  const m = await channel(CAPE(FW, FH), FW, FH), r = rnd('beads'), out = [], step = 11.4
  for (let row = 0; ; row++) {
    const y = 166 + row * step * 0.88; if (y > FH - 3) break
    for (let i = -30; i <= 30; i++) {
      // the threads spread towards the bottom and sag a little towards the edges
      const u = (i + (row % 2) / 2) * step, x = FW / 2 + u, yy = y + (u / 120) ** 2 * 3, a = Math.round(x), b = Math.round(Math.min(yy, FH - 1))
      if (a < 5 || a > FW - 6 || b < 0 || !m[b * FW + a]) continue
      out.push({ x: x + (r() - 0.5) * 1.6, y: yy + (r() - 0.5) * 1.6, r: 4.5 + r() * 1.3, col: 208 + r() * 34 })
    }
  }
  return out
}
const shine = `<radialGradient id="pearl" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".75" stop-color="#3a342c" stop-opacity=".12"/><stop offset="1" stop-color="#3a342c" stop-opacity=".55"/></radialGradient>`
const drawn = list => list.map(b => `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r.toFixed(1)}" fill="${grey(b.col)}"/><circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r.toFixed(1)}" fill="url(#pearl)"/>`).join('')
/** the portrait in the cape frame; s sways the top, how: colour, alpha or one (the cape without the mannequin) */
function she(list, s = 0, how = 'colour') {
  const p = paints(TONE), k = 0.02 * s, cape = grey(168)
  if (how === 'alpha') return figure({ ...body, s }, () => '#fff')
  const under = figure({ ...body, s }, n => n === 'cape' ? cape : how === 'one' ? null : p.paint(n))
  return `${under}<g transform="matrix(1,0,${(-k).toFixed(5)},1,${(k * (FH)).toFixed(3)},0)">${drawn(list)}</g>`
}
const defs = paints(TONE).defs + shine

/** 32 bytes per bead: position, radius and arrival order; two points of the thread; place in the scatter and pearl number; depth and random numbers */
function pack(list) {
  const n = list.length, r = rnd('scatter'), q8 = v => Math.round(Math.max(0, Math.min(1, v)) * 65535), out = []
  // the scatter: circles on a hexagonal grid, a 1.78×1.05 rectangle, so almost no empty paper is left
  const d = Math.sqrt(1.78 * 1.05 / n / 0.866), cells = []
  for (let j = -2; j * d * 0.866 < 1.1; j++) for (let i = -2; i * d < 1.85; i++) cells.push([(i + (j % 2) / 2) * d - 0.89, j * d * 0.866 - 0.525])
  const field = cells.map(([x, y]) => [x + (r() - 0.5) * d * 0.22, y + (r() - 0.5) * d * 0.22]).sort((a, b) => Math.max(Math.abs(a[0]) / 0.89, Math.abs(a[1]) / 0.525) - Math.max(Math.abs(b[0]) / 0.89, Math.abs(b[1]) / 0.525)).slice(0, n)
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [field[i], field[j]] = [field[j], field[i]] }
  list.forEach((b, i) => {
    const x = b.x / FW, y = b.y / FH, [fx, fy] = field[i], fall = 0.05 + r() * 0.05
    out.push({ q: b.q, v: [...[x, y, b.r / FW, b.q, x, y, x + (x - 0.5) * 0.12, y + fall].map(v => (v + 0.5) / 2), fx / 2 + 0.5, fy / 2 + 0.5, d * (0.46 + r() * 0.13) * 10, (Math.floor(r() * 24) + 0.5) / 32, Math.min(1, Math.hypot(fx - x, fy - y) * 0.42), r(), r(), 0].map(q8) })
  })
  // the last to arrive come first in the list: they lie lower and are drawn earlier
  return Buffer.from(new Uint16Array(out.sort((a, b) => b.q - a.q).flatMap(o => o.v)).buffer)
}
/** R where the cape is, G when a bead arrived at this place, B the order in which the portrait then appears (farther from the cape is later) */
async function map(list, w, h) {
  const cape = await channel(CAPE(w, h), w, h), near = Buffer.alloc(w * h), k = w / FW, cell = 16, grid = new Map()
  for (const b of list) { const key = `${Math.floor(b.x / cell)},${Math.floor(b.y / cell)}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(b) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x / k, Y = y / k, a = Math.floor(X / cell), c = Math.floor(Y / cell); let best = 1e9, q = Math.max(0.02, Math.min(1, (Y - 150) / 510))
    if (cape[y * w + x]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get(`${a + i},${c + j}`) ?? []) { const d = (b.x - X) ** 2 + (b.y - Y) ** 2; if (d < best) { best = d; q = b.q } }
    near[y * w + x] = Math.round(q * 255)
  }
  const far = Buffer.alloc(w * h)
  // the way from the cape: two passes over the neighbours
  const D = new Float32Array(w * h).map((_, i) => cape[i] > 127 ? 0 : 1e6)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) D[i] = Math.min(D[i], D[i - 1] + 1); if (y) { D[i] = Math.min(D[i], D[i - w] + 1); if (x) D[i] = Math.min(D[i], D[i - w - 1] + 1.414); if (x < w - 1) D[i] = Math.min(D[i], D[i - w + 1] + 1.414) } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) D[i] = Math.min(D[i], D[i + 1] + 1); if (y < h - 1) { D[i] = Math.min(D[i], D[i + w] + 1); if (x < w - 1) D[i] = Math.min(D[i], D[i + w + 1] + 1.414); if (x) D[i] = Math.min(D[i], D[i + w - 1] + 1.414) } }
  for (let i = 0; i < w * h; i++) far[i] = Math.round(Math.min(1, D[i] / (0.42 * h)) * 255)
  return join([cape, near, far], w, h)
}
/** 24 pearls, 8 by 3, radius .47 of a cell */
function pearls(w, h) {
  const r = rnd('pearls'), c = w / 8, out = [`<rect width="${w}" height="${h}" fill="${grey(214)}"/>`]
  for (let i = 0; i < 24; i++) { const x = (i % 8 + 0.5) * c, y = (Math.floor(i / 8) + 0.5) * c; out.push(`<circle cx="${x}" cy="${y}" r="${c * 0.485}" fill="${grey(196 + r() * 48)}"/><circle cx="${x}" cy="${y}" r="${c * 0.485}" fill="url(#pearl)"/><ellipse cx="${x - c * 0.14}" cy="${y - c * 0.18}" rx="${c * 0.07}" ry="${c * 0.05}" fill="#fff" opacity=".8"/>`) }
  return svg(w, h, out.join(''), shine)
}

/** everything for the start screen: a file, or a clip frame by number */
export async function createShe() {
  const list = await beads(), r = rnd('order')
  const top = Math.min(...list.map(b => b.y)), low = Math.max(...list.map(b => b.y))
  for (const b of list) b.q = Math.max(0.015, Math.min(1, (b.y - top) / (low - top) * 0.9 + r() * 0.1))
  return {
    count: list.length, bin: () => pack(list), map: (w, h) => map(list, w, h), pearls: (w, h) => raster(pearls(w, h)),
    cape: (w, h) => raster(svg(w, h, `<rect width="${w}" height="${h}" fill="${grey(168)}"/><g transform="scale(${w / FW})">${she(list, 0, 'one')}</g>`, defs)),
    still: (w, h) => raster(svg(w, h, `<g transform="scale(${w / FW})">${she(list)}</g>`, defs)).ensureAlpha(),
    /** the clip: colour on top, transparency below */
    frame: s => svg(VW, VH * 2, `<rect width="${VW}" height="${VH}" fill="${grey(150)}"/><rect y="${VH}" width="${VW}" height="${VH}" fill="${flat(8)}"/><svg width="${VW}" height="${VH}"><g transform="translate(${X0},0)">${she(list, s)}</g></svg><svg y="${VH}" width="${VW}" height="${VH}"><g transform="translate(${X0},0)">${she(list, s, 'alpha')}</g></svg>`, defs),
  }
}
