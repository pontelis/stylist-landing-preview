// What is drawn on each placeholder. Almost everything follows from the file name (draw.mjs, scene); here are only the frames that have a role:
// the figures of the Show, breakdowns, close-ups and the four flights, where the picture has to match the numbers in the code.
import { flat, grey, scene, SKIRT } from './draw.mjs'
import { FIGS } from '../../src/lib/canvas/fig.ts'

const kinds = Object.fromEntries(Object.values(FIGS).filter(f => f.frame).map(f => [f.frame, f.kind]))
const round = v => Math.round(v * 100) / 100

/* ---------- flight through the gates (gates.ts): the vanishing point and focal length are the same as in gates-shaders.ts ---------- */
const G = { w: 1440, h: 1920, f: 1387, x: 776, y: 871, eye: 1.54, half: 0.9, top: 2.66 }
function gates(w, h, deep) {
  const k = w / G.w, X = (m, z) => ((G.x + m / z * G.f) * k).toFixed(1), Y = (m, z) => ((G.y + (G.eye - m) / z * G.f) * k).toFixed(1), L = (m, z) => (m / z * G.f * k).toFixed(1), out = []
  const wood = (z, e = 0) => { const t = Math.max(0, Math.min(1, (z - 1.2) / 5.4)); if (deep) return flat(200 - 170 * t); const q = 1 - 0.62 * t + e; return `rgb(${Math.round(168 * q)},${Math.round(62 * q)},${Math.round(26 * q)})` }
  out.push(`<rect width="${w}" height="${h}" fill="${deep ? flat(24) : 'rgb(36,20,14)'}"/>`)
  out.push(`<path d="M${X(-0.9, 1)},${Y(0, 1)} L${X(0.9, 1)},${Y(0, 1)} L${X(0.9, 6.2)},${Y(0, 6.2)} L${X(-0.9, 6.2)},${Y(0, 6.2)}Z" fill="url(#path)"/>`)
  out.push(`<rect x="${X(-0.9, 6.2)}" y="${Y(2.4, 6.2)}" width="${L(1.8, 6.2)}" height="${L(2.4, 6.2)}" fill="${deep ? flat(16) : grey(150)}"/>`)
  for (let z = 6.2; z > 1.25; z -= 0.45) {
    out.push(`<rect x="${X(-1.4, z)}" y="${Y(2.83, z)}" width="${L(2.8, z)}" height="${L(0.17, z)}" fill="${wood(z, -0.12)}"/><rect x="${X(-1.7, z)}" y="${Y(3.3, z)}" width="${L(3.4, z)}" height="${L(0.16, z)}" fill="${wood(z, -0.2)}"/>`)
    for (const q of [-1, 1]) {
      const a = q < 0 ? X(-1.18, z) : X(0.91, z)
      out.push(`<rect x="${a}" y="${Y(3.5, z)}" width="${L(0.27, z)}" height="${L(3.5, z)}" fill="${wood(z, 0.06)}"/><rect x="${a}" y="${Y(3.5, z)}" width="${L(0.09, z)}" height="${L(3.5, z)}" fill="${wood(z, q < 0 ? -0.1 : 0.16)}"/><rect x="${a}" y="${Y(0.6, z)}" width="${L(0.27, z)}" height="${L(0.6, z)}" fill="${deep ? wood(z) : grey(34 - z * 3)}"/>`)
    }
  }
  return { defs: `<linearGradient id="path" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${deep ? flat(40) : 'rgb(44,30,24)'}"/><stop offset="1" stop-color="${deep ? flat(225) : 'rgb(112,82,68)'}"/></linearGradient>`, body: out.join('') }
}

/* ---------- flight along the street (street.ts): the vanishing point of the photo ---------- */
const S = { x: 0.46, y: 0.6325 }
function street(w, h, deep) {
  const x = S.x * w, y = S.y * h, out = [`<rect width="${w}" height="${h}" fill="${deep ? flat(18) : 'rgb(13,14,18)'}"/>`]
  // the street runs to a point: share t of the way from the frame edge to the vanishing point
  const px = (e, t) => (e + (x - e) * t).toFixed(1), py = (e, t) => (e + (y - e) * t).toFixed(1)
  out.push(`<path d="M0,${h} L${w},${h} L${px(w, 0.94)},${py(h, 0.94)} L${px(0, 0.94)},${py(h, 0.94)}Z" fill="url(#road)"/>`)
  const cols = ['120,186,214', '214,92,84', '196,170,96', '150,196,150', '206,206,214', '196,120,170']
  for (const [s, e] of [[-1, 0], [1, w]]) for (let i = 7; i >= 0; i--) {
    const t = 1 - 0.8 ** (i + 0.4), t1 = 1 - 0.8 ** (i + 1.1), dim = 0.35 + 0.6 * (1 - t)
    for (let j = 0; j < 4; j++) {
      const top = h * (-0.12 + j * 0.15 + ((i * 7 + j * 3) % 5) * 0.008), bot = top + h * 0.125, c = cols[(i * 5 + j * 2 + (s > 0 ? 1 : 0)) % cols.length].split(',').map(v => Math.round(v * dim * 0.8))
      out.push(`<path d="M${px(e, t)},${py(top, t)} L${px(e, t1)},${py(top, t1)} L${px(e, t1)},${py(bot, t1)} L${px(e, t)},${py(bot, t)}Z" fill="${deep ? flat(40 + 170 * (1 - t)) : `rgb(${c})`}"/>`)
    }
  }
  return { defs: `<linearGradient id="road" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${deep ? flat(24) : 'rgb(52,50,56)'}"/><stop offset="1" stop-color="${deep ? flat(220) : 'rgb(24,24,29)'}"/></linearGradient>`, body: out.join('') }
}

/* ---------- circle of light (spot.ts): a wall with a bright circle behind the head ---------- */
export const spot = (w, h) => ({
  defs: `<radialGradient id="disc" gradientUnits="userSpaceOnUse" cx="${0.532 * w}" cy="${0.176 * h}" r="${0.75 * h}"><stop offset="0" stop-color="${grey(214)}"/><stop offset=".16" stop-color="${grey(196)}"/><stop offset=".36" stop-color="${grey(128)}"/><stop offset="1" stop-color="${grey(74)}"/></radialGradient><linearGradient id="low" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${grey(60)}" stop-opacity="0"/><stop offset="1" stop-color="${grey(40)}"/></linearGradient>`,
  body: `<rect width="${w}" height="${h}" fill="url(#disc)"/><rect y="${h * 0.7}" width="${w}" height="${h * 0.3}" fill="url(#low)"/>`,
})

/* ---------- one piece in five looks (looks.ts): the skirt knot k and its length l, the same numbers as in LOOKS ---------- */
export const LOOKS = [['0223', 0.52, 0.44, 0.72], ['0159', 0.52, 0.66, 0.33], ['0133', 0.56, 0.45, 0.6], ['0108', 0.57, 0.63, 0.46], ['0067', 0.757, 0.552, 0.274]]
/** the knot on the mannequin's skirt and its length in shares of the mannequin's height */
export const KNOT = 0.375, LONG = 0.37
export { SKIRT }
const wears = (x, y, l) => { const H = l / LONG; return { k: 'hem', cx: x, y0: y - KNOT * H, H, floor: Math.min(2, y - KNOT * H + 0.93 * H) } }
const looks = Object.fromEntries(LOOKS.map(([id, x, y, l], i) => [`looks-${id}`, { ...wears(x, y, l), label: `looks-${id}`, tone: [178, 206, 150, 196, 214][i], wear: i === 2 ? ['skirt'] : ['top', 'skirt'], pose: [[0, 1], [3, 0], [1, 1], [2, 0], [0, 3]][i], own: { skirt: 84, fold: 62 } }]))
// the skirt has one colour in every look: that shows it is one piece. The last frame of the flight lands in this sheet, so it is the same picture
const last = { ...looks['looks-0067'], label: '0062' }

const ROLE = {
  'h0003': { k: 'hem', tone: 16, wear: ['top', 'skirt'], pose: [1, 0], y0: 0.16 }, 'h0003b': { k: 'bust', tone: 20 },
  '0027': { tone: 176 }, '0028': { k: 'bust', tone: 176 }, '0030': { k: 'hem', tone: 150 }, '0123': { tone: 92 }, '0125': { k: 'bust', tone: 92 },
  '0119': { k: 'full', tone: 40, cx: 0.508, y0: 0.092, H: 0.87, wear: ['top', 'skirt'], pose: [1, 1], back: spot }, '0120': { k: 'bust', tone: 84 },
  '0071': { k: 'hem', tone: 24, y0: 0.424, H: 0.9, cx: 0.5, back: street, backDepth: (w, h) => street(w, h, true), wear: ['skirt', 'coat'] }, '0068': { k: 'hem', tone: 112 },
  '0170': { k: 'full', tone: 30, cx: 745 / G.w, y0: 754 / G.h, H: 1068 / G.h, wear: ['skirt', 'coat'], pose: [0, 0], back: gates, backDepth: (w, h) => gates(w, h, true) },
  '0062': last, '0060': { ...last, label: '0060', pose: [1, 0] }, '0059': { k: 'bust', tone: 196 }, '0063': { k: 'bust', tone: 196, label: '0063' },
  't0108b': { k: 'hem' },
  // breakdowns: what lifts off the photo is listed below (LIFT)
  '0047': { tone: 190, wear: ['skirt', 'top', 'coat'], pose: [0, 0] }, '0046': { k: 'full', tone: 190, wear: ['top', 'skirt'], pose: [3, 0] },
  '0137': { tone: 172, wear: ['top', 'skirt'], pose: [1, 0] }, '0142': { k: 'full', tone: 172, wear: ['top', 'skirt'], pose: [0, 3] },
  't0109a': { k: 'full', tone: 200, wear: ['top', 'skirt'], pose: [0, 1] }, 't0109b': { tone: 200, wear: ['skirt', 'coat'], pose: [1, 0] },
  ...looks,
}
/** breakdowns: parts in layer order from bottom to top (parts in breakdown.ts), channel is the mask channel (ch in works.ts); a flat part does not lift, it only catches the light */
export const LIFT = {
  '0047': [{ part: 'top', ch: 1, flat: true }, { part: 'coat', ch: 0 }], '0046': [{ part: 'skirt', ch: 2 }],
  '0137': [{ part: 'top', ch: 0 }], '0142': [{ part: 'skirt', ch: 1 }],
  't0109a': [{ part: 'skirt', ch: 1 }, { part: 'top', ch: 0 }], 't0109b': [{ part: 'coat', ch: 0 }],
}

const RENTAL = { k: 'coat', b: 'bag', n: 'skirt', s: 'coat', g: 'bag' }
/** a scene by folder and file name */
export function sceneOf(dir, id) {
  if (dir === 'close') return scene(id, { k: 'face', dark: true, cx: 0.5 })
  if (dir === 'piece') return scene('v' + id, { dark: true, label: id, ...(id.endsWith('a') ? { k: 'thing', cx: 0.5 } : { k: 'hem' }) })
  if (dir === 'rental') return scene('r' + id, { label: id, kind: RENTAL[id[0]], k: id[1] === '2' ? 'hem' : id[1] === '3' ? 'detail' : 'thing', tone: 186, cx: 0.5 })
  // more poses of the same look: view, position and clothes as in the main frame (p0108a1 next to t0108a), only the arms differ
  const pose = /^p(\d{4}[ab])\d$/.exec(id)
  if (pose) { const m = sceneOf('img', 't' + pose[1]); return scene(id, { ...m, tone: m.v, pose: undefined, label: id }) }
  const role = ROLE[id] ?? {}, k = role.k ?? kinds[id]
  if (k && k !== 'none') return scene(id, { ...role, k })
  if (dir === 'story' || dir === 'ser') { const n = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0; return scene(id, { ...role, k: ['bust', 'thing', 'hem', 'detail', 'full', 'bust', 'near'][n % 7] }) }
  return scene(id, role)
}
/** the box and the footing of a figure for fig.ts, in shares of the frame */
export function frameOf(c, w, h, box) {
  const [x0, y0, x1, y1] = box, H = c.H * h / w
  return { bb: [x0, y0, x1, y1].map(round), foot: [c.cx - 0.075 * H, c.cx + 0.075 * H].map(v => round(Math.max(0, Math.min(1, v)))) }
}
