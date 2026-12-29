// A circle of light: a dark studio, a circle of light comes on behind the head, then the light reaches the figure, and the frame takes its place in the spread.
// It suits a shoot that rests on the silhouette alone from afar and on the material up close.
//
// How it works. The photo is taken apart into two layers: the figure with its own transparency and an empty wall, where the light under the figure
// has been filled in again. The figure stands closer than the wall, so on the way in the circle behind it moves slower, as in a real dolly shot. Everything is computed in one
// full-screen shader: the circle on the wall is a mask with a radius and an edge, and the light on the figure goes from left to right and catches the highlights first,
// because every point has its own threshold, by its brightness in the photo. At the end the photo itself replaces the layers.
import { bitmap, compile, mix, shelf } from './d3gl'
import type { Program } from './gl'
import type { GatesView } from './gates'
import { clamp, sstep } from './timeline'
import { LITE, TOUCH } from './view'

/** where the top of the head, the feet and the middle of the figure are in the photo, in shares of the frame */
const HEAD = 0.092, FEET = 0.962, MID = 0.508, ASPECT = 1080 / 1438
/** how much farther than the figure the wall is, in shares of the distance from the camera to the figure in the photo */
const BACK = 0.35

const SHADER = {
  vs: 'in vec2 p;void main(){gl_Position=vec4(p,0,1);}',
  fs: `uniform sampler2D fg,bg,ph;uniform vec2 S;uniform vec4 R,L;uniform vec3 D,E;uniform float K,X,pr,fea,dim;out vec4 o;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
vec3 li(vec3 c){return pow(c,vec3(2.2));}
/* the wall and the floor beyond the edges of the photo: on the left the band of light on the floor gradually ends, below the frame the floor goes into the dark */
vec3 wall(vec2 w){vec3 a=texture(bg,vec2(w.x,min(w.y,.99))).rgb,b=texture(bg,vec2(.985,min(w.y,.99))).rgb;
 return li(mix(a,b,smoothstep(0.,-.85,w.x)))*mix(1.,.30,smoothstep(1.,1.6,w.y))*mix(1.,.42,smoothstep(.45,2.1,abs(w.x-.5)));}
void main(){
 vec2 p=vec2(gl_FragCoord.x,S.y-gl_FragCoord.y),f=(p-R.xy)/R.zw;
 float s=smoothstep(.72,.95,f.y);vec2 A=vec2(.508,.42),w=A+(f-A)/mix(K,1.,s)+E.xy*(1.-s);
 float r=length((w-vec2(.532,.176))*vec2(.751,1.)),disc=1.-smoothstep(D.x-D.y,D.x+D.y,r),on=D.z;
 vec3 c=wall(w)*(disc+exp(-max(r-D.x,0.)*8.)*.05)*on;
 vec2 g=f*vec2(1080.,1438.)/1.7;c*=1.+(ns(g)-ns(g+vec2(.7,.9)))*.21;
 vec4 t=texture(fg,f);t.rgb/=max(t.a,.004);float l=max(t.r,max(t.g,t.b));
 /* light over the figure: the border X goes from left to right, bright places (highlights) catch it earlier */
 float k=1.-smoothstep(X-.13,X+.05,f.x-.14*sqrt(l)),gl=exp(-pow((f.x-X)/.075,2.))*smoothstep(.10,.55,l);
 vec2 q=(f-L.xy)/vec2(.17,.20);k*=mix(1.,.72+.85*exp(-dot(q,q)),L.z);
 c=mix(c,li(t.rgb)*(k+gl*1.6),t.a);
 c+=vec3(.80,.92,.84)*exp(-r*r*16.)*.022*on*(1.-fea)*(1.-.8*t.a);
 vec2 e=min(f,1.-f);float on1=step(0.,min(e.x,e.y))*mix(smoothstep(0.,.10,e.x)*smoothstep(0.,.08,e.y),1.,fea);
 c=mix(c,li(texture(ph,f).rgb),pr*on1);
 c=pow(max(c,0.),vec3(.4545));
 /* the same shadow under the header and the bottom line as in large works (shaders.ts, uDim) */
 float y=gl_FragCoord.y/S.y,a1=smoothstep(.80,1.,y),b1=smoothstep(.34,0.,y);c*=1.-dim*(.4*a1*a1+.42*b1*b1);
 c+=(h1(gl_FragCoord.xy)-.5)*mix(.030,0.,fea);
 o=vec4(c,1);}`,
}

export function createSpot(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!ctx) return null
  const gl = ctx, job = compile(gl, ['p'], [SHADER])
  let main: Program | null = null, W = 1, H = 1, k = 1
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const set = (n: number, v: number) => gl.texParameteri(gl.TEXTURE_2D, n, v)
  const FILES = ['3d/circle-figure.webp', '3d/circle-bg.jpg', 'img/0119.webp']
  // the colour of the figure is multiplied by alpha: the edge does not darken when it is made smaller
  const pics = shelf(gl, FILES.length, i => bitmap('/canvas/' + FILES[i], i === 0), (im, unit, t) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, unit === 0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D)
    set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  })
  const loaded = pics.take()

  return {
    loaded, take: pics.take, drop: pics.drop,
    ready(all = false) {
      if (!main && (all || job.ready())) { [main] = job.done(); gl.useProgram(main.p); ['fg', 'bg', 'ph'].forEach((n, i) => gl.uniform1i(main!.u[n], i)) }
      return !!main && pics.full()
    },
    resize(w: number, h: number, dpr: number) { W = w; H = h; k = LITE ? Math.min(dpr, 1.5) : dpr; cv.width = Math.round(w * k); cv.height = Math.round(h * k) },
    frame({ go, land, photo: [x, y, w, h], mx, my }: GatesView) {
      if (!main) return
      // the approach: from a wide shot with the whole figure to the waist; on a phone the elbows do not let it come closer
      const d = clamp((go - 0.2) / 0.66, 0, 1), t = d * d * (3 - 2 * d), h0 = H * 0.6, h1 = Math.min(H * 1.55, W * 2.6), far = Math.exp(mix(Math.log(h0), Math.log(h1), t))
      const head = mix(H * 0.8 - (FEET - HEAD) * h0, H * 0.13, t)
      // the landing: the same point of the head goes to its place in the spread (on a phone, in the sheet of the pair)
      const ph = Math.exp(mix(Math.log(far), Math.log(h), land)), pw = ph * ASPECT, o = 1 - land      // the width follows from the height: the sheet itself on the rail may still be a strip at this time
      const cx = mix(W / 2, x + w / 2 + (MID - 0.5) * h * ASPECT, land), hy = mix(head, y + h * HEAD, land)
      const wall = (1 + BACK) / (1 + BACK * ph / mix(h1, h, land))      // the wall is farther than the figure: from afar the circle behind it is larger
      const lit = sstep(0.24, 0.35, go), open = sstep(0.42, 0.72, go)
      gl.viewport(0, 0, cv.width, cv.height); gl.bindVertexArray(vao); gl.useProgram(main.p); const u = main.u
      gl.uniform2f(u.S, cv.width, cv.height)
      gl.uniform4f(u.R, (cx - pw * MID + mx * 7 * o) * k, (hy - ph * HEAD + my * 4 * o) * k, pw * k, ph * k)
      gl.uniform1f(u.K, wall); gl.uniform3f(u.E, mx * 0.012 * o, my * 0.006 * o, 0)
      gl.uniform3f(u.D, mix(0.135 * (0.35 + 0.65 * lit), 2.6, open ** 1.7), mix(0.007, 1.1, open), lit)
      gl.uniform1f(u.X, mix(0.08, 1.12, sstep(0.52, 0.82, go)))
      gl.uniform4f(u.L, MID + mx * 0.3, 0.36 + my * 0.28, TOUCH ? 0 : sstep(0.74, 0.86, go) * o, 0)
      gl.uniform1f(u.dim, open); gl.uniform1f(u.pr, sstep(0, 0.6, land)); gl.uniform1f(u.fea, sstep(0.35, 1, land))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    error: () => gl.getError(),
  }
}
