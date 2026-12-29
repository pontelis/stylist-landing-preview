// The start screen: while the site is loading, the whole screen is covered with beads; then they gather into a cape,
// a portrait appears in the cape, with a short introduction next to it. Scrolling leads to the first screen of the canvas.
//
// How it works. There are exactly as many beads as in the cape of the picture: not one to spare. Every bead has two places.
// The first is on the screen: a scatter of circles of different sizes computed ahead of time (start.bin), it stretches
// to any window. The second is in the cape: a point of the picture and its thread. A large bead is one of 24 pearls
// (pearls.webp); in flight it shrinks to its size in the cape and turns into the pixels of the picture in its place.
// Once a bead has arrived, the picture itself draws it, by the map map.webp: R where the cape is, G when the bead of this
// place arrived, B the order in which the portrait then appears.
//
// Then the picture comes to life: the portrait (she.webp) is the first frame of the video, so the change is not noticeable. In she.mp4 the figure is cut out of the background
// in every frame: the upper half of the frame is colour, the lower half transparency (transparent video works this way in Safari too).
//
// The page: this screen lies before stop 0 (story.ts, START_ZONE) and goes up together with the scroll.
// While the site is loading, the page cannot be scrolled.
// There are as many beads on the screen as percent loaded: 0 is empty paper, 100% is a screen full of beads. The percent is counted
// from the bytes of the cape, the portrait and the photos of the first screen (percent). Once the screen is full, the beads gather into the cape; the page opens together with the name and “Scroll”.
// A held page has the class start-hold (canvas.css): no scrollbar, no wheel, no keys, no finger.
import { compile } from './d3gl'
import type { Program } from './gl'
import { GATE, grab, read } from './load'
import { sstep } from './timeline'
import { PIN } from './pin'
import { PHONE, TOUCH, vh, dots, playVideo } from './view'

const DIR = '/canvas/start/'
/** seconds. fill: how long the screen takes to fill if everything has already loaded; drop: how long one bead falls; full: how long the full screen lies still. The rest is from the start of the assembly: build how long arrivals are spread over,
 *  fly the longest flight, she [start, length] of the portrait appearing, text when the name rises */
export const TIME = { fill: 0.5, drop: 0.46, full: 0.08, build: 1.55, fly: 1.15, she: [2.35, 1.15], text: 2.75 }
const DONE = TIME.she[0] + TIME.she[1]
/** seconds, so that a bad network does not hold the page forever. photos: do not wait longer than this for the photos of the first screen, the cape gathers without them;
 *  all: even the beads have not arrived, the page opens as it is */
const LATE = { photos: 8, all: 15 }
/** ms. Trackpad inertia lasts longer than the gesture: a swing that began on a held screen does not move the page after it opens either.
 *  A pause of gap tells a new gesture from an old one; inertia is muted no longer than max, after that the person really is scrolling */
const COAST = { gap: 140, max: 900 }
/** scrolling ahead of time: the assembly plays to its end this many times faster */
const HURRY = 2.4
/** the queue in which the beads appear on the screen is divided into this many pieces */
const CUTS = 32
/** approximate weight of our own files, KB: it is their part in the loading percent */
const KB = { 'cape.webp': 62, 'map.webp': 160, 'she.webp': 140 }
/** the cape frame, pixels */
const FW = 496, FH = 660
/** the video frame: it is wider, the cape begins at X0 in it */
const VW = 720, VH = 640, X0 = 112
/** how many seconds the photo takes to change into the first frame of the video; the video itself stands still meanwhile */
const MELT = 0.3
/** no more pixels than this in the canvas: on a 5K screen the beads do not need full retina */
const MAX_PX = 6.5e6

/** the photo: the cape bead by bead, then the portrait */
const PHOTO = {
  vs: `in vec2 a; uniform vec4 R; uniform vec2 V; out vec2 v;
void main(){ v=a*1.12-.06; vec2 p=R.xy+v*R.zw; gl_Position=vec4(p.x/V.x*2.-1.,1.-p.y/V.y*2.,0,1); }`,
  fs: `uniform sampler2D C,M,H; uniform vec2 T; in vec2 v; out vec4 o;
void main(){
  vec2 e=step(vec2(0),v)*step(v,vec2(1)); float on=e.x*e.y;
  vec3 m=texture(M,v).rgb*on, sm=textureLod(M,v-vec2(.012,.016),4.).rgb; vec4 h=texture(H,v)*on;
  float cape=m.r*smoothstep(0.,.015,T.x-m.g), sh=sm.r*smoothstep(0.,.12,T.x-sm.g)*on;
  float room=smoothstep(m.b,m.b+.16,T.y*.86), A=mix(cape,h.a,room);
  vec3 c=mix(texture(C,v).rgb,h.rgb,room*step(.004,h.a));
  o=vec4(c*A,A+.2*sh*(1.-T.y)*(1.-A)); }`,
}
/** the beads. A: place in the cape, radius, arrival order; W: two points of its thread; P: place in the scatter, radius, pearl number; X: flight distance and random numbers */
const BEADS = {
  vs: `in vec2 a; in vec4 A,W,P,X; in float N; uniform vec4 R; uniform vec2 V; uniform vec4 T; uniform vec3 M; uniform float Q[${CUTS + 1}]; out vec2 vC,vP,vA; out vec4 vS;
void main(){
  vec4 p=A*2.-.5, w=W*2.-.5; float S=${PHONE ? 'max(V.y/1.7,V.x)' : 'max(V.x/1.7,V.y)'}, rw=P.z*.1*S, rc=p.z*R.z;
  vec2 c=R.xy+p.xy*R.zw, c1=R.xy+w.xy*R.zw, q0=V*.5+(P.${PHONE ? 'yx' : 'xy'}*2.-1.)*S;
  float fly=T.z*(.55+.45*clamp(X.x*1.6,0.,1.)), dep=p.w*T.y+T.z-fly, k=clamp((T.x-dep)/fly,0.,1.);
  float e=mix(k*k*(3.-2.*k),1.-pow(1.-k,3.),.3*k), b=1.-e;
  // the scatter: beads pour from above, the lower ones land first; N the place in this queue, Q when the queue reached it; the pointer parts them
  float o=N*${CUTS}., i=clamp(floor(o),0.,${CUTS - 1}.), g=clamp((T.w-mix(Q[int(i)],Q[int(i)+1],o-i))/${TIME.drop},0.,1.), gi=1.-g; q0.y-=gi*gi*gi*S*(.5+.3*X.z);
  vec2 dm=q0-M.xy; float lm=length(dm)+1e-3; q0+=dm/lm*M.z*S*.055*exp(-lm*lm/(S*S*.013));
  // the flight: a little up from the place, then along its thread
  vec2 p1=q0+vec2((X.z-.5)*.24,-.05-.16*X.y)*S, p2=c+(c1-c)*2.2, q=q0*b*b*b+p1*3.*b*b*e+p2*3.*b*e*e+c*e*e*e;
  float up=sin(3.14159*min(1.,e*1.35))*step(.0001,k), r=mix(rw*(1.+.3*up),rc,smoothstep(.12,.96,e));
  r*=step(T.x,dep+fly+.03)*smoothstep(0.,.12,g);
  vec2 d=(a-.5)*2.*(1.55+.65*up); q+=d*r; gl_Position=vec4(q.x/V.x*2.-1.,1.-q.y/V.y*2.,0,1);
  float id=floor(P.w*32.); vC=d; vA=(vec2(mod(id,8.),floor(id/8.))+.5)/vec2(8.,3.); vP=p.xy+d*p.z*vec2(1.,R.z/R.w);
  vS=vec4(smoothstep(.62,.98,e),up,r,1.-smoothstep(.5,1.,e)*.75); }`,
  fs: `uniform sampler2D C,B; uniform float D; in vec2 vC,vP,vA; in vec4 vS; out vec4 o;
void main(){
  float l=length(vC), px=1.2/(vS.z*D), a=1.-smoothstep(1.-px,1.+px*.2,l);
  // the shadow on the neighbours and on the paper: dense and close for a lying bead, soft and farther for a flying one
  float ls=length(vC-vec2(.09,.15)*(1.+vS.y*2.2)), s=(1.-smoothstep(.72-.4*vS.y,1.34+.22*vS.y,ls))*.8*vS.w*(1.-.62*vS.y);
  vec3 big=texture(B,vA+clamp(vC,-1.,1.)*.47/vec2(8.,3.)).rgb*mix(1.,.8,smoothstep(.72,1.02,length(vC+vec2(.1,.16))));
  vec3 c=mix(big,texture(C,vP).rgb,vS.x); o=vec4(c*a+vec3(.20,.175,.145)*s*(1.-a),a+s*(1.-a)); }`,
}

/** the video: colour and transparency from the two halves of the frame, Catmull-Rom upscaling so that the beads are not blurred; K from the photo (0) to the video (1) */
const FILM = {
  vs: `in vec2 a; uniform vec4 R; uniform vec2 V; out vec2 v;
void main(){ v=a; vec2 p=R.xy+a*R.zw; gl_Position=vec4(p.x/V.x*2.-1.,1.-p.y/V.y*2.,0,1); }`,
  fs: `uniform sampler2D F,H; uniform float K; in vec2 v; out vec4 o; const vec2 Z=vec2(${VW}.,${VH}.);
vec3 S(vec2 p,float y){ p=clamp(p,vec2(.5),Z-.5); return textureLod(F,vec2(p.x,p.y+y)/vec2(Z.x,Z.y*2.),0.).rgb; }
vec3 cr(vec2 p,float y){
  vec2 c=floor(p-.5)+.5, f=p-c, w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2, q=c+w2/w, e=c-1., g=c+2.;
  return (S(vec2(e.x,e.y),y)*w0.x+S(vec2(q.x,e.y),y)*w.x+S(vec2(g.x,e.y),y)*w3.x)*w0.y
        +(S(vec2(e.x,q.y),y)*w0.x+S(vec2(q.x,q.y),y)*w.x+S(vec2(g.x,q.y),y)*w3.x)*w.y
        +(S(vec2(e.x,g.y),y)*w0.x+S(vec2(q.x,g.y),y)*w.x+S(vec2(g.x,g.y),y)*w3.x)*w3.y; }
void main(){
  vec4 a=vec4(0), b=vec4(0);
  if(K<1.){ vec2 u=(v*Z-vec2(${X0}.,0))/vec2(${FW}.,${FH}.), e=step(vec2(0),u)*step(u,vec2(1)); a=texture(H,u)*e.x*e.y; a.rgb*=a.a; }
  if(K>0.){ b.a=clamp((cr(v*Z,Z.y).g-.03)/.94,0.,1.); b.rgb=clamp(cr(v*Z,0.),0.,1.)*b.a; }
  o=mix(a,b,K); }`,
}

/** calm: without motion, the finished screen at once; skip: the page was not opened from the start, there is nobody to show the assembly to; ready: photos of the first screen of the canvas, how many KB have arrived and how many there are */
export function createStart(o: { calm: boolean; skip: boolean; ready: () => { got: number; all: number } }) {
  // skip: the canvas is drawn rarely, and the check mode (?qa) takes its picture between frames
  const GL: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: o.skip }
  const root = document.documentElement, box = document.getElementById('start') as HTMLElement
  const cv = box.querySelector('canvas') as HTMLCanvasElement, img = box.querySelector('img') as HTMLImageElement
  root.classList.add('start-on')
  let W = 1, H = 1, R = [0, 0, 1, 1], dpr = 1
  let gl: WebGL2RenderingContext | null = null, progs: Program[] = [], tex: WebGLTexture[] = [], vao: WebGLVertexArrayObject | null = null, n = 0
  /** pour: how many seconds the beads have been pouring, −1 their files are not here yet; t: the second of the assembly; rest: whether the other files have arrived */
  let pour = -1, t = 0, rest = false, over = false, fixed = false, top = true, inSight = true
  /** front: what share of the beads is already on the screen (or falling), it follows the loading percent. Q: at which second (pour) the queue reached place j/CUTS;
   *  for those it has not reached, the time moves forward together with the clock: a fall that has begun does not freeze, only those not seen yet wait */
  let front = 0, places: Float32Array | null = null, order: WebGLBuffer | null = null
  const Q = new Float32Array(CUTS + 1), plan = () => { for (let j = 0; j <= CUTS; j++) if (j / CUTS >= front) Q[j] = pour + (j / CUTS - front) * TIME.fill }
  /** shares of our own files, from 0 to 1 */
  const part: Record<string, number> = {}
  /** the loading percent, from 0 to 1; one only when everything really is here */
  const percent = () => {
    let { got, all } = o.ready()
    for (const [f, kb] of Object.entries(KB)) { all += kb; got += kb * (rest ? 1 : 0.98 * (part[f] ?? 0)) }
    return got / all
  }
  /** The queue of beads: from the bottom up, with a slightly ragged edge. Only those visible in this window count, so half of the loading is half of the beads on the screen */
  function queue() {
    if (!gl || !places || !order) return
    const S = PHONE ? Math.max(H / 1.7, W) : Math.max(W / 1.7, H), at = new Float32Array(n), up = new Float32Array(n), seen: number[] = []
    for (let i = 0; i < n; i++) {
      const a = places[i * 3] * 2 - 1, b = places[i * 3 + 1] * 2 - 1, x = (PHONE ? b : a) * S, y = (PHONE ? a : b) * S
      up[i] = 0.5 - y / H + places[i * 3 + 2] * 0.12
      if (Math.abs(x) < W / 2 && Math.abs(y) < H / 2) seen.push(up[i])
    }
    seen.sort((a, b) => a - b)
    // an invisible bead has the same place as the visible ones next to it
    for (let i = 0; i < n; i++) { let l = 0, r = seen.length; while (l < r) { const c = (l + r) >> 1; if (seen[c] < up[i]) l = c + 1; else r = c } at[i] = l / Math.max(1, seen.length) }
    gl.bindBuffer(gl.ARRAY_BUFFER, order); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW)
  }
  let mx = 0, my = 0, mz = 0, tx = 0, ty = 0, moved = 0
  /** the video: the clip itself, its texture, whether it holds a frame, whether a new one has come, how far it has replaced the photo; told: when the browser last reported a new frame, seen: which second of the clip is in the texture */
  let film: HTMLVideoElement | null = null, ft: WebGLTexture | null = null, shot = false, fresh = true, melt = 0, waking = false, told = 0, seen = 0

  const blob = async (f: string) => { const r = await fetch(DIR + f, { priority: 'high' } as RequestInit); if (!r.ok) throw new Error(f); return read(r, x => { part[f] = x }) }
  const picture = (b: Blob) => {
    img.src = URL.createObjectURL(b)
    return img.decode().catch(() => {})
  }
  async function texture(i: number, b: Blob | Promise<Blob>) {
    const im = await createImageBitmap(await b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    if (!gl) return
    const x = tex[i] = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); im.close()
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  /** the page is held; age: how many seconds it has been open; opened: when it stopped being held, ms */
  let held = false, age = 0, opened = 0, wheeled = -Infinity
  /** there is no canvas, an ordinary page (#plain) is on the screen: no reason to hold it */
  const plain = () => document.body.classList.contains('nogl')
  const onWheel = (e: WheelEvent) => {
    const now = performance.now(), coast = now - wheeled < COAST.gap && now - opened < COAST.max
    if (!held && !coast || plain()) return removeEventListener('wheel', onWheel, true)
    wheeled = now
    if (!e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation() }      // with ctrl it is a pinch, it changes the scale and not the place
  }
  /** an iPhone scrolls a page with overflow:hidden too, so the finger is stopped separately; two fingers can still zoom in */
  const onTouch = (e: TouchEvent) => { if (e.touches.length < 2 && e.cancelable && !plain()) e.preventDefault() }
  function hold() {
    held = GATE.shut = true; root.classList.add('start-hold')
    addEventListener('wheel', onWheel, { capture: true, passive: false }); addEventListener('touchmove', onTouch, { capture: true, passive: false })
  }
  function open() {
    GATE.shut = false
    if (!held) return
    held = false; opened = performance.now(); root.classList.remove('start-hold'); removeEventListener('touchmove', onTouch, true)
  }

  /** the name and “Scroll” are on the screen: from this moment the page scrolls */
  const say = () => { root.classList.add('start-said'); open() }
  /** the assembly is over. Without a graphics card or without motion an ordinary picture stays in place of the canvas */
  function finish() {
    if (over) return
    over = true; say(); t = Math.max(t, DONE)
    if (!rest || !gl) return void box.classList.add('done')
    for (const i of [0, 1, 3]) gl.deleteTexture(tex[i])      // the cape and the beads are no longer needed, the portrait stays
    tex = [, , tex[2]] as WebGLTexture[]; wake(); paint()
  }
  /** the finished screen without the assembly: the picture travels only when the page is near it */
  let still = () => { still = () => {}; void grab(DIR + 'she.webp').then(async b => { if (!b) return; await picture(b); if (!o.calm) { await revive(b); wake() } }).catch(() => {}) }
  /** the page was not opened from the top, and then the person came back to the start screen: there was no assembly, but the video is needed */
  async function revive(b: Blob) {
    gl = cv.getContext('webgl2', GL) as WebGL2RenderingContext | null; if (!gl) return
    layout()
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const job = compile(gl, ['a'], [FILM]); await texture(2, b)
    while (!job.ready()) await new Promise(r => setTimeout(r, 30))
    if (fixed) return
    progs = [, , job.done()[0]] as Program[]; vao = quad(gl)
  }
  const quad = (g: WebGL2RenderingContext) => {
    const x = g.createVertexArray()!; g.bindVertexArray(x); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
    return x
  }
  /** the clip starts travelling when everything else is here and the start screen is visible: someone who came by a link to a work may never get to it */
  function wake() {
    if (film || o.calm || !gl || !top) return
    const v = film = document.createElement('video'); told = performance.now(); v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.preload = 'auto'; v.src = DIR + 'she.mp4'
    if ('requestVideoFrameCallback' in v) { fresh = false; const next = () => { fresh = true; told = performance.now(); v.requestVideoFrameCallback(next) }; v.requestVideoFrameCallback(next) }
    v.addEventListener('loadeddata', () => { fresh = true })
  }
  /** a video step: the first frame appears in place of the photo, then the clip plays. Once the screen is left, it pauses */
  function roll(on: boolean, dt: number) {
    if (on) wake()
    if (!film || !gl) return
    if (!on) { if (!film.paused) film.pause(); waking = false; return }
    // an iPhone does not load the frames of a clip until it is started (its preload is always metadata), and in power saving it does not let it start either.
    // So on a phone the clip has to move first, and until then the photo stands
    if (TOUCH && !shot && !film.currentTime) { if (film.paused && !waking && (film.readyState || performance.now() - told > 1500)) { waking = true; playVideo(film) } return }
    if (film.readyState < 2) return
    // and a phone may be silent about new frames: then they are seen by the time of the clip
    if (TOUCH && !fresh && performance.now() - told > 200 && Math.abs(film.currentTime - seen) > 0.03) fresh = true
    if (!shot || (!film.paused && fresh)) {
      const g = gl
      if (!ft) { ft = g.createTexture(); g.bindTexture(g.TEXTURE_2D, ft); for (const [k, x] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, x) }
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, ft); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, film)
      shot = true; seen = film.currentTime; if ('requestVideoFrameCallback' in film) fresh = false
      paint()
    }
    if (melt < 1) { melt = Math.min(1, melt + dt / MELT); paint() }
    else if (film.paused && !waking) { waking = true; playVideo(film) }
  }
  /** the whole portrait: the photo, the video or the change between them */
  function paint() {
    const p = progs[2]; if (!gl || !p || !tex[2]) return
    const g = gl; g.viewport(0, 0, cv.width, cv.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.disable(g.BLEND); g.bindVertexArray(vao)
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tex[2]); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, shot ? ft : tex[2])
    g.useProgram(p.p); g.uniform2f(p.u.V, W, H); g.uniform4f(p.u.R, R[0] - X0 / FW * R[2], R[1], VW / FW * R[2], VH / FH * R[3])
    g.uniform1i(p.u.F, 0); g.uniform1i(p.u.H, 1); g.uniform1f(p.u.K, shot ? sstep(0, 1, melt) : 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
    box.classList.remove('done')
  }

  async function load() {
    gl = cv.getContext('webgl2', GL) as WebGL2RenderingContext | null
    if (!gl) return void (still(), finish())
    const g = gl, job = compile(g, ['a', 'A', 'W', 'P', 'X', 'N'], [PHOTO, BEADS, FILM])
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    try {
      // first the scatter (54 KB), then the photo of the cape, the map and the portrait
      const late = [blob('cape.webp'), blob('map.webp'), blob('she.webp')], bin = await (await blob('start.bin')).arrayBuffer()
      late.forEach(p => p.catch(() => {}))
      await texture(3, blob('pearls.webp'))
      while (!job.ready()) await new Promise(r => setTimeout(r, 8))
      progs = job.done(); n = bin.byteLength / 32
      vao = quad(g)
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, bin, g.STATIC_DRAW)
      for (let i = 1; i < 5; i++) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.UNSIGNED_SHORT, true, 32, (i - 1) * 8); g.vertexAttribDivisor(i, 1) }
      const u = new Uint16Array(bin); places = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { places[i * 3] = u[i * 16 + 8] / 65535; places[i * 3 + 1] = u[i * 16 + 9] / 65535; places[i * 3 + 2] = u[i * 16 + 13] / 65535 }
      order = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, order); g.enableVertexAttribArray(5); g.vertexAttribPointer(5, 1, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(5, 1); queue()
      pour = 0; plan()
      await Promise.all([texture(0, late[0]), texture(1, late[1]), texture(2, late[2]), late[2].then(picture)])
      rest = true; if (!GATE.shut) wake()
    } catch (e) { console.warn('start screen: the assembly did not load, showing the finished one', e); still(); finish() }
  }

  function draw() {
    if (!gl || pour < 0) return
    const g = gl, she = sstep(TIME.she[0], DONE, t), S = progs[0], B = progs[1]
    g.viewport(0, 0, cv.width, cv.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT)
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.bindVertexArray(vao)
    tex.forEach((x, i) => { if (x) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x) } })
    if (rest && t > 0) {
      g.useProgram(S.p); g.uniform4fv(S.u.R, R); g.uniform2f(S.u.V, W, H); g.uniform2f(S.u.T, (t - TIME.fly) / TIME.build, she)
      g.uniform1i(S.u.C, 0); g.uniform1i(S.u.M, 1); g.uniform1i(S.u.H, 2); g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
    }
    if (t < TIME.build + TIME.fly + 0.1) {
      g.useProgram(B.p); g.uniform4fv(B.u.R, R); g.uniform2f(B.u.V, W, H); g.uniform1i(B.u.C, rest ? 0 : 3); g.uniform1i(B.u.B, 3); g.uniform1f(B.u.D, dpr); g.uniform1fv(B.u.Q, Q)
      g.uniform4f(B.u.T, t, TIME.build, TIME.fly, pour); g.uniform3f(B.u.M, mx, my, mz); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n)
    }
  }

  function layout() {
    W = innerWidth; H = vh()
    // the portrait stands on the bottom edge on the left; in a narrow window it is smaller so that the name fits on the right (#hello in canvas.css)
    const say = document.getElementById('hello')!
    const h = PHONE ? Math.min((H - say.offsetTop - say.offsetHeight) / 0.95, W * 1.36) : Math.min(H * 0.902, W * 0.665), w = h * FW / FH      // phone: the name at the top, the portrait under it across the whole width
    R = [PHONE ? (W - w) / 2 : W * 0.0486, H - h * 0.95, w, h].map(Math.round)
    img.style.cssText = `left:${R[0]}px;top:${R[1]}px;width:${R[2]}px;height:${R[3]}px`
    if (!gl && over) return
    dpr = Math.min(dots(), Math.sqrt(MAX_PX / (W * H)))
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); if (!over) queue(); if (over) paint(); else draw()
  }

  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; moved = performance.now() })
  if (o.calm || o.skip) finish(); else { hold(); void load() }

  return {
    layout,
    /** the assembly is on: the canvas scene is almost not drawn for now, the graphics card is busy with the beads */
    busy: () => !over,
    /** the page is held: the site is still loading or the cape is still gathering */
    held: () => held,
    /** open now: the page is taken to a work by its address, there is nobody to wait for the assembly */
    release: () => { if (held) finish() },
    /** a frame step: p is the page scroll in screens */
    update(p: number, dt: number) {
      const on = p < 1
      if (on !== top) { top = on; if (!PHONE) box.style.visibility = on ? '' : 'hidden' }
      if (PHONE) { const see = p < 1.5; if (see !== inSight) { inSight = see; box.style.visibility = see ? '' : 'hidden' } }      // phone: the screen lies on the page and leaves with it by itself; it is visible with a margin, so that a fast swing back does not find emptiness
      // the page was opened at a work nearby: first the photos of the work itself arrive, then the start screen above it
      if (over && !gl && p < 3) { const { got, all } = o.ready(); if (p < 1.2 || got >= all) still() }
      if (over && !fixed) roll(on && !PIN.shut, dt)
      if (on && !PHONE) box.style.transform = p > 0 ? `translateY(${-Math.round(p * H * devicePixelRatio) / devicePixelRatio}px)` : ''
      if (over || fixed) return
      age += dt
      const stuck = !t && age > LATE.all
      if (stuck) still()
      if (!on || stuck) return finish()
      if (pour < 0) return
      pour += dt
      const near = performance.now() - moved < 1600 ? 1 : 0
      if (!mz) { mx = tx; my = ty }
      mx += (tx - mx) * Math.min(1, dt * 14); my += (ty - my) * Math.min(1, dt * 14); mz += (near - mz) * Math.min(1, dt * (near ? 7 : 2.5)); if (mz < 0.002) mz = 0
      if (front < 1) {
        const got = rest && age > LATE.photos ? 1 : percent()
        // there are no more beads than has been loaded; they pour up to this limit smoothly. Once everything has loaded, the rest pour at once
        front += got === 1 ? dt / TIME.fill : Math.max(0, Math.min(dt / TIME.fill, (got - front) * dt * 6))
        if (front < 1) plan()
      }
      if (t || (rest && front >= 1 && pour >= Q[CUTS] + TIME.drop + TIME.full)) {
        if (GATE.shut) { GATE.shut = false; wake() }      // the first screen has arrived: now everything else loads
        t += dt * (p > 0.02 ? HURRY : 1)
      }
      if (t >= TIME.text) say()
      draw()
      if (t >= DONE + 0.05) finish()
    },
    /** check: the assembly is frozen at second at (the scatter lies still), pr is a second while the beads are pouring; x, y the pointer */
    async fix(at: number, pr = 9, x = 0, y = 0, z = 0) {
      if (!progs[0]) { still = () => {}; fixed = true; over = false; box.classList.remove('done'); layout(); await load(); layout() }
      pour = front = 0; plan(); t = at; pour = pr; mx = x; my = y; mz = z; root.classList.toggle('start-said', t >= TIME.text); draw()
      return { t, pour, n, err: gl?.getError() }
    },
  }
}
export type StartCtl = ReturnType<typeof createStart>
