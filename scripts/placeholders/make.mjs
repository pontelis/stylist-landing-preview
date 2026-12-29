// Grey placeholders instead of photos, videos, masks and depth: npm run placeholders
//
// sizes.json lists every file the page asks for, with sizes in pixels. The script draws each of them into public/canvas.
// Your own photos go in place of the placeholders under the same names; to keep the script from overwriting them, run it with names: npm run placeholders -- img/0027 thumb/
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { channel, depth, figure, grey, join, mask, photo, place, raster, svg } from './draw.mjs'
import { LIFT, sceneOf } from './scenes.mjs'
import { flight } from './flights.mjs'
import { createShe } from './start.mjs'

const OUT = fileURLToPath(new URL('../../public/canvas/', import.meta.url)), only = process.argv.slice(2)
const FPS = 30, SECS = 4
const ALL = ['skin', 'head', 'top', 'coat', 'skirt', 'cape', 'thing', 'hook']

const shot = (i, file) => (/\.png$/.test(file) ? i.png({ compressionLevel: 9 }) : /\.jpg$/.test(file) ? i.jpeg({ quality: 86, mozjpeg: true }) : i.webp({ quality: 84 })).toFile(OUT + file)

/** a clip: SVG frames go to ffmpeg one by one; draw(s), s is the sway from −1 to 1, 0 on the first frame */
async function clip(file, w, h, draw) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-r', String(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-threads', '1', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-movflags', '+faststart', OUT + file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const end = new Promise((ok, no) => { ff.on('error', no); ff.on('close', c => c ? no(new Error(`ffmpeg: ${file}`)) : ok()) })
  for (let i = 0; i < FPS * SECS; i++) {
    const b = await raster(draw(Math.sin(i / (FPS * SECS) * Math.PI * 2))).removeAlpha().toColourspace('srgb').raw().toBuffer()
    if (!ff.stdin.write(b)) await new Promise(ok => ff.stdin.once('drain', ok))
  }
  ff.stdin.end(); await end
}

/** only the parts from the list, the others cover them */
const seen = (c, w, h, parts) => svg(w, h, `<rect width="${w}" height="${h}"/>` + figure(place(c, w, h), p => p === 'fold' ? null : parts.includes(p) ? '#fff' : '#000'))
const GW = 263, GH = 351

/** a breakdown with volume (public/canvas/vol, formats are in breakdown.ts) */
async function volume(id, part, w, h, file) {
  const c = sceneOf('img', id), rise = LIFT[id].filter(l => !l.flat), names = rise.map(l => l.part)
  // v: the photo that gives the garment its colour; bg: the same photo without it, seen when the garment is lifted
  if (part === 'v') return shot(raster(photo(c, w, h)), file)
  if (part === 'bg') return shot(raster(photo({ ...c, wear: c.wear.filter(n => !names.includes(n)) }, w, h)), file)
  if (part === 'm') return shot(join([await channel(seen(c, w, h, names), w, h), Buffer.alloc(w * h), await channel(mask(c, w, h, ALL), w, h)], w, h), file)
  if (part === 'g') return shot(join([...await Promise.all(rise.map(l => channel(seen(c, w, h, [l.part]), w, h))), Buffer.alloc(w * h)], w, h), file)
  // z: a 263×351 column per garment, the last column is the shape of the whole photo; R and G height in sheet widths, B garments that only catch the light
  const n = rise.length, W = GW * (n + 1), out = Buffer.alloc(W * GH * 3), flat = LIFT[id].find(l => l.flat)
  const put = (col, z, b) => { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = (y * W + col * GW + x) * 3, v = Math.round((z[y * GW + x] / 255 * 0.055 + 0.5) * 65535); out[i] = v >> 8; out[i + 1] = v & 255; out[i + 2] = b ? b[y * GW + x] : 0 } }
  for (const [i, l] of rise.entries()) {
    const [x, y, a, b] = (await boxes(id))[i], H = Math.round(800 * h / w), big = await raster(seen(c, 800, H, [l.part])).removeAlpha().blur(26).toColourspace('srgb').png().toBuffer()
    put(i, await sharp(big).extract({ left: Math.floor(x * 800), top: Math.floor(y * H), width: Math.min(800 - Math.floor(x * 800), Math.round(a * 800)), height: Math.min(H - Math.floor(y * H), Math.round(b * H)) }).resize(GW, GH, { fit: 'fill' }).extractChannel(0).raw().toBuffer())
  }
  put(n, await channel(mask(c, GW * 3, GH * 3, ALL), GW, GH, 9), flat && await channel(seen(c, w, h, [flat.part]), GW, GH))
  return shot(sharp(out, { raw: { width: W, height: GH, channels: 3 } }), file)
}
/** garment boxes with a margin, in shares of the frame: the same ones are in SPEC (breakdown.ts) */
export async function boxes(id, w = 1050, h = id[0] === 't' ? 1867 : 1400) {
  const c = sceneOf('img', id)
  return Promise.all(LIFT[id].filter(l => !l.flat).map(async l => { const [x0, y0, x1, y1] = extent(await channel(seen(c, w, h, [l.part]), w, h), w, h), m = 0.03, x = Math.max(0, x0 - m), y = Math.max(0, y0 - m); return [x, y, Math.min(1, x1 + m) - x, Math.min(1, y1 + m) - y].map(v => Math.round(v * 1e4) / 1e4) }))
}
export function extent(b, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (b[y * w + x] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  return [x0 / w, y0 / h, x1 / w, y1 / h]
}

/** the picture for messengers: three sheets and the file name */
function card(id, w, h) {
  const out = [`<rect width="${w}" height="${h}" fill="#f3f1ec"/>`], defs = []
  if (id.startsWith('icon')) return svg(w, h, `<rect width="${w}" height="${h}" fill="#f3f1ec"/><rect x="${w * 0.2}" y="${h * 0.16}" width="${w * 0.27}" height="${h * 0.68}" fill="${grey(90)}"/><rect x="${w * 0.53}" y="${h * 0.16}" width="${w * 0.27}" height="${h * 0.68}" fill="${grey(160)}"/>`)
  for (let i = 0; i < 3; i++) out.push(`<rect x="${w * (0.45 + i * 0.18)}" y="${h * 0.12}" width="${w * 0.165}" height="${h * 0.76}" fill="${grey(200 - i * 34)}"/>`)
  out.push(`<text x="${w * 0.06}" y="${h * 0.52}" font-family="Inter,Arial,sans-serif" font-size="${h * 0.075}" font-weight="500" fill="#1a1815">${id}</text>`)
  return svg(w, h, out.join(''), defs.join(''))
}

let she
const start = () => she ??= createShe()
/** one file */
async function make(file, w, h) {
  const dir = dirname(file), id = file.slice(dir.length + 1).replace(/\.\w+$/, ''), mp4 = file.endsWith('.mp4')
  if (dir === 'start') {
    const s = await start()
    if (id === 'start') return writeFile(OUT + file, s.bin())
    if (mp4) return clip(file, w, h, s.frame)
    if (id === 'map') return s.map(w, h).then(i => i.webp({ lossless: true }).toFile(OUT + file))
    return shot({ cape: s.cape, she: s.still, pearls: s.pearls }[id](w, h), file)
  }
  if (dir === '3d') return shot(await flight(id, w, h), file)
  if (dir === 'og') return shot(raster(card(id, w, h)), file)
  if (dir === 'vol') { const [, a, b] = /^(.+)-(\w+)$/.exec(id); return volume(a, b, w, h, file) }
  const home = { 'story/clip': 'story', 'ser/t': 'ser', 'close/depth': 'close', 'xl/depth': 'xl', thumb: 'img', m: 'img', video: 'img', depth: 'img', fig: 'img', mask: 'img' }[dir] ?? dir, c = sceneOf(home, id)
  if (mp4) return clip(file, w, h, s => photo(c, w, h, s))
  if (/depth$/.test(dir)) return shot(raster(depth(c, w, h)).removeAlpha().blur(Math.max(0.5, w * 0.006)).greyscale(), file)
  if (dir === 'fig') {      // R the figure, G a narrow halo, B a wide one
    const m = mask(c, w, h, ALL), near = await channel(m, w, h, w * 0.045), wide = await channel(m, w, h, w * 0.17)
    return shot(join([await channel(m, w, h), near.map(v => Math.min(255, v * 1.25)), wide.map(v => Math.min(255, v * 1.35))], w, h), file)
  }
  if (dir === 'mask') {
    const chans = [0, 1, 2].map(() => Buffer.alloc(w * h))
    for (const l of LIFT[id]) chans[l.ch] = await channel(seen(c, w, h, [l.part]), w, h)
    return shot(join(chans, w, h), file)
  }
  // the sheet of a work with one photo on black shows a piece of that same photo (was in xl.ts)
  if (/^h0003a/.test(id)) { const k = 1 / 0.9386; return shot(raster(photo({ ...sceneOf('xl', 'h0003'), label: '' }, Math.round(w * k * 1.0048), Math.round(h * k))).extract({ left: 0, top: Math.round(h * k * 0.0212), width: w, height: h }), file) }
  return shot(raster(photo(c, w, h)), file)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sizes = JSON.parse(await readFile(new URL('sizes.json', import.meta.url), 'utf8')), jobs = []
  for (const [dir, by] of Object.entries(sizes)) for (const [size, names] of Object.entries(by)) for (const n of names.split(' ')) {
    const f = `${dir}/${n}`; if (only.length && !only.some(o => f.startsWith(o))) continue
    const [w, h] = size.split('x').map(Number); jobs.push([f, w, h])
  }
  for (const d of new Set(jobs.map(j => dirname(j[0])))) await mkdir(OUT + d, { recursive: true })
  jobs.sort((a, b) => +b[0].endsWith('.mp4') - +a[0].endsWith('.mp4'))
  const total = jobs.length, t = Date.now()
  await Promise.all(Array.from({ length: availableParallelism() }, async () => { for (let j; (j = jobs.shift());) await make(...j).catch(e => { throw new Error(`${j[0]}: ${e.message}`, { cause: e }) }) }))
  console.log(`${total} files in ${((Date.now() - t) / 1000).toFixed(0)} s`)
  if (!existsSync(OUT + 'img')) process.exitCode = 1
}
