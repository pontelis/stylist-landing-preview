// Volume in look breakdowns: a garment lifts off the photo, turns after the gaze and catches the light. This needs no second frame, no model of the garment
// and no mannequin: the shape comes from the depth map of the same photo, so the garment has no back and the turn is small.
// Real: the colour, the folds, the outline. Added when the files were prepared: a narrow band of background behind the edge, the thickness of the edge, a slight bulge.
// Garments with a body or eyes showing under them do not lift (flat in works.ts): only the light passes over them.
import { program, texture, type Fill, type Tex } from './gl'
import type { Cfg, Metrics } from './layout'

/** the grid of a garment: as many points as in the shape map <frame>-z.png (a column per garment, the last column is the shape of the whole photo) */
const GW = 263, GH = 351
/** an open sheet on the rail is zoomed in by 4% (the sheet shader): the volume starts from there too, so that there is no jump */
const Z0 = 1 / 0.96

/** a garment in the photo; the order in the list is from bottom to top, and so is the order of columns in -z.png and channels in -g.png */
interface Part {
  /** the channel of this garment in works.ts (Layer.ch): the label finds its garment by it */
  ch: number
  /** the box of the garment in the photo [x, y, width, height]: the grid is spent only on it */
  box: readonly [number, number, number, number]
  /** the point the garment grows and turns around, and the depth of this axis behind the sheet, in sheet widths */
  ax: number; ay: number; pz: number
  /** lift in sheet widths, growth, turn after the gaze in radians, turn at rest */
  lift: number; grow: number; turn: number; rest: number
  /** how much the light raises the fabric: black needs noticeably more than a light colour */
  gain: number
  /** the depth of the fabric at the point where the label line ends (printed by the baking script) */
  lz: number
}
interface Spec {
  /** how much the whole photo is zoomed in and how far it is shifted down */
  zoom: number; down: number
  /** on the right the garment may go beyond the edge of the sheet */
  over: boolean
  /** how far the shadow of the garment falls: shorter for a small garment */
  sh: number
  /** how much of the shadow lies on the person: near the edge the same garment is visible in the photo, and a dense shadow would draw a second edge */
  body: number
  /** where the light moves over the photo for garments that do not lift, and how much it takes the colour out of black */
  glow?: readonly [number, number, number]
  parts: Part[]
}
const ALL = [0, 0, 1, 1] as const
const SPEC: Record<string, Spec> = {
  // Work 09
  '0047': { zoom: 1.055, down: 0.022, over: true, sh: 1, body: 1, glow: [0.55, 0.62, 0], parts: [{ ch: 0, box: [0.0329, 0.4686, 0.9343, 0.5314], ax: 0.500, ay: 0.734, pz: 0.16, lift: 0.07, grow: 1.10, turn: 0.075, rest: -0.02, gain: 0.16, lz: 0.055 }] },
  '0046': { zoom: 1, down: 0, over: false, sh: 1, body: 1, parts: [{ ch: 2, box: [0.3414, 0.3979, 0.3505, 0.3629], ax: 0.517, ay: 0.579, pz: 0.14, lift: 0.06, grow: 1.02, turn: 0.09, rest: 0.03, gain: 0.9, lz: 0.0498 }] },
  // Work 26
  't0109a': { zoom: 1, down: 0, over: false, sh: 0.7, body: 0.2, parts: [
    { ch: 1, box: [0.2824, 0.4028, 0.4438, 0.3605], ax: 0.504, ay: 0.583, pz: 0, lift: 0.028, grow: 1.012, turn: 0.05, rest: -0.02, gain: 0.3, lz: 0.0421 },
    { ch: 0, box: [0.2852, 0.2458, 0.4886, 0.226], ax: 0.529, ay: 0.359, pz: 0, lift: 0.028, grow: 1.012, turn: 0.05, rest: -0.02, gain: 0.1, lz: 0.0423 },
  ] },
  't0109b': { zoom: 1, down: 0, over: false, sh: 0.8, body: 0.2, parts: [{ ch: 0, box: [0.0738, 0.3214, 0.7924, 0.6786], ax: 0.470, ay: 0.661, pz: 0, lift: 0.03, grow: 1.01, turn: 0.055, rest: 0.02, gain: 1.1, lz: 0.055 }] },
  // Work 39
  '0137': { zoom: 1, down: 0, over: false, sh: 0.45, body: 0.2, parts: [{ ch: 0, box: [0.2881, 0.2329, 0.3876, 0.2293], ax: 0.482, ay: 0.348, pz: 0, lift: 0.018, grow: 1.02, turn: 0.08, rest: -0.02, gain: 0.1, lz: 0.0283 }] },
  '0142': { zoom: 1, down: 0, over: false, sh: 0.5, body: 0.2, parts: [{ ch: 1, box: [0.3005, 0.4107, 0.3438, 0.3564], ax: 0.472, ay: 0.589, pz: 0, lift: 0.022, grow: 1.015, turn: 0.07, rest: 0.02, gain: 0.35, lz: 0.0377 }] },
}

const VS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uZ; uniform vec4 uTop,uBot; uniform vec3 uGeo,uCam; uniform vec4 uBox; uniform vec2 uEye,uAx,uRot; uniform float uPz,uT,uLift,uDown,uGrow; uniform int uCol;
out vec2 vUV; out vec3 vN; out vec3 vW; out float vShade;
const int GW=${GW}, GH=${GH};
float z(ivec2 g){ g=clamp(g,ivec2(0),ivec2(GW-1,GH-1)); g.x+=uCol*GW; vec2 c=texelFetch(uZ,g,0).rg*255.; return (c.x*256.+c.y)/65535.-.5; }
void main(){
  ivec2 g=ivec2(gl_VertexID%GW,gl_VertexID/GW); vec2 uv=uBox.xy+vec2(g)/vec2(GW-1,GH-1)*uBox.zw; float w=uGeo.z,h=uGeo.y;
  vec2 dz=vec2(z(g+ivec2(1,0))-z(g-ivec2(1,0)),z(g+ivec2(0,1))-z(g-ivec2(0,1)))*.5*vec2(GW-1,GH-1)/uBox.zw;
  vec3 n=normalize(vec3(-dz.x*uT,dz.y*uT*w/h,1.));
  // a place on the sheet: x and y from the turning point of the garment, z above the sheet
  vec3 p=vec3(((uv.x-.5)*${Z0.toFixed(6)}+.5-uAx.x)*w,((.5-uv.y)*${Z0.toFixed(6)}+uAx.y-.5)*h,z(g)*w*uT);
  p.xy*=uGrow; p.z+=uPz*w;
  float cy=cos(uRot.x),sy=sin(uRot.x),cx=cos(uRot.y),sx=sin(uRot.y);
  p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy); p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);
  n=vec3(n.x*cy+n.z*sy,n.y,-n.x*sy+n.z*cy); n=vec3(n.x,n.y*cx-n.z*sx,n.y*sx+n.z*cx);
  p.z+=(uLift-uPz)*w; p.xy+=vec2((uAx.x-.5)*w,(.5-uAx.y-uDown)*h);
  // a sheet on the rail: the same set-up as in the sheet shader
  vec4 c=mix(uTop,uBot,pow(clamp(uv.y,0.,1.),1.5)); float cs=cos(c.z),sn=sin(c.z), y0=uGeo.x-.5*h;
  vec3 q=vec3(c.x+p.x*cs+p.z*sn,y0+p.y,c.y-p.x*sn+p.z*cs);
  float dist=uCam.z-q.z,nr=uCam.z*.2,f=uCam.z*4.;
  gl_Position=vec4((uEye.x*dist+(q.x-uEye.x)*uCam.z)*2./uCam.x,(uEye.y*dist+(q.y-uEye.y)*uCam.z)*2./uCam.y,(f+nr)/(f-nr)*dist-2.*f*nr/(f-nr),dist);
  // where the gaze ray crosses the plane of the sheet: the sheet is a window, everything beyond its edge is cut off
  vec3 d=vec3(uEye.x-c.x,uEye.y-y0,uCam.z-c.y), e=vec3(d.x*cs-d.z*sn,d.y,d.x*sn+d.z*cs);
  vW=vec3(p.xy*e.z-e.xy*p.z,e.z-p.z)/e.z; vW.xy=vec2(vW.x/w+.5*vW.z,.5*vW.z-vW.y/h);
  vUV=uv; vN=n; vShade=mix(.84,1.,cs);
}`
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uPh,uFill,uM,uZ,uG; uniform vec3 uBg,uL,uCh; uniform vec3 uSh; uniform float uT,uIn,uGain,uSide; uniform int uK,uCol; uniform vec3 uGlow;
in vec2 vUV; in vec3 vN; in vec3 vW; in float vShade; out vec4 o;
float lu(vec2 p){ return dot(texture(uPh,p).rgb,vec3(.3,.6,.1)); }
void main(){
  if(vUV.x<0.||vUV.x>1.) discard;
  vec2 q=vW.xy/vW.z, aa=max(fwidth(q),vec2(1e-5)), in0=smoothstep(-aa*.5,aa*.5,q), in1=smoothstep(-aa*.5,aa*.5,1.-q);
  float win=in0.x*in1.y*(uK==1?uSide:1.)*in0.y; if(uK!=1||uSide<.5) win=in0.x*in0.y*in1.x*in1.y;
  if(win<.004) discard;
  vec3 m=texture(uM,vUV).rgb, ph=texture(uPh,vUV).rgb;
  float room=1.-smoothstep(.15,.75,textureLod(uM,vUV,1.).b);
  if(uK==2){ float a=smoothstep(.25,.8,m.g)*win*uIn; o=vec4(mix(ph*vShade,uBg,uT*.46*room)*a,a); return; }
  if(uK==0){
    vec3 c=mix(ph,texture(uFill,vUV).rgb,smoothstep(0.,.12,uT));
    // a top and glasses: the light follows the gaze and brings lace and frames out of the black; uGlow.z takes out the colour noise of the video
    float top=texture(uZ,vec2((float(uCol)+vUV.x)/float(uCol+1),vUV.y)).b, d=distance((vUV-uGlow.xy)*vec2(1.,1.33),vec2(0.)), l=dot(c,vec3(.33)), dark=uT*top*(1.-smoothstep(.1,.26,l));
    c=mix(c,vec3(l),uGlow.z*dark); c*=1.+dark*(.35+1.5*exp(-d*d*28.));
    float s=textureLod(uM,vUV-uSh.xy,4.5).r*.6+textureLod(uM,vUV-uSh.xy*.4,3.).r*.4; c*=1.-.46*uT*clamp(s,0.,1.)*mix(uSh.z,1.,room);
    c=mix(c*vShade,uBg,uT*.46*room); o=vec4(c*win*uIn,win*uIn); return; }
  float a=smoothstep(.3,.75,dot(texture(uG,vUV).rgb,uCh))*win*uIn; if(a<.01) discard;
  vec3 c=mix(ph,texture(uFill,vUV).rgb,smoothstep(0.,.25,uT)); vec2 e=1./vec2(textureSize(uPh,0));
  vec2 g=vec2(lu(vUV+vec2(e.x,0.))-lu(vUV-vec2(e.x,0.)),lu(vUV+vec2(0.,e.y))-lu(vUV-vec2(0.,e.y)));
  vec3 n=normalize(vN+vec3(-g.x,g.y,0.)*1.5); vec3 L=normalize(uL); float li=dot(n,L)-L.z, gain=min(uGain,.12/max(dot(c,vec3(.33)),.02));      // light fabric does not need extra light
  c*=mix(1.,1.+(li>0.?gain*(1.-exp(-li*3.)):-.62*(1.-exp(li*1.5))),uT);
  o=vec4(c*vShade*a,a);
}`

interface Stream { tex: Tex; on: boolean; free(): void }
type Make = (src: string, mip: boolean, fill: Fill, near: () => number, limit: number) => Stream
/** a breakdown frame with volume, files from public/canvas/vol/: v the garment, bg the photo with a band of background behind the edges, m masks (garment, hand and hair, person), z the shape, g separate masks if there are several garments */
interface Item { id: string; k: number; kw: number; sp: Spec; v: Stream; bg: Stream; m: Stream; z: Stream; g?: Stream }

/** frames: the frames with volume, the number of each sheet on the rail and its width in shares of the usual one; far: how many rail steps to the sheet */
export function createBreakdown(gl: WebGL2RenderingContext, make: Make, frames: { id: string; k: number; kw: number }[], far: (k: number) => number, all: boolean) {
  const items: Item[] = frames.filter(f => SPEC[f.id]).map(({ id, k, kw }) => {
    // the files travel after the frames and the depth of the pair, when it is less than three rail steps away
    const s = (n: string, mip: boolean) => make(`/canvas/vol/${id}-${n}`, mip, [0, 0, 0, 255], () => far(k) + 9, 12)
    return { id, k, kw, sp: SPEC[id], v: s('v.jpg', true), bg: s('bg.jpg', true), m: s('m.png', true), z: s('z.png', false), g: SPEC[id].parts.length > 1 ? s('g.png', true) : undefined }
  })
  let P: ReturnType<typeof program> | null = null, vao: WebGLVertexArrayObject | null = null, count = 0
  const none = items.length ? texture(gl, false, [0, 0, 0, 255], null) : null
  /** the program and the grid are built when a breakdown is needed for the first time */
  function init() {
    P = program(gl, VS, FS); vao = gl.createVertexArray()!; gl.bindVertexArray(vao)
    const ix = new Uint32Array((GW - 1) * (GH - 1) * 6); let n = 0
    for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) { const i = y * GW + x; ix.set([i, i + 1, i + GW, i + 1, i + GW + 1, i + GW], n); n += 6 }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); count = n
    gl.bindVertexArray(null)
  }
  const at = (k: number) => items.find(i => i.k === k)
  const ready = (i: Item) => i.v.on && i.bg.on && i.m.on && i.z.on && (!i.g || i.g.on)
  /** turns and growth of the garment at openness t and gaze eye: the shader and the label take the same numbers */
  const pose = (p: Part, t: number, eye: readonly [number, number]) => ({ ry: (p.rest - eye[0] * p.turn) * t, rx: eye[1] * 0.05 * t, lift: p.lift * t, grow: 1 + (p.grow - 1) * t })
  return {
    /** sheet k is drawn with volume (it has files, and they have arrived) */
    has: (k: number) => { const i = at(k); return !!i && ready(i) },
    /** far frames leave graphics memory together with the full frames of the rail */
    keep(limit: number) { if (!all) for (const i of items) if (far(i.k) > limit) { i.v.free(); i.bg.free(); i.m.free(); i.z.free(); i.g?.free() } },
    /** on top of sheet k: the photo, the garment above it, and the hand and hair over the garment again. photo is the full frame of the sheet, t how open the breakdown is */
    draw(k: number, photo: WebGLTexture, m: Metrics, top: Cfg, bot: Cfg, yTop: number, ex: number, ey: number, eye: readonly [number, number], t: number, bg: readonly [number, number, number]) {
      const i = at(k); if (!i || !ready(i)) return
      if (!P) init()
      const u = P!.u, sp = i.sp, last = sp.parts.length, glow = sp.glow ?? [0.5, 0.5, 0]
      gl.useProgram(P!.p); gl.bindVertexArray(vao)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST)
      gl.uniform4fv(u.uTop, top); gl.uniform4fv(u.uBot, bot); gl.uniform3f(u.uGeo, yTop, m.ph, m.pw * i.kw); gl.uniform3f(u.uCam, m.W, m.H, m.D); gl.uniform2f(u.uEye, ex, ey)
      gl.uniform3f(u.uBg, bg[0], bg[1], bg[2]); gl.uniform1f(u.uT, t); gl.uniform1f(u.uSide, +sp.over); gl.uniform1f(u.uDown, sp.down * t)
      gl.uniform1f(u.uIn, Math.min(1, t / 0.12))      // in the first moments the volume appears over the ordinary sheet: their relief differs slightly
      gl.uniform3f(u.uL, -0.75 + eye[0] * 0.9, 0.55 - eye[1] * 0.5, 0.75); gl.uniform3f(u.uSh, (0.018 + 0.02 * eye[0]) * sp.sh, 0.02 * sp.sh, sp.body); gl.uniform3f(u.uGlow, glow[0] + eye[0] * 0.16, glow[1] + eye[1] * 0.1, glow[2])
      gl.uniform1i(u.uPh, 0); gl.uniform1i(u.uFill, 1); gl.uniform1i(u.uM, 2); gl.uniform1i(u.uZ, 3); gl.uniform1i(u.uG, 4)
      const tex = (n: number, x: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, x) }
      tex(0, photo); tex(2, i.m.tex.t); tex(3, i.z.tex.t); tex(4, (i.g ?? i.m).tex.t)
      const pass = (kind: number, fill: WebGLTexture) => { tex(1, fill); gl.uniform1i(u.uK, kind); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0) }
      const still = () => { gl.uniform4fv(u.uBox, ALL); gl.uniform1i(u.uCol, last); gl.uniform2f(u.uAx, sp.parts[0].ax, 0.5); gl.uniform1f(u.uPz, 0); gl.uniform2f(u.uRot, 0, 0); gl.uniform1f(u.uLift, 0); gl.uniform1f(u.uGrow, 1 + (sp.zoom - 1) * t) }
      still(); pass(0, i.bg.tex.t)
      gl.enable(gl.DEPTH_TEST)
      sp.parts.forEach((p, n) => {
        const s = pose(p, t, eye)
        gl.uniform4fv(u.uBox, p.box); gl.uniform1i(u.uCol, n); gl.uniform3f(u.uCh, +(n === 0), +(n === 1), +(n === 2)); gl.uniform2f(u.uAx, p.ax, p.ay); gl.uniform1f(u.uPz, p.pz); gl.uniform1f(u.uGain, p.gain)
        gl.uniform2f(u.uRot, s.ry, s.rx); gl.uniform1f(u.uLift, s.lift); gl.uniform1f(u.uGrow, s.grow)
        gl.clear(gl.DEPTH_BUFFER_BIT); pass(1, i.v.tex.t)      // the folds of a garment cover each other, and the garments themselves lie in order
      })
      gl.disable(gl.DEPTH_TEST); still(); pass(2, none!.t)
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST)
    },
    /** the point of the garment with channel ch (or of the photo itself, if flat) on the screen: the label line ends here */
    point(k: number, ch: number, uv: readonly [number, number], flat: boolean, m: Metrics, c: Cfg, ex: number, ey: number, eye: readonly [number, number], t: number): [number, number] {
      const i = at(k)!, sp = i.sp, p = sp.parts.find(q => q.ch === ch) ?? sp.parts[0], s = pose(p, t, eye), w = m.pw * i.kw, h = m.ph, g = flat ? 1 + (sp.zoom - 1) * t : s.grow, ay = flat ? 0.5 : p.ay
      let x = ((uv[0] - 0.5) * Z0 + 0.5 - p.ax) * w * g, y = ((0.5 - uv[1]) * Z0 + ay - 0.5) * h * g, z = (flat ? 0 : p.lz * t + p.pz) * w
      if (!flat) { const a = s.ry, b = s.rx; [x, z] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]; [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)]; z += (s.lift - p.pz) * w }
      x += (p.ax - 0.5) * w; y += (0.5 - ay - sp.down * t) * h
      const cs = Math.cos(c[2]), sn = Math.sin(c[2]), X = c[0] + x * cs + z * sn, Z = c[1] - x * sn + z * cs, Y = m.H / 2 - m.topPx - h / 2 + y, q = m.D / (m.D - Z)
      return [m.W / 2 + ex + (X - ex) * q, m.H / 2 - (ey + (Y - ey) * q)]
    },
  }
}
export type Breakdown = ReturnType<typeof createBreakdown>
