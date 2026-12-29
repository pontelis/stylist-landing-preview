// Small helpers instead of a library: a program, a texture, the grid of a sheet.

export interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

/** Builds a program and finds all its uniforms by name at once. */
export function program(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link')
  const u: Program['u'] = {}
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); if (a) u[a.name] = gl.getUniformLocation(p, a.name) }
  return { p, u }
}

export type Fill = [number, number, number, number]

/** how many times texture contents changed: while the number is the same and nothing moves, the previous frame need not be redrawn (scene.ts, same) */
export const GPU = { puts: 0 }

/** A texture that can come and go: t changes, so read it right before drawing. */
export interface Tex { t: WebGLTexture; put(im: TexImageSource): void; drop(): void }

/**
 * A texture that holds a single pixel of colour fill for now. put uploads the picture when the file has arrived;
 * drop removes it from graphics memory with all its mipmaps and puts a new one-pixel texture in its place.
 */
export function texture(gl: WebGL2RenderingContext, mip: boolean, fill: Fill, aniso: EXT_texture_filter_anisotropic | null): Tex {
  const one = () => {
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(fill))
    return t
  }
  const o: Tex = {
    t: one(),
    drop() { gl.deleteTexture(o.t); o.t = one(); GPU.puts++ },
    put(im: TexImageSource) {
      GPU.puts++
      gl.bindTexture(gl.TEXTURE_2D, o.t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im)
      if (mip) gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      if (aniso && mip) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    },
  }
  return o
}

/** The grid of a sheet, cols by rows: a vertex holds only its place on the sheet (0..1), the shader does the rest. */
export function sheet(gl: WebGL2RenderingContext, cols: number, rows: number) {
  const grid = new Float32Array((cols + 1) * (rows + 1) * 2), idx = new Uint16Array(cols * rows * 6)
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { grid[k++] = i / cols; grid[k++] = j / rows }
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1
    idx.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6
  }
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
  return { vao, count: idx.length }
}

/** A texture for video frames: until there is a frame it holds one pixel, the first frame sets the size. */
export function videoTexture(gl: WebGL2RenderingContext) {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([226, 223, 216, 255]))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return t
}
