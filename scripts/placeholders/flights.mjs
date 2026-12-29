// Pictures for the four flights (public/canvas/3d): background and figure apart, signs, facades, the edge map of the garment.
import { readFileSync } from 'node:fs'
import { channel, figure, grey, join, paints, photo, place, raster, subject, svg } from './draw.mjs'
import { KNOT, LONG, LOOKS, SKIRT, sceneOf, spot } from './scenes.mjs'

const png = s => raster(s).ensureAlpha()
/** the figure of frame id without the background; box is a piece of the frame in pixels */
const cutout = (id, W, H, [x, y, w, h] = [0, 0, W, H]) => { const c = sceneOf('img', id), p = paints(c.v, c.own); return png(svg(W, H, subject(c, W, H, p.paint), p.defs)).extract({ left: x, top: y, width: w, height: h }) }

function signs(w, h) {
  const code = readFileSync(new URL('../../src/lib/canvas/street.ts', import.meta.url), 'utf8'), out = []
  for (const [, name, nums] of code.matchAll(/^ {2}(s\d\d): \[([^\]]+)\]/gm)) {
    const [x, y, a, b, , , form, r, g, l] = nums.split(',').map(Number), X = x * w, Y = y * h, A = a * w, B = b * h
    // the colour of the box is its average light, a little closer to grey
    const m = (r + g + l) / 3, col = [r, g, l].map(v => Math.round(255 * Math.min(1, v * 0.7 + m * 0.3 + 0.06) ** 0.6)), ink = m > 0.4 ? 'rgba(24,22,24,.82)' : 'rgba(255,250,240,.9)'
    out.push(form === 1 ? `<ellipse cx="${X + A / 2}" cy="${Y + B / 2}" rx="${A / 2 - 2}" ry="${B / 2 - 2}" fill="rgb(${col})"/>` : `<rect x="${X + 1}" y="${Y + 1}" width="${A - 2}" height="${B - 2}" rx="8" fill="rgb(${col})"/><rect x="${X + 9}" y="${Y + 9}" width="${A - 18}" height="${B - 18}" rx="4" fill="none" stroke="${ink}" stroke-width="3" opacity=".5"/>`)
    // bars instead of lettering
    const n = Math.max(1, Math.round(B / A * 2.2)), q = B * 0.72 / n
    for (let i = 0; i < n; i++) { const k = form === 1 ? 0.42 : 0.4 + ((i * 37 + name.charCodeAt(2) * 11) % 5) * 0.06; out.push(`<rect x="${X + A * (0.5 - k / 2)}" y="${Y + B * 0.14 + q * i + q * 0.2}" width="${A * k}" height="${q * 0.55}" rx="4" fill="${ink}"/>`) }
  }
  return svg(w, h, out.join(''))
}
/** a facade with a shop window: the window is at U .375–1, V .115–.82 (the glass in the street shader reflects the signs exactly there) */
function glass(w, h) {
  const out = [`<rect width="${w}" height="${h}" fill="rgb(30,30,34)"/>`]
  for (let y = 0; y < 24; y++) for (let x = 0; x < 4; x++) out.push(`<rect x="${(x - (y % 2) / 2) * w * 0.12}" y="${y * h / 24}" width="${w * 0.116}" height="${h / 24 - 3}" fill="rgb(${44 + (x * 5 + y * 3) % 9},${44 + (x * 5 + y * 3) % 9},${48 + (x * 5 + y * 3) % 9})"/>`)
  out.push(`<rect x="${0.36 * w}" y="${0.1 * h}" width="${0.64 * w}" height="${0.74 * h}" fill="rgb(20,20,23)"/><rect x="${0.375 * w}" y="${0.115 * h}" width="${0.625 * w}" height="${0.705 * h}" fill="rgb(12,13,16)"/><rect y="${0.9 * h}" width="${w}" height="${0.1 * h}" fill="rgb(58,54,52)"/>`)
  return svg(w, h, out.join(''))
}
/** a shop: light from inside, an awning, a door */
function shop(w, h) {
  const out = [`<rect width="${w}" height="${h}" fill="rgb(38,32,28)"/><rect width="${w}" height="${h * 0.3}" fill="rgb(60,42,30)"/>`]
  for (let i = 0; i < 6; i++) out.push(`<circle cx="${w * (0.1 + i * 0.16)}" cy="${h * 0.05}" r="${w * 0.022}" fill="rgb(255,226,170)"/>`)
  for (let i = 0; i < 4; i++) out.push(`<rect x="${w * (0.05 + i * 0.24)}" y="${h * 0.1}" width="${w * 0.19}" height="${h * 0.16}" fill="rgb(${150 - i * 14},${96 - i * 8},${52 - i * 4})"/>`)
  out.push(`<rect y="${h * 0.33}" width="${w}" height="${h * 0.13}" fill="rgb(120,116,110)"/><rect x="${w * 0.08}" y="${h * 0.36}" width="${w * 0.5}" height="${h * 0.07}" fill="rgb(226,220,206)"/><path d="M0,${h * 0.48} H${w} L${w * 0.96},${h * 0.56} H${w * 0.04}Z" fill="rgb(84,78,72)"/>`)
  out.push(`<rect x="${w * 0.06}" y="${h * 0.6}" width="${w * 0.42}" height="${h * 0.32}" fill="rgb(196,150,92)"/><rect x="${w * 0.56}" y="${h * 0.6}" width="${w * 0.34}" height="${h * 0.38}" fill="rgb(88,66,46)"/><rect x="${w * 0.6}" y="${h * 0.63}" width="${w * 0.26}" height="${h * 0.2}" fill="rgb(150,112,70)"/>`)
  return svg(w, h, out.join(''))
}
/** The edge map: five 176×200 tiles, each holds the distance to the edge of the skirt, v² · 1.04 − .04 in skirt lengths. A tile is 660×760 points, the knot is at 330,230, the length is 560 */
async function edge(w, h) {
  const n = LOOKS.length, tw = w / n, out = Buffer.alloc(w * h), GW = 660, GH = 760, H = 560 / LONG
  for (let i = 0; i < n; i++) {
    const [id] = LOOKS[i], c = sceneOf('3d', `looks-${id}`), g = { cx: 330, y0: 230 - KNOT * H, H, pose: c.pose, wear: c.wear }
    const m = await channel(svg(GW, GH, `<rect width="${GW}" height="${GH}"/>` + figure(g, p => p === 'skirt' ? '#fff' : p === 'fold' ? null : '#000')), GW, GH)
    const rim = []
    for (let y = 1; y < GH; y++) for (let x = 1; x < GW; x++) { const a = m[y * GW + x] > 127; if (a !== m[y * GW + x - 1] > 127 || a !== m[(y - 1) * GW + x] > 127) rim.push([x, y]) }
    for (let y = 0; y < h; y++) for (let x = 0; x < tw; x++) {
      const px = (x + 0.5) / tw * GW, py = (y + 0.5) / h * GH; let d = 1e9
      for (const [a, b] of rim) { const q = (a - px) ** 2 + (b - py) ** 2; if (q < d) d = q }
      d = Math.sqrt(d) / 560 * (m[Math.floor(py) * GW + Math.floor(px)] > 127 ? -1 : 1)
      out[y * w + i * tw + x] = Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, (d + 0.04) / 1.04))))
    }
  }
  return join([out], w, h)
}

/** a flight picture by its file name */
export async function flight(name, w, h) {
  if (name === 'circle-figure') return cutout('0119', w, h)
  if (name === 'circle-bg') { const s = spot(w, h); return raster(svg(w, h, s.body, s.defs)) }
  if (name === 'gates-figure') return cutout('0170', 1440, 1920, [591, 754, w, h])
  if (name === 'gates-bg') { const b = sceneOf('img', '0170').back(w, h); return raster(svg(w, h, b.body, b.defs)) }
  if (name === 'street-signs') return png(signs(w, h))
  if (name === 'street-shop') return raster(shop(w, h))
  if (name === 'street-window') return raster(glass(w, h))
  if (name === 'street-0071') return raster(photo(sceneOf('img', '0071'), w, h))
  if (name === 'looks-edge') return edge(w, h)
  return raster(photo(sceneOf(...(name === 'looks-0067' ? ['img', '0062'] : ['3d', name])), w, h))
}
