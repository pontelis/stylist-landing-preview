// Helpers for a 3D stop (gates.ts): matrices, seeded random numbers, building shaders without a stutter.
// It has its own canvas and its own WebGL context: the canvas scene (scene.ts) knows nothing about them.
import type { Program } from './gl'
import { grab } from './load'

export type V3 = [number, number, number]
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const norm = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }

/** seeded random numbers: the model is the same on every load */
export function random(seed: number) {
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  return { next, range: (a: number, b: number) => a + (b - a) * next() }
}

/** product of 4×4 matrices by columns, the way WebGL expects them */
export function mul(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s }
  return o
}
/** inverse of a 4×4 matrix, Gauss method */
export function invert(m: Float32Array) {
  const a = [0, 1, 2, 3].map(r => [...[0, 1, 2, 3].map(c => m[c * 4 + r]), ...[0, 1, 2, 3].map(c => +(c === r))])
  for (let i = 0; i < 4; i++) {
    let p = i
    for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r
    ;[a[i], a[p]] = [a[p], a[i]]
    const d = a[i][i]; a[i] = a[i].map(x => x / d)
    for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((x, k) => x - f * a[i][k]) }
  }
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r][c + 4]
  return o
}

export interface Source { vs: string; fs: string }
const HEAD = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n'

/**
 * Builds the programs without stopping the page: the graphics card compiles them on its own, and ready() asks every frame whether it is done.
 * attrs are attribute names by number, the same for all programs.
 */
export function compile(gl: WebGL2RenderingContext, attrs: string[], src: Source[]) {
  const ext = gl.getExtension('KHR_parallel_shader_compile')
  const jobs = src.map(({ vs, fs }) => {
    const p = gl.createProgram()!, sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, text]) => {
      const s = gl.createShader(type as number)!
      gl.shaderSource(s, HEAD + text); gl.compileShader(s); gl.attachShader(p, s); return s
    })
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a))
    gl.linkProgram(p); return { p, sh }
  })
  return {
    ready: () => !ext || jobs.every(j => gl.getProgramParameter(j.p, ext.COMPLETION_STATUS_KHR)),
    /** finished programs with all uniforms by name (arrays without [0]) */
    done: (): Program[] => jobs.map(({ p, sh }) => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getProgramInfoLog(p), ...sh.map(s => gl.getShaderInfoLog(s))].join('\n'))
      const u: Program['u'] = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!.name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a) }
      return { p, u }
    }),
  }
}

/** a picture for a texture, decoded away from the page: uploading it to the graphics card then costs almost nothing and the scroll does not stutter. pre: colour multiplied by alpha */
export async function bitmap(src: string, pre = false): Promise<TexImageSource> {
  const b = await grab(src)
  if (b && typeof createImageBitmap === 'function') try {
    return await createImageBitmap(b, { premultiplyAlpha: pre ? 'premultiply' : 'none' })
  } catch { /* an old Safari does not know the options: use an ordinary picture */ }
  const im = new Image(); im.src = src; await im.decode(); return im
}
/**
 * Flight pictures in graphics memory, n of them: take loads them all, drop lets them go. A phone does not need far flights in memory (d3.ts).
 * put places the arrived picture i into a new texture t. Dropped while it was on its way: it is no longer needed
 */
export function shelf(gl: WebGL2RenderingContext, n: number, get: (i: number) => Promise<TexImageSource>, put: (im: TexImageSource, i: number, t: WebGLTexture) => void) {
  const tex: WebGLTexture[] = []
  let turn = 0, got = 0
  return {
    tex, full: () => got === n,
    take() {
      const mine = ++turn; got = 0
      return Promise.all(Array.from({ length: n }, async (_, i) => {
        const im = await get(i)
        if (mine === turn) { put(im, i, tex[i] = gl.createTexture()!); got++ }
        if ('close' in im) im.close()
      })).then(() => {}, () => {})
    },
    drop() { turn++; got = 0; for (const t of tex) gl.deleteTexture(t ?? null); tex.length = 0 },
  }
}
/** lets the page draw a frame if more than ms have passed since mark t0: a long computation is cut into pieces */
export const breathe = async (t0: number, ms = 4) => { if (performance.now() - t0 < ms) return t0; await new Promise(r => setTimeout(r)); return performance.now() }

/** a shadow map w by h and the buffer it is drawn into */
export function shadowMap(gl: WebGL2RenderingContext, w: number, h: number) {
  const tex = gl.createTexture()!, fb = gl.createFramebuffer()!
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0)
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { tex, fb }
}
