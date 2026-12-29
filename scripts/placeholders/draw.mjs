// Drawing the placeholders: grey background, mannequin, garment on a hanger, label with the file name. All of it is SVG strings.
// One and the same scene gives the frame, the thumbnail, the depth and the masks, so they match exactly.
import sharp from 'sharp'

/** warm grey, in tone with the page paper (#f3f1ec) */
export const grey = v => { const c = k => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${c(1)},${c(0.992)},${c(0.971)})` }
/** neutral grey for masks and depth */
export const flat = v => `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`
const n1 = v => +v.toFixed(2)

/** random numbers from a string: one file name always gives the same picture */
export function rnd(s) {
  let a = 2166136261
  for (const c of String(s)) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/* ---------- mannequin: height 1, top of the head at 0,0, feet at y = 1 ---------- */
const ARMS = [
  [[0.083, 0.187], [0.112, 0.33], [0.104, 0.475]],      // down
  [[0.083, 0.187], [0.152, 0.3], [0.078, 0.4]],         // hand on the waist
  [[0.083, 0.187], [0.158, 0.265], [0.075, 0.135]],     // to the face
  [[0.083, 0.187], [0.135, 0.32], [0.195, 0.43]],       // to the side
]
const LEG = 'M.008,.5 L.084,.49 C.082,.6 .066,.68 .064,.75 C.064,.83 .054,.9 .05,.955 L.066,.985 C.066,1 .02,1 .022,.985 L.028,.955 C.028,.88 .022,.82 .024,.75 C.024,.68 .01,.6 .008,.5Z'
const BODY = 'M-.09,.176 C-.06,.156 -.03,.152 0,.152 C.03,.152 .06,.156 .09,.176 C.086,.25 .064,.3 .061,.355 C.063,.4 .084,.43 .088,.49 L.07,.55 L-.07,.55 L-.088,.49 C-.084,.43 -.063,.4 -.061,.355 C-.064,.3 -.086,.25 -.09,.176Z'
const TOP = 'M-.095,.176 C-.07,.158 -.05,.156 -.036,.157 C-.024,.186 .024,.186 .036,.157 C.05,.156 .07,.158 .095,.176 C.092,.25 .072,.3 .07,.37 L.074,.415 L-.074,.415 L-.07,.37 C-.072,.3 -.092,.25 -.095,.176Z'
export const SKIRT = 'M-.066,.355 L.066,.355 C.092,.43 .12,.58 .136,.715 C.05,.74 -.05,.74 -.136,.715 C-.12,.58 -.092,.43 -.066,.355Z'
const FOLDS = ['M-.03,.4 C-.04,.5 -.06,.62 -.066,.72', 'M.004,.39 C0,.5 -.006,.62 -.004,.73', 'M.036,.4 C.046,.5 .06,.62 .07,.718']
const COAT = 'M-.034,.156 C-.06,.156 -.08,.164 -.1,.18 C-.1,.32 -.13,.5 -.142,.7 C-.11,.712 -.07,.716 -.04,.714 C-.03,.55 -.012,.3 -.034,.156Z'
const CAPE = 'M-.036,.135 C-.1,.15 -.16,.22 -.205,.64 L.205,.64 C.16,.22 .1,.15 .036,.135 C.014,.156 -.014,.156 -.036,.135Z'

/** arm point on side q in pose p; s from −1 to 1 moves the elbow and the hand a little */
const arm = (p, q, s) => ARMS[p].map(([x, y], i) => [q * (x + i * 0.007 * s), y + i * 0.005 * s * q])
const line = a => 'M' + a.map(p => p.map(v => v.toFixed(4)).join(',')).join(' L')
/** the sleeve reaches share t of the arm */
const cut = (a, t) => { const [p, q, r] = a; const m = (u, v, k) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k]; return t <= 0.5 ? [p, m(p, q, t * 2)] : [p, q, m(q, r, t * 2 - 1)] }

/**
 * The mannequin. g: cx, y0 the top of the head, H height in pixels, pose [left, right arm], wear what is worn, s sway from −1 to 1.
 * paint(part, where) returns the colour of a part, or null to leave it out. Parts: skin, head, top, coat, skirt, cape.
 */
export function figure(g, paint) {
  const { cx, y0, H, pose = [0, 0], wear = ['top', 'skirt'], s = 0 } = g, out = []
  const fill = (tag, d, extra = '') => { const c = paint(tag); if (c) out.push(`<path d="${d}" fill="${c}"${extra}/>`) }
  const stroke = (tag, d, w) => { const c = paint(tag); if (c) out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`) }
  const L = arm(pose[0], -1, s), R = arm(pose[1], 1, s)
  fill('skin', LEG); fill('skin', LEG, ' transform="scale(-1,1)"')
  fill('skin', 'M-.02,.1 L.02,.1 L.024,.165 L-.024,.165Z'); fill('skin', BODY)
  stroke('skin', line(L), 0.033); stroke('skin', line(R), 0.033)
  const c = paint('head'); if (c) out.push(`<ellipse cx="${(0.004 * s).toFixed(4)}" cy=".064" rx=".043" ry=".062" fill="${c}"/>`)
  if (wear.includes('top')) { fill('top', TOP); stroke('top', line(cut(L, 0.45)), 0.05); stroke('top', line(cut(R, 0.45)), 0.05) }
  if (wear.includes('skirt')) { fill('skirt', SKIRT); const f = paint('fold'); if (f) for (const d of FOLDS) out.push(`<path d="${d}" fill="none" stroke="${f}" stroke-width=".004" stroke-linecap="round"/>`) }
  if (wear.includes('coat')) { fill('coat', COAT); fill('coat', COAT, ' transform="scale(-1,1)"'); stroke('coat', line(cut(L, 0.86)), 0.056); stroke('coat', line(cut(R, 0.86)), 0.056) }
  if (wear.includes('cape')) fill('cape', CAPE)
  // the top sways, the feet (or the bottom edge of the frame) stay in place
  const base = g.base ?? 1, k = 0.02 * s
  return `<g transform="translate(${n1(cx)},${n1(y0)}) scale(${n1(H)}) matrix(1,0,${(-k).toFixed(5)},1,${(k * base).toFixed(5)},0)">${out.join('')}</g>`
}

/* ---------- a garment on a hanger: a 1×1 square with its middle at 0,0 ---------- */
const THING = {
  coat: 'M-.1,-.3 L-.3,-.2 L-.42,.16 L-.3,.2 L-.24,.02 L-.25,.42 L.25,.42 L.24,.02 L.3,.2 L.42,.16 L.3,-.2 L.1,-.3 C.04,-.24 -.04,-.24 -.1,-.3Z',
  skirt: 'M-.17,-.28 L.17,-.28 C.22,-.1 .3,.2 .36,.4 C.12,.46 -.12,.46 -.36,.4 C-.3,.2 -.22,-.1 -.17,-.28Z',
  bag: 'M-.3,-.06 C-.3,-.12 .3,-.12 .3,-.06 L.36,.36 C.36,.42 -.36,.42 -.36,.36Z',
}
const HOOK = { coat: 'M0,-.3 L0,-.37 C0,-.42 .05,-.41 .04,-.45', skirt: 'M-.2,-.3 L.2,-.3 M0,-.3 L0,-.37 C0,-.42 .05,-.41 .04,-.45', bag: 'M-.18,-.08 C-.16,-.44 .16,-.44 .18,-.08' }
const SEAM = { coat: 'M0,-.255 L0,.42 M-.24,.02 L-.2,-.12 M.24,.02 L.2,-.12', skirt: 'M-.08,-.26 C-.1,0 -.14,.24 -.16,.42 M.08,-.26 C.1,0 .14,.24 .16,.42', bag: 'M-.33,.12 C-.1,.18 .1,.18 .33,.12' }
export const things = Object.keys(THING)
export function thing({ kind, cx, cy, S, s = 0 }, paint) {
  return `<g transform="translate(${n1(cx)},${n1(cy)}) scale(${n1(S)}) rotate(${n1(s * 2.5)},0,-.42)"><path d="${HOOK[kind]}" fill="none" stroke="${paint('hook')}" stroke-width=".014" stroke-linecap="round"/><path d="${THING[kind]}" fill="${paint('thing')}"/>${paint('fold') ? `<path d="${SEAM[kind]}" fill="none" stroke="${paint('fold')}" stroke-width=".006" stroke-linecap="round"/>` : ''}</g>`
}

/* ---------- scenes ---------- */
/** the crop sets the height: what share of the figure is seen above the bottom edge of the frame */
const SEEN = { full: 1.07, near: 0.99, hem: 0.66, bust: 0.37, face: 0.165 }
const TONES = [216, 203, 190, 172, 152, 206, 134, 182, 112, 196]

/**
 * The scene of frame id. o: k view (full, near, hem, bust, face, thing, detail), dark dark background, tone own background tone, cx, y0 position in shares of the frame,
 * H height in shares of the frame height, pose, wear, label.
 */
export function scene(id, o = {}) {
  const r = rnd(id), group = String(id).replace(/^\D*(\d+).*$/, '$1'), tone = rnd('t' + Math.floor(Number(group) / 2 || group.length))
  const pick = a => a[Math.floor(r() * a.length)]
  const k = o.k ?? pick(['full', 'hem', 'hem', 'bust', 'near']), v = o.tone ?? (o.dark ? 62 + tone() * 34 : TONES[Math.floor(tone() * TONES.length)])
  const y0 = o.y0 ?? { full: 0.12 + r() * 0.05, near: 0.1 + r() * 0.07, hem: 0.12 + r() * 0.06, bust: 0.12 + r() * 0.05, face: 0.13 }[k] ?? 0
  const p = rnd(id + 'pose')
  return {
    id, k, v, y0, cx: o.cx ?? 0.46 + r() * 0.08, H: o.H ?? (SEEN[k] ? (1 - y0) / SEEN[k] : 1),
    pose: o.pose ?? [Math.floor(p() * 4), Math.floor(p() * 4)], wear: o.wear ?? pick([['top', 'skirt'], ['skirt', 'coat'], ['top', 'skirt'], ['top']]),
    kind: o.kind ?? pick(things), label: o.label ?? id, floor: o.floor ?? { full: 0.86, near: 0.84, thing: 0.88 }[k] ?? 2, back: o.back, light: r(), backDepth: o.backDepth, own: o.own,
  }
}

/** height and position of the mannequin in pixels */
export const place = (c, w, h, s = 0) => ({ cx: c.cx * w, y0: c.y0 * h, H: c.H * h, pose: c.pose, wear: c.wear, s, base: Math.min(1, (1 - c.y0) / c.H) })
const wrap = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`
export const svg = wrap

/** part colours on a background of brightness v; own: parts with their own brightness */
export function paints(v, own = {}) {
  const dark = v < 118, t = dark ? { skin: v + 88, head: v + 96, top: v + 58, skirt: v + 30, coat: v + 70, cape: v + 80, thing: v + 62, hook: v + 100, fold: v + 12 }
    : { skin: v - 34, head: v - 28, top: v - 74, skirt: v - 98, coat: v - 58, cape: v - 40, thing: v - 66, hook: v - 96, fold: v - 114 }
  Object.assign(t, own)
  const defs = Object.entries(t).map(([n, c]) => `<linearGradient id="g-${n}" gradientUnits="userSpaceOnUse" x1="-.14" x2=".14" y1="0" y2="0"><stop offset="0" stop-color="${grey(c + 10)}"/><stop offset=".45" stop-color="${grey(c + 4)}"/><stop offset="1" stop-color="${grey(c - 16)}"/></linearGradient>`).join('')
  return { defs, tone: t, paint: n => `url(#g-${n})`, plain: n => grey(t[n]) }
}

/** the empty background of a frame: wall, floor and label */
export function backdrop(c, w, h) {
  if (c.back) return c.back(w, h)
  const fy = c.floor * h, v = c.v
  const defs = `<linearGradient id="wall" x1="0" x2=".5" y1="0" y2="1"><stop offset="0" stop-color="${grey(v + 9)}"/><stop offset="1" stop-color="${grey(v - 9)}"/></linearGradient><linearGradient id="flo" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${grey(v - 20)}"/><stop offset="1" stop-color="${grey(v - 6)}"/></linearGradient>`
  // a slanted rectangle of light on the wall: every frame has it in its own place
  const x = (0.05 + c.light * 0.5) * w, pane = `<path d="M${n1(x)},0 h${n1(w * 0.34)} l${n1(-w * 0.16)},${n1(Math.min(fy, h))} h${n1(-w * 0.34)}Z" fill="#fff" opacity=".07"/>`
  return { defs, body: `<rect width="${w}" height="${h}" fill="url(#wall)"/>${pane}${fy < h ? `<rect y="${n1(fy)}" width="${w}" height="${n1(h - fy)}" fill="url(#flo)"/>` : ''}` }
}
export function label(c, w, h) {
  if (!c.label) return ''
  const z = Math.min(w, h) * 0.03, v = c.v < 118 ? c.v + 74 : c.v - 62
  return `<text x="${n1(w / 2)}" y="${n1(h * 0.055 + z * 0.4)}" font-family="Inter,Arial,sans-serif" font-size="${n1(z)}" text-anchor="middle" fill="${grey(v)}">${c.label}</text>`
}
/** what stands in front of the background */
export function subject(c, w, h, paint, s = 0) {
  if (c.k === 'none') return ''
  if (c.k === 'thing' || c.k === 'detail') return thing({ kind: c.kind, cx: c.cx * w, cy: (c.k === 'thing' ? 0.5 : 0.62) * h, S: Math.min(w * 1.02, h * 0.86) * (c.k === 'thing' ? 1 : 2.1), s }, paint)
  return figure(place(c, w, h, s), paint)
}
/** the whole frame; s: sway for clips */
export function photo(c, w, h, s = 0) {
  const b = backdrop(c, w, h), p = paints(c.v, c.own)
  return wrap(w, h, b.body + label(c, w, h) + subject(c, w, h, p.paint, s), b.defs + p.defs)
}
/** depth: the closer, the lighter */
export function depth(c, w, h) {
  const fy = Math.min(c.floor, 1) * h, near = { skin: 178, head: 190, top: 200, skirt: 206, coat: 214, cape: 214, thing: 200, hook: 150 }
  const back = c.backDepth ? c.backDepth(w, h) : { defs: '', body: `<rect width="${w}" height="${h}" fill="url(#dw)"/>${fy < h ? `<rect y="${n1(fy)}" width="${w}" height="${n1(h - fy)}" fill="url(#df)"/>` : ''}` }
  const defs = `<linearGradient id="dw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${flat(36)}"/><stop offset="1" stop-color="${flat(74)}"/></linearGradient><linearGradient id="df" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${flat(76)}"/><stop offset="1" stop-color="${flat(196)}"/></linearGradient>`
  return wrap(w, h, back.body + subject(c, w, h, n => n === 'fold' ? null : flat(near[n])), defs + back.defs)
}
/** only the parts from the list are drawn in white */
export const mask = (c, w, h, parts) => wrap(w, h, `<rect width="${w}" height="${h}"/>` + subject(c, w, h, n => parts.includes(n) ? '#fff' : null))

/* ---------- into pixels ---------- */
export const raster = s => sharp(Buffer.from(s), { density: 72, limitInputPixels: false })
/** one channel w by h, 0..255; blur in pixels */
export async function channel(s, w, h, blur = 0) {
  let i = raster(s).resize(w, h, { fit: 'fill' }).removeAlpha().toColourspace('srgb')
  if (blur > 0.3) i = i.blur(blur)
  return i.extractChannel(0).raw().toBuffer()
}
/** puts a picture together from separate channels */
export const join = (chans, w, h) => {
  const k = chans.length, out = Buffer.alloc(w * h * k)
  chans.forEach((c, j) => { for (let i = 0; i < w * h; i++) out[i * k + j] = c[i] })
  return sharp(out, { raw: { width: w, height: h, channels: k } })
}
