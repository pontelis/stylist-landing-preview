// The flight through the gates: the camera flies along the corridor and stops exactly where the photo was taken.
// The vanishing point, focal length and eye height (gates-shaders.ts) are found from the photo itself, so at the end of the flight the picture matches it.
// The gates before the photo are modelled, not shot; the photo is stretched over the floor, walls and ceiling of the corridor, and the person stands in it as a separate layer.
import { GATES, SHADOW, EY, FX, PH, PW, VX, VY } from './gates-shaders'
import { bitmap, compile, mix, mul, norm, random, shadowMap, type V3, shelf } from './d3gl'
import type { Program } from './gl'
import { clamp, sstep } from './timeline'
import { LITE } from './view'

/** metres, z back towards the viewer, floor y = 0: half-width of the passage, bottom of the beams, far wall of the photo, where the photo meets the model, where the person stands, where the gates begin */
const HALF = 0.9, TOP = 2.66, END = -6.2, JOIN = -1.45, HER = -2.27, FAR = 21
/** where the camera starts, metres to the point where the photo was taken */
const START = 17.5
/** the cut-out figure (gates-figure.webp) in pixels of the photo: left, right, top, bottom */
const FIG = [591, 899, 754, 1822]
const DIR = '/canvas/3d/'

/** the geometry in one piece; gate, scene, photo: where in the index list the gates, the whole model and the photo end, the figure itself comes after */
function model() {
  const { next, range } = random(5), V: number[] = [], I: number[] = []
  // a vertex: position, normal, material, coordinates of the wood pattern
  const vert = (p: V3, n: V3, m: number, a: number, b: number) => { V.push(...p, ...n, m, a, b); return V.length / 9 - 1 }
  const quad = (a: V3, b: V3, c: V3, d: V3, n: V3, m: number, uv = [0, 0, 0, 0, 0, 0, 0, 0]) => {
    const k = vert(a, n, m, uv[0], uv[1]); vert(b, n, m, uv[2], uv[3]); vert(c, n, m, uv[4], uv[5]); vert(d, n, m, uv[6], uv[7]); I.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const post = (x: number, z: number, r0: number, r1: number, y0: number, y1: number, m: number, seed: number, n = 20) => {
    const b = V.length / 9
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); vert([x + c * r0, y0, z + s * r0], [c, 0, s], m, seed + i / n, y0); vert([x + c * r1, y1, z + s * r1], [c, 0, s], m, seed + i / n, y1) }
    for (let i = 0; i < n; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  }
  const beam = (X: number, y0: number, y1: number, z0: number, z1: number, m: number, seed: number) => {
    const f = (a: V3, b: V3, c: V3, d: V3, n: V3) => quad(a, b, c, d, n, m, [a, b, c, d].flatMap(p => [seed + p[0] * 0.3, p[1]]))
    f([-X, y0, z1], [X, y0, z1], [X, y1, z1], [-X, y1, z1], [0, 0, 1]); f([-X, y0, z0], [X, y0, z0], [X, y1, z0], [-X, y1, z0], [0, 0, -1])
    f([-X, y0, z0], [X, y0, z0], [X, y0, z1], [-X, y0, z1], [0, -1, 0]); f([-X, y1, z0], [X, y1, z0], [X, y1, z1], [-X, y1, z1], [0, 1, 0])
  }
  const at: number[] = []
  for (let z = -3; z < FAR; z += range(0.40, 0.52)) at.push(z)
  for (const z of at) {
    const s = next() * 50, big = next() < 0.28, r = big ? 0.15 : range(0.12, 0.145), dx = range(-0.03, 0.03), h = big ? 0.12 : range(-0.05, 0.06)
    for (const q of [-1, 1]) {
      const x = q * (HALF + r + 0.01) + dx * 0.5, y = range(0.56, 0.66)
      post(x, z, r, r * 0.93, y - 0.02, TOP + 0.75 + h, 0, s + q * 7); post(x, z, r * 1.13, r * 1.1, 0.12, y, 1, s + q * 3); post(x, z, r * 1.55, r * 1.2, -0.02, 0.15, 2, s + q * 3, 14)
    }
    if (z < -1.72) continue      // deeper beams are already in the photo
    beam(HALF + 0.42, TOP + h, TOP + 0.17 + h, z - 0.05, z + 0.05, 0, s); beam(HALF + 0.75, TOP + 0.46 + h, TOP + 0.60 + h, z - 0.07, z + 0.07, 0, s + 3)
    beam(HALF + 0.8, TOP + 0.60 + h, TOP + 0.68 + h, z - 0.1, z + 0.1, 1, s + 5); beam(0.09, TOP + 0.17 + h, TOP + 0.46 + h, z - 0.035, z + 0.035, 0, s + 9)
  }
  const gate = I.length
  quad([-9, 0, FAR + 4], [9, 0, FAR + 4], [9, -0.01, -3.2], [-9, -0.01, -3.2], [0, 1, 0], 3)                                                              // the ground
  for (const x of [-3.4, 3.4]) quad([x, -0.2, FAR + 4], [x, -0.2, -3.2], [x, 7, -3.2], [x, 7, FAR + 4], [-Math.sign(x), 0, 0], 4)       // the forest on both sides
  // the photo stretched over the corridor: floor, walls, ceiling, far wall
  const X = HALF - 0.02, T = 3.35, z0 = JOIN + 0.02, n: V3 = [0, 0, 1]
  quad([-X, 0, z0], [X, 0, z0], [X, 0, END], [-X, 0, END], n, 5); quad([-X, 0, z0], [-X, 0, END], [-X, T, END], [-X, T, z0], n, 5); quad([X, 0, z0], [X, 0, END], [X, T, END], [X, T, z0], n, 5)
  quad([-X, T, z0], [X, T, z0], [X, T, END], [-X, T, END], n, 5); quad([-X, 0, END], [X, 0, END], [X, T, END], [-X, T, END], n, 5)
  const scene = I.length
  const px = (x: number) => (x - VX) / FX * -HER, py = (y: number) => EY - (y - VY) / FX * -HER, [l, r, t, b] = FIG
  quad([px(l), py(b), HER], [px(r), py(b), HER], [px(r), py(t), HER], [px(l), py(t), HER], n, 6, [0, 1, 1, 1, 1, 0, 0, 0])
  return { V: new Float32Array(V), I: new Uint32Array(I), gate, scene }
}

const SUN = norm([0.40, 0.80, 0.46]), SW = LITE ? 768 : 1536, SH = LITE ? 2048 : 4096
/** sunlight: a parallel projection along the whole corridor */
const LIGHT = (() => {
  const f = SUN, r = norm([1, -f[0] / f[1], 0]), u: V3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]
  const c: V3 = [0, 1.5, (FAR + JOIN) / 2], a = 1 / 3.6, b = 1 / ((FAR - JOIN) / 2 + 2.4), d = -1 / 14, D = (v: V3) => -(v[0] * c[0] + v[1] * c[1] + v[2] * c[2])
  return new Float32Array([r[0] * a, u[0] * b, f[0] * d, 0, r[1] * a, u[1] * b, f[1] * d, 0, r[2] * a, u[2] * b, f[2] * d, 0, D(r) * a, D(u) * b, D(f) * d, 1])
})()

export type Rect = [number, number, number, number]
/** go: the share of the flight covered; land: how far the screen has shrunk to the sheet (0 the whole screen, 1 the sheet); photo: where on the screen the whole photo has to lie at the end; mx, my: the gaze from −1 to 1 */
export interface GatesView { go: number; land: number; photo: Rect; mx: number; my: number }

export function createGates(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('webgl2', { antialias: !LITE, alpha: false, powerPreference: 'high-performance' })
  if (!ctx) return null
  const gl = ctx, geo = model(), job = compile(gl, ['p', 'n', 'm', 'uv'], [SHADOW, GATES])
  let progs: Program[] = [], main: Program | null = null, W = 1, H = 1
  /** the shadow of the sun; empty until it is baked */
  let sun: ReturnType<typeof shadowMap> | null = null
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, geo.V, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.I, gl.STATIC_DRAW)
  for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 2, 28]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, o) }

  // the background with the person removed, and the person apart
  const FILES = ['gates-bg.jpg', 'gates-figure.webp']
  const pics = shelf(gl, FILES.length, i => bitmap(DIR + FILES[i], true), (im, i, t) => {
    gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  })
  const loaded = pics.take()

  return {
    loaded, take: pics.take,
    drop() { pics.drop(); if (sun) { gl.deleteFramebuffer(sun.fb); gl.deleteTexture(sun.tex); sun = null } },
    /** whether everything is ready to show; the shadow of the sun is baked once, until it is dropped: the gates do not move */
    ready(all = false) {
      if (!main && (all || job.ready())) { progs = job.done(); main = progs[1] }
      if (main && !sun) {
        const [ps, pm] = progs
        gl.activeTexture(gl.TEXTURE0); sun = shadowMap(gl, SW, SH)
        gl.bindFramebuffer(gl.FRAMEBUFFER, sun.fb); gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, SW, SH); gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.useProgram(ps.p); gl.uniformMatrix4fv(ps.u.L, false, LIGHT); gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, geo.gate, gl.UNSIGNED_INT, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.useProgram(pm.p); gl.uniformMatrix4fv(pm.u.L, false, LIGHT); gl.uniform3fv(pm.u.sun, SUN); gl.uniform1i(pm.u.sm, 0); gl.uniform1i(pm.u.ph, 1); gl.uniform1i(pm.u.her, 2)
      }
      return !!main && pics.full()
    },
    resize(w: number, h: number, dpr: number) { W = w; H = h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) },
    frame({ go, land, photo: [x, y, , h], mx, my }: GatesView) {
      if (!main) return
      const o = 1 - land
      // the scale of the photo on the screen: a wide angle during the flight, exactly the sheet of the pair at the end
      const k = Math.exp(mix(Math.log(h / PH), Math.log(Math.max(Math.max(W / PW, H / PH) * 0.78, h / PH)), o)), f = FX * k
      const cx = mix(x + h * VX / PH, W / 2, o), cy = mix(y + h * VY / PH, H * 0.47, o)
      const s = go < 0.5 ? 2 * go * go : 1 - 2 * (1 - go) * (1 - go), z = START * (1 - mix(go, s, 0.55))
      // steps: a slight sway while we walk; the gaze that follows the pointer fades towards the photo so that it lands exactly
      const eye: V3 = [mx * 0.16 * o + Math.sin(z * 0.9) * 0.03 * o, EY - my * 0.08 * o + Math.sin(z * 2.6) * 0.012 * o, z], n = 0.06, far = 60
      const PV = mul(new Float32Array([2 * f / W, 0, 0, 0, 0, 2 * f / H, 0, 0, -(cx / W * 2 - 1), -(1 - cy / H * 2), -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n), 0]),
        new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -eye[0], -eye[1], -eye[2], 1]))
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0.02, 0.02, 0.015, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.bindVertexArray(vao); gl.useProgram(main.p); gl.uniformMatrix4fv(main.u.PV, false, PV); gl.uniform3fv(main.u.eye, eye)
      gl.uniform1f(main.u.fea, 1 - sstep(0.55, 0.9, clamp(land, 0, 1)))      // the edge of the photo is dissolved in the gates, towards the sheet it becomes straight
      gl.drawElements(gl.TRIANGLES, geo.scene, gl.UNSIGNED_INT, 0)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, geo.scene * 4); gl.disable(gl.BLEND)
    },
    error: () => gl.getError(),
  }
}
export type Gates = NonNullable<ReturnType<typeof createGates>>
