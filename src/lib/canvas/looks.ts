// One piece, different looks: the piece stays in place while everything around it changes.
//
// How it works. The piece has one noticeable point (the knot), and all five frames are aligned by it: the knot stands at one point of the screen,
// the length of the piece is always the same, and the photo around it has whatever size comes out. Each next frame first appears inside the piece,
// so to the eye the piece does not change, and then spreads outwards from its edge. For this every frame has a map: how far a point of the screen
// is from the edge of the piece (looks-edge.png). The border follows this map, so at first it repeats the silhouette.
// The photos lie on paper with their real edges. The last frame lands in the left sheet of the pair under the flight.
import { bitmap, compile, mix, shelf } from './d3gl'
import type { Program } from './gl'
import type { GatesView } from './gates'
import { clamp, sstep, LOOK } from './timeline'
import { grab, decode } from './load'
import { putText } from './at'
import { T } from './i18n'
import { LITE, LOW, PHONE, safe } from './view'
import { photo } from './mid'

/** frames in order: a width to height, k the knot on the piece, l length of the piece, all in shares of the frame; when and what are the caption lines */
const LOOKS = [
  { src: '0223', a: 0.8, k: [0.52, 0.44], l: 0.72, when: 'Look 1', what: 'what else is worn, in one line' },
  { src: '0159', a: 0.75, k: [0.52, 0.66], l: 0.33, when: 'Look 2', what: 'what else is worn, in one line' },
  { src: '0133', a: 0.5625, k: [0.56, 0.45], l: 0.60, when: 'Look 3', what: 'what else is worn, in one line' },
  { src: '0108', a: 0.5625, k: [0.57, 0.63], l: 0.46, when: 'Look 4', what: 'what else is worn, in one line' },
  { src: '0067', a: 0.75, k: [0.757, 0.552], l: 0.274, when: 'Look 5', what: 'what else is worn, in one line' },
]
const N = LOOKS.length
/** the left sheet of the pair where the last frame lands, and where this frame is on it: scale and shift in shares of the sheet */
const SHEET = photo('0062', PHONE), FIT = [1, 0, 0]
/** phone: the piece is narrower there, so the frames in memory are smaller; this many points per its length */
const FINE = LITE ? 380 : 520

const SHADER = {
  vs: 'in vec2 p;void main(){gl_Position=vec4(p,0,1);}',
  fs: `uniform sampler2D A,B,C,K;uniform vec2 S,Y;uniform vec4 Ra,Rb,Rc;uniform vec3 Q;uniform float n,M,F,pr;out vec4 o;
const vec3 bg=vec3(243.,241.,236.)/255.;
/* a photo on paper: a straight edge without jaggies */
vec3 pic(sampler2D t,vec4 R,vec2 p,vec3 under){vec2 f=(p-R.xy)/R.zw,e=min(f,1.-f)*R.zw;return mix(under,texture(t,f).rgb,clamp(min(e.x,e.y)+.5,0.,1.));}
/* how many piece lengths from a point to its edge; outside the map the way to the map is added */
float far(vec2 p){vec2 g=vec2(660.,760.),u=((p-Q.xy)/Q.z*560.+vec2(330.,230.))/g,c=clamp(u,vec2(.004),vec2(.996));float v=texture(K,vec2((n+c.x)/5.,c.y)).r;return v*v*1.04-.04+length((u-c)*g)/560.;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,S.y-gl_FragCoord.y);
 vec3 a=pic(A,Ra,p,bg),b=pic(B,Rb,p,bg);
 /* a clean border a couple of points wide: you can see that it repeats the silhouette */
 float d=far(p),w=1.2/Q.z,m=max(M*smoothstep(.012,-.012,d),F<=0.?0.:1.-smoothstep(F-w,F+w,d));
 vec3 c=mix(a,b,m);
 c=mix(c,pic(C,Rc,p,bg),pr);
 c=mix(bg,c,clamp(p.y-Y.x+.5,0.,1.)*clamp(Y.y-p.y+.5,0.,1.));
 o=vec4(c,1);}`,
}

const CSS = `
.looks-cap{position:absolute;display:flex;flex-direction:column;justify-content:flex-end}
.looks-cap .t{font-size:var(--t);font-weight:500;line-height:1.2}
.looks-cap .q{margin:.7em 0 .35em;max-width:30em}
.looks-cap ol{list-style:none;margin-top:2.6em}
.looks-cap li{color:var(--mute);padding:.32em 0;transition:color .25s}
.looks-cap li span{display:block;max-height:0;white-space:nowrap;opacity:0;transition:max-height .35s,opacity .25s}
.looks-cap li.on{color:var(--ink)}.looks-cap li.on span{max-height:1.4em;opacity:1}
.looks-cap .n{display:none}
.phone .looks-cap{justify-content:flex-start}.phone .looks-cap .q{display:none}.phone .looks-cap ol{margin-top:.35em;position:relative}
.phone .looks-cap li{position:absolute;left:0;right:0;top:0;padding:0;opacity:0;transition:opacity .25s}.phone .looks-cap li.on{opacity:1}
.phone .looks-cap li span{max-height:none;opacity:1;color:var(--mute)}
.phone .looks-cap .n{display:block;position:absolute;right:0;top:.15em}
.ov .d3 .at{visibility:inherit}
@media (max-height:620px){.looks-cap .q{display:none}.looks-cap ol{margin-top:1em}}
`

/** the caption: what the piece is, a line about it and five looks in order; the one on the screen now is dark */
function caption(box: HTMLElement) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st)
  const add = (to: HTMLElement, tag: string, cls: string, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) putText(e, T(text)); to.append(e); return e }
  const el = add(box, 'div', 'looks-cap')
  add(el, 'p', 't', 'Piece @brand')
  add(el, 'p', 'q', '“One line from the author about this piece”')
  add(el, 'p', 'm q', 'post caption')
  const ol = add(el, 'ol', ''), rows = LOOKS.map(l => { const li = add(ol, 'li', '', l.when); add(li, 'span', '', l.what); return li }), n = add(el, 'span', 'm n')
  let on = -1
  return { el, set(k: number) { if (k === on) return; on = k; rows.forEach((r, i) => r.classList.toggle('on', i === k)); n.textContent = `${k + 1} / ${N}` } }
}

/** px: how much scrolling the flight takes */
export function createLooks(cv: HTMLCanvasElement, box: HTMLElement, px: number) {
  const ctx = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!ctx) return null
  const gl = ctx, job = compile(gl, ['p'], [SHADER]), cap = caption(box)
  let main: Program | null = null, W = 1, H = 1, k = 1, lay = { top: 0, bot: 1, S: 1, x: 0, y: 0 }
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const set = (n: number, v: number) => gl.texParameteri(gl.TEXTURE_2D, n, v)
  /** pictures in order: five looks, the sheet of the pair, the edge; the second number: a picture never goes into memory wider than this, 0 means as is */
  const FILES: [string, number][] = [...LOOKS.map((l): [string, number] => [`/canvas/3d/looks-${l.src}.webp`, PHONE ? Math.round(FINE / l.l * l.a) : 0]), [SHEET, 0], ['/canvas/3d/looks-edge.png', 0]]
  const picture = async ([src, wide]: [string, number]) => {
    const b = wide ? await grab(src) : null
    return b ? decode(b, wide).catch(() => bitmap(src)) : bitmap(src)
  }
  const pics = shelf(gl, FILES.length, i => picture(FILES[i]), (im, i, t) => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im)
    set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (i > N) set(gl.TEXTURE_MIN_FILTER, gl.LINEAR); else { gl.generateMipmap(gl.TEXTURE_2D); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR) }
  }), tex = pics.tex
  const loaded = pics.take()
  /** the place of a frame on the screen when its knot is at x, y and the length of the piece is S */
  const rect = (i: number, x: number, y: number, S: number) => { const l = LOOKS[i], h = S / l.l, w = h * l.a; return [x - l.k[0] * w, y - l.k[1] * h, w, h] }

  return {
    loaded, take: pics.take, drop: pics.drop,
    ready(all = false) {
      if (!main && (all || job.ready())) { [main] = job.done(); gl.useProgram(main.p); ['A', 'B', 'C', 'K'].forEach((n, i) => gl.uniform1i(main!.u[n], i)) }
      return !!main && pics.full()
    },
    resize(w: number, h: number, dpr: number) {
      W = w; H = h; k = LITE ? Math.min(dpr, 1.5) : dpr; cv.width = Math.round(w * k); cv.height = Math.round(h * k)
      if (w < 2) return
      // the photos stand between the header and the ruler, with room for the caption on the right; on a phone the caption is under them
      const top = PHONE ? 54 : LOW ? 44 : H < 680 ? 52 : 72, bot = PHONE ? safe() - 132 : LOW ? H - 12 : H - 72, side = LOW ? 260 : 290
      // on a phone the last photo reaches the right edge of the screen, otherwise a strip of paper is left there
      const S = Math.min((bot - top) * 0.503, PHONE ? W * 0.72 : W * 0.3), x = PHONE ? Math.max(W / 2, W - 0.66 * S) : clamp(W - 80 - side - 1.103 * S, W * 0.3, W * 0.445)
      lay = { top, bot, S, x, y: bot - 0.9 * S }
      const s = cap.el.style
      if (PHONE) { s.left = s.right = 'var(--e)'; s.top = bot + 12 + 'px' }
      else { s.left = Math.round(x + 1.103 * S + 40) + 'px'; s.right = '40px'; s.top = top + 'px'; s.bottom = H - bot + 'px' }
    },
    frame({ go, land, photo: [x, y, w, h] }: GatesView) {
      if (!main) return
      // go runs from the edge of the curtain to the landing (d3.ts), and the looks change inside the pin: f is the share of the pin
      const f = (go * (px + 1.2 * H) - 0.9 * H) / px, at = clamp((f - LOOK.lead) / LOOK.step, 0, N - 1.001), i = Math.floor(at), t = clamp((at - i) * LOOK.step / LOOK.run, 0, 1)
      const j = i + 1, { top, bot, S, x: X, y: Y } = lay
      cap.set(t > 0.5 ? j : i)
      // on a large screen the grid of frames of the previous work stays on the right until the last moment, also on paper: the caption appears when the grid is gone
      cap.el.style.opacity = ((PHONE ? 1 : sstep(-0.4, -0.08, f * px / H)) * (1 - sstep(0, 0.22, land))).toFixed(3)
      // the landing: the last frame shrinks to its place on the sheet of the pair
      const last = LOOKS[N - 1], S1 = Math.exp(mix(Math.log(S), Math.log(FIT[0] * h * last.l), land))
      const X1 = mix(X, x + (FIT[1] + FIT[0] * last.k[0]) * w, land), Y1 = mix(Y, y + (FIT[2] + FIT[0] * last.k[1]) * h, land)
      const a = rect(i, X, Y, S), b = land > 0 ? rect(N - 1, X1, Y1, S1) : rect(j, X, Y, S)
      // the border reaches the farthest corner of both photos exactly at the end of the change
      const L = Math.max(0, Math.min(a[0], b[0])), R = Math.min(W, Math.max(a[0] + a[2], b[0] + b[2])), U = Math.max(top, Math.min(a[1], b[1])), D = Math.min(bot, Math.max(a[1] + a[3], b[1] + b[3]))
      const away = Math.hypot(Math.max(X - L, R - X), Math.max(Y - U, D - Y)) / S, r = clamp((t - 0.2) / 0.8, 0, 1)
      gl.viewport(0, 0, cv.width, cv.height); gl.bindVertexArray(vao); gl.useProgram(main.p); const u = main.u
      ;[tex[i], tex[land > 0 ? N - 1 : j], tex[N], tex[N + 1]].forEach((q, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, q) })
      const four = (n: WebGLUniformLocation | null, q: number[]) => gl.uniform4f(n, q[0] * k, q[1] * k, q[2] * k, q[3] * k)
      gl.uniform2f(u.S, cv.width, cv.height); gl.uniform2f(u.Y, mix(top, Math.min(top, y), land) * k, mix(bot, Math.max(bot, y + h), land) * k)
      four(u.Ra, a); four(u.Rb, b); four(u.Rc, [b[0] - FIT[1] / FIT[0] * b[2], b[1] - FIT[2] / FIT[0] * b[3], b[2] / FIT[0], b[3] / FIT[0]])
      gl.uniform3f(u.Q, X * k, Y * k, S * k); gl.uniform1f(u.n, j)
      gl.uniform1f(u.M, land > 0 ? 1 : sstep(0, 0.34, t)); gl.uniform1f(u.F, land > 0 ? 9 : r <= 0 ? 0 : 0.02 + (away + 0.15) * r ** 1.5)
      gl.uniform1f(u.pr, land > 0.5 ? 1 : 0)      // the pose changes at once, as in stop-motion clips: the wall in both frames matches
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    error: () => gl.getError(),
  }
}
