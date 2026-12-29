// A night street: the camera flies between the signs and stops in the frame of a work.
// The signs and the facades of the houses are in an atlas and two pictures (public/canvas/3d/street-*), the street is built from them here.
//
// How it works. The street narrows to the photo like a funnel: at z = 0 the houses stand exactly at the edges of the frame, so they continue it and it does not hang as a picture.
// The light is real: every sign shines with its average colour, and before the first frame it is computed how much of it came to each point of the walls
// and the cobbles (light). Reflections are the same signs under the ground, blurred downwards; the ripple and the joints are taken where the gaze ray met the cobbles.
// The signs face the camera, so the drawing order is one for the whole flight: from far to near, no depth buffer is needed.
import { bitmap, breathe, compile, mix, mul, random, shelf } from './d3gl'
import type { Program } from './gl'
import type { GatesView } from './gates'
import { clamp, sstep } from './timeline'
import { LITE, PHONE } from './view'

const DIR = '/canvas/3d/'
/** a sign: its place in street-signs.webp (x, y, width, height in shares), width and height in metres, shape (0 a box, 1 a circle, 2 a stand on the ground), average light r, g, b. */
const SIGNS: Record<string, number[]> = {
  s01: [0.00391, 0.0049, 0.10938, 0.45282, 1.0, 3.3, 0, 0.218, 0.471, 0.736],
  s02: [0.12109, 0.0049, 0.10938, 0.41176, 1.0, 3.0, 0, 0.27, 0.344, 0.405],
  s03: [0.23828, 0.0049, 0.10938, 0.38419, 1.0, 2.8, 0, 0.16, 0.181, 0.212],
  s04: [0.35547, 0.0049, 0.08594, 0.37745, 0.8, 2.8, 0, 0.426, 0.541, 0.584],
  s05: [0.44922, 0.0049, 0.08594, 0.37745, 0.8, 2.8, 0, 0.104, 0.261, 0.036],
  s06: [0.54297, 0.0049, 0.14453, 0.37561, 1.4, 2.9, 0, 0.317, 0.236, 0.184],
  s07: [0.69531, 0.0049, 0.10938, 0.37071, 1.0, 2.7, 0, 0.401, 0.598, 0.661],
  s08: [0.8125, 0.0049, 0.08594, 0.36336, 0.95, 3.2, 0, 0.702, 0.011, 0.005],
  s09: [0.90625, 0.0049, 0.08594, 0.34069, 0.95, 3.0, 0, 0.332, 0.545, 0.724],
  s10: [0.00391, 0.46752, 0.10938, 0.32843, 1.15, 2.75, 2, 0.263, 0.185, 0.182],
  s11: [0.12109, 0.46752, 0.10938, 0.31679, 1.3, 3.0, 0, 0.172, 0.266, 0.344],
  s12: [0.23828, 0.46752, 0.14453, 0.28493, 1.4, 2.2, 0, 0.116, 0.056, 0.02],
  s13: [0.39062, 0.46752, 0.14453, 0.27757, 1.6, 2.45, 0, 0.535, 0.112, 0.137],
  s14: [0.54297, 0.46752, 0.14453, 0.27757, 1.7, 2.6, 0, 0.611, 0.467, 0.091],
  s15: [0.69531, 0.46752, 0.14453, 0.22978, 1.5, 1.9, 0, 0.369, 0.187, 0.047],
  s16: [0.84766, 0.46752, 0.14453, 0.19179, 1.7, 1.8, 0, 0.304, 0.239, 0.257],
  s17: [0.00391, 0.80576, 0.14453, 0.18137, 1.5, 1.5, 1, 0.236, 0.18, 0.122],
  s18: [0.15625, 0.80576, 0.14453, 0.15748, 1.5, 1.3, 0, 0.419, 0.529, 0.736],
  s19: [0.30859, 0.80576, 0.10938, 0.13725, 1.1, 1.1, 1, 0.294, 0.195, 0.141],
  s20: [0.42578, 0.80576, 0.10938, 0.13725, 1.1, 1.1, 1, 0.112, 0.086, 0.077],
  s21: [0.54297, 0.80576, 0.19531, 0.12868, 2.0, 1.05, 0, 0.266, 0.469, 0.604],
}
const NAMES = Object.keys(SIGNS).filter(n => n !== 's10'), THIN = NAMES.filter(n => SIGNS[n][4] <= 1.1)
/** facades: width and height in metres; floors above the first repeat the shop window without its stone base */
const SHOP = [4.2, 5.2], GLASS = [3, 3.45], FLOOR = 2.75, ROOF = 10.5

/** metres: eye height, height of the photo, how far the street goes, half-width between the houses; a phone screen is narrow, and so is the street */
const EYE = 1.5, TALL = 4, FAR = 34, WALL = PHONE ? 2.75 : 4.5, SIZE = PHONE ? 0.78 : 1
/** where the camera starts, metres from the photo */
const START = 27
/** the vanishing point of the photo in shares of the frame and the top of the head */
const VX = 0.46, VY = 0.6325, CAP = 0.424
/** where the houses stand at depth z: at the edges of the photo next to it (the frame is shifted by PX), farther on they part in a straight line to the width of the street */
const PX = (0.5 - VX) * TALL * 0.75, BEND = PHONE ? 4 : 7.2
const wall = (z: number, s: number) => { const t = clamp(z / BEND, -0.12, 1); return s * mix(TALL * 0.375 + 0.01, WALL, t) + PX * (1 - t) }

interface Put { n: string; x: number; y: number; z: number; w: number; h: number }

/** signs along the street: on each side in a column from the second floor to the roof. One and the same is never next to itself or opposite itself */
function hang() {
  const { next, range } = random(23), out: Put[] = [], last: string[] = []
  const pick = (list: string[]) => {
    let n = ''
    for (let i = 0; i < 40; i++) { n = list[Math.floor(next() * list.length)]; if (!last.includes(n)) break }
    last.push(n); if (last.length > 11) last.shift()
    return n
  }
  let i = 0
  for (let z = 1.9; z < FAR; z += range(1.45, 1.75), i++) for (const s of [-1, 1]) {
    let y = range(2.15, 2.6)
    while (y < 7.6) {
      const n = pick(z < 4.2 ? THIN : NAMES), k = SIZE * range(0.88, 1.12), w = SIGNS[n][4] * k, h = SIGNS[n][5] * k, zz = z + range(-0.35, 0.35)
      out.push({ n, x: wall(zz, s) - s * (range(0.22, 0.4) + w / 2), y, z: zz, w, h }); y += h + range(0.12, 0.3)
    }
  }
  for (const [z, s] of [[7.2, 1], [15.5, -1], [24, 1]]) out.push({ n: 's10', x: wall(z, s) - s * 1.05 * SIZE, y: 0, z, w: 1.15 * SIZE, h: 2.75 * SIZE })
  return out.sort((a, b) => a.z - b.z)
}

/** the light map: across, depth z from −1 to FAR + 3, in height five bands: light on the left wall (y up to ROOF), on the right one, on the cobbles (x from −WALL to WALL),
 * and the signs of the left and the right side themselves as spots: the glass opposite reflects them */
const LW = 192, LH = 32, BANDS = 5
async function light(at: Put[]) {
  const out = new Float32Array(LW * LH * BANDS * 4)
  let t0 = performance.now()
  for (let b = 0; b < 3; b++) for (let j = 0; j < LH; j++, t0 = await breathe(t0)) for (let i = 0; i < LW; i++) {
    const z = -1 + (i + 0.5) / LW * (FAR + 4), t = (j + 0.5) / LH, s = b ? 1 : -1, p = b < 2 ? [wall(z, s), t * ROOF, z] : [(t * 2 - 1) * WALL, 0, z], c = [0, 0, 0]
    for (const o of at) {
      const dx = o.x - p[0], dy = o.y + o.h / 2 - p[1], dz = o.z - p[2], r2 = dx * dx + dy * dy + dz * dz + 0.35, r = Math.sqrt(r2)
      const cr = Math.max(0, b < 2 ? -s * dx : dy) / r, e = cr * (0.12 + 0.88 * Math.abs(dz) / r) * o.w * o.h / (Math.PI * r2), l = SIGNS[o.n]
      c[0] += e * l[7]; c[1] += e * l[8]; c[2] += e * l[9]
    }
    out.set([...c, 1], ((b * LH + j) * LW + i) * 4)
  }
  for (const o of at) for (let j = 0; j < LH; j++, t0 = await breathe(t0)) for (let i = 0; i < LW; i++) {
    const z = -1 + (i + 0.5) / LW * (FAR + 4), y = (j + 0.5) / LH * ROOF, l = SIGNS[o.n], k = (((o.x > 0 ? 4 : 3) * LH + j) * LW + i) * 4
    const q = sstep(0.62, 0.2, Math.abs(z - o.z)) * sstep(0.25, -0.2, Math.max(o.y - y, y - o.y - o.h))
    for (let c = 0; c < 3; c++) out[k + c] = Math.max(out[k + c], q * l[7 + c])
  }
  return out
}

/** materials: 0 a sign, 1 its side and mounting, 2 the glow around it, 3 a reflection, 4 cobbles, 5 a shop, 6 a shop window, 7 the photo, 8 the sky */
function model(at: Put[]) {
  const { next } = random(5), V: number[] = [], I: number[] = []
  const quad = (p: number[][], uv: number[], m: number, box: number[]) => {
    const k = V.length / 10
    p.forEach((a, i) => V.push(...a, uv[i * 2], uv[i * 2 + 1], m, ...box)); I.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const face = (x: number, y: number, w: number, h: number, z: number, m: number, box: number[], uv = [0, 1, 1, 1, 1, 0, 0, 0]) => quad([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], uv, m, box)
  const NO = [0, 0, 0, 0]
  face(0, -20, 160, 60, -6, 8, NO)
  // houses: in pieces of a metre, because the street narrows like a funnel. On the left side the picture goes from the far edge to the near one, otherwise the letters are mirrored
  const piece = (s: number, z0: number, z1: number, y0: number, y1: number, m: number, v0: number, v1: number, lamp: number, post = 0) => {
    const n = Math.max(1, Math.round((z1 - z0) / 0.6))
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, za = mix(z0, z1, a), zb = mix(z0, z1, b), ua = s > 0 ? a : 1 - a, ub = s > 0 ? b : 1 - b
      quad([[wall(za, s), y0, za], [wall(zb, s), y0, zb], [wall(zb, s), y1, zb], [wall(za, s), y1, za]], [ua, v1, ub, v1, ub, v0, ua, v0], m, [s, lamp, post, 0])
    }
  }
  for (const s of [-1, 1]) {
    let z = -0.8, i = 0
    for (; z < FAR + 3; i++) {
      const shop = i === 0 || i % 4 === (s > 0 ? 2 : 3), [w, h] = shop ? SHOP : GLASS
      if (shop) piece(s, z, z + w, 0, h, 5, 0, 1, 0); else piece(s, z, z + w, 0, h, 6, 0, 1, 0, i === (s > 0 ? 1 : 5) ? 1 : 0)      // one shop window on each side has the number plate and the box, the others have a clean wall
      const n = shop ? 1.4 : 1      // above a shop there are floors of the same window, a little wider
      for (let y = h; y < ROOF; y += FLOOR) piece(s, z, z + w, y, y + FLOOR, 6, 0, 0.86, next() < 0.34 ? 0.35 + next() * 0.65 * n : 0)
      z += w
    }
  }
  quad([[-WALL - 1, 0, START + 6], [WALL + 1, 0, START + 6], [WALL + 1, 0, -3], [-WALL - 1, 0, -3]], [0, 0, 0, 0, 0, 0, 0, 0], 4, NO)
  // reflections lie on the ground, so they come before the photo and the signs. The sheet is wider and taller than the sign: the blur goes into the margins
  for (const o of at) { const [u, v, w, h] = SIGNS[o.n], a = o.w * 0.35, b = 2.2; quad([[o.x - o.w / 2 - a, -o.y - o.h - b, o.z], [o.x + o.w / 2 + a, -o.y - o.h - b, o.z], [o.x + o.w / 2 + a, Math.min(0, -o.y + b), o.z], [o.x - o.w / 2 - a, Math.min(0, -o.y + b), o.z]],
    [-0.35, -b / o.h, 1.35, -b / o.h, 1.35, 1 + Math.min(o.y, b) / o.h, -0.35, 1 + Math.min(o.y, b) / o.h], 3, [u, v, w, h]) }
  face(PX, EYE - (1 - VY) * TALL, TALL * 0.75, TALL, 0, 7, NO)
  for (const o of at) {
    const [u, v, w, h, , , form] = SIGNS[o.n], box = [u, v, w, h], e = 0.7, s = Math.sign(o.x), x = o.x - s * o.w / 2, out = o.x + s * o.w / 2, d = form === 1 ? 0.1 : 0.24
    if (form < 2) for (const y of form ? [o.y + o.h / 2] : [o.y + 0.22, o.y + o.h - 0.22]) face((out + wall(o.z, s)) / 2, y - 0.018, Math.abs(wall(o.z, s) - out) + 0.05, 0.036, o.z - d / 2, 1, NO)
    face(o.x, o.y - e, o.w + 2 * e, o.h + 2 * e, o.z - d, 2, box, [-e / o.w, 1 + e / o.h, 1 + e / o.w, 1 + e / o.h, 1 + e / o.w, -e / o.h, -e / o.w, -e / o.h])
    if (!form) quad([[x, o.y, o.z], [x, o.y, o.z - d], [x, o.y + o.h, o.z - d], [x, o.y + o.h, o.z]], [0, 1, 1, 1, 1, 0, 0, 0], 1, box)
    face(o.x, o.y, o.w, o.h, o.z, 0, box)
  }
  return { V: new Float32Array(V), I: new Uint16Array(I) }
}

const SHADER = {
  vs: 'in vec3 p;in vec2 uv;in float m;in vec4 box;uniform mat4 PV;out vec3 w;out vec2 U;flat out float M;flat out vec4 B;void main(){w=p;U=uv;M=m;B=box;gl_Position=PV*vec4(p,1);}',
  fs: `in vec3 w;in vec2 U;flat in float M;flat in vec4 B;uniform vec3 eye;uniform float fea;uniform sampler2D sg,shop,glass,ph,lm;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
vec4 neon(vec2 u,float l){return textureLod(sg,B.xy+clamp(u,.015,.985)*B.zw,l);}
vec3 mean(){return (neon(vec2(.5,.2),4.5)+neon(vec2(.5,.5),4.5)+neon(vec2(.5,.8),4.5)+neon(vec2(.25,.35),4.5)+neon(vec2(.75,.65),4.5)).rgb/5.;}
/* light of the signs at a point: band 0 the left wall, 1 the right one, 2 the cobbles; 3 and 4 the signs themselves on the left and on the right */
vec3 lit(float z,float t,float band){return texture(lm,vec2((z+1.)/${FAR + 4}.,(band+clamp(t,${(0.5 / LH).toFixed(5)},${(1 - 0.5 / LH).toFixed(5)}))/${BANDS}.)).rgb;}
vec3 night(vec3 c,float d){c=mix(vec3(.0035,.0032,.0050),c,exp(-d/34.));c=c/(1.+max(max(c.r,c.g),c.b)*.35);return pow(max(c,0.),vec3(.4545));}
/* cobbles 20 by 10 cm in rows across the street, bonded: the joint (0 joint, 1 stone) and the stone number; far away the joints blend with the stone */
vec3 brick(vec2 g){vec2 s=vec2(.2,.1);vec2 q=g/s;float row=floor(q.y);q.x+=.5*mod(row,2.)+h1(vec2(row,3.))*.16;vec2 id=floor(q),f=abs(fract(q)-.5),e=fwidth(g)/s;
 vec2 j=1.-smoothstep(.5-vec2(.020,.04)-e,.5-vec2(.008,.016)+e*.3,f)*vec2(1.,.85);j=mix(j,vec2(.95,.93),smoothstep(.2,.8,e));return vec3(j.x*j.y,id);}
/* the frame in wet cobbles: the ray bounced off the ground and reached the photo */
vec3 mirror(vec3 p,vec3 r,vec2 k,float l){float t=-p.z/min(r.z,-.05);vec2 q=p.xy+vec2(r.x,-r.y)*t+k;vec2 u=vec2((q.x-(${(PX - TALL * 0.375).toFixed(3)}))/${(TALL * 0.75).toFixed(1)},1.-(q.y-${(EYE - (1 - VY) * TALL).toFixed(3)})/${TALL}.);
 vec2 e=smoothstep(vec2(-.10,-.02),vec2(.06,.06),u)*(1.-smoothstep(vec2(.94,.9),vec2(1.1,1.),u));return textureLod(ph,clamp(u,.02,.98),l).rgb*textureLod(ph,clamp(u,.02,.98),l).rgb*e.x*e.y*step(0.,p.z);}
void main(){
 float d=eye.z-w.z;
 if(M>7.5){vec2 r=(w-eye).xy/max(d,.1);float g=exp(-abs(r.y)*5.)*exp(-r.x*r.x*3.);o=vec4(vec3(.012,.012,.018)+vec3(.060,.048,.044)*g,1);return;}
 if(M>6.5){vec2 g=min(U,1.-U);float a=mix(1.,smoothstep(0.,.045,g.x)*smoothstep(0.,.05,g.y),fea);o=vec4(texture(ph,U).rgb*a,a);return;}
 if(M>4.5){
  float band=B.x>0.?1.:0.;vec3 E=lit(w.z,w.y/${ROOF.toFixed(2)},band),c;
  if(M<5.5){vec3 t=pow(texture(shop,U).rgb,vec3(2.2));float lum=max(max(t.r,t.g),t.b);c=t*(E*8.+.16)+t*smoothstep(.22,.65,lum)*1.1;}
  else{vec2 q=U;if(B.z<.5){if(U.x<.39&&U.y>.335&&U.y<.642)q.y-=.307;if(U.x>.765&&U.y>.37&&U.y<.50)q.x-=.22;}
   vec3 t=pow(textureGrad(glass,q,dFdx(U),dFdy(U)).rgb,vec3(2.2));
   float win=smoothstep(.375,.392,U.x)*smoothstep(.115,.13,U.y)*(1.-smoothstep(.80,.82,U.y));
   c=t*mix(E*14.+.02,E*5.+.008,win);
   /* the glass reflects the signs opposite: the ray reaches their line on the other side; the glass is slightly uneven, so the spots swim */
   vec3 r=w-eye;float k=(abs(w.x)+${(WALL - 0.8).toFixed(2)})/max(abs(r.x),.08);vec2 far=vec2(w.z+r.z*k,w.y+r.y*k)+(ns(vec2(w.z*.9,w.y*.8))-.5)*vec2(1.1,.35);
   vec3 G=lit(far.x,far.y/${ROOF.toFixed(2)},4.-band)*smoothstep(-1.,.5,far.x)*step(0.,far.y);float fr=.05+.95*pow(1.-abs(normalize(r).x),4.);
   c+=win*G*fr*1.7;
   /* glazed brick shines along its edges */
   c+=(1.-win)*(E*.8+G*fr*.8)*smoothstep(.10,.5,max(t.r,max(t.g,t.b)));
   float room=B.y*win;vec3 warm=mix(vec3(1.,.62,.28),vec3(.62,.82,.86),step(.72,fract(B.y*7.3)));
   c+=room*warm*(.035+.10*smoothstep(.75,.15,U.y))*(.55+.45*smoothstep(.02,.03,abs(fract(U.x*3.1)-.5)));}
  c*=mix(1.,.30,smoothstep(3.,${ROOF.toFixed(2)},w.y));
  o=vec4(night(c,d),1);return;}
 if(M>3.5){vec3 b=brick(w.xz);float far=smoothstep(.2,.9,fwidth(w.z)*10.),wet=smoothstep(.35,.75,ns(w.xz*vec2(.9,.55)+4.));
  float tone=mix(.55+.75*h1(b.yz),.92,far)*(.62+.7*ns(w.xz*vec2(.7,.45)+9.))+.20*(ns(w.xz*110.)-.5)*(1.-far);vec3 al=mix(vec3(.21,.075,.045),vec3(.27,.125,.075),h1(b.zy+7.))*tone*mix(.38,1.,b.x)*mix(1.,.62,wet);
  vec3 E=lit(w.z,w.x/${(2 * WALL).toFixed(3)}+.5,2.);float edge=exp(-pow(w.x/${(WALL * 0.93).toFixed(3)},8.));
  vec3 r=w-eye;float fr=.12+.88*pow(1.-abs(normalize(r).y),4.);vec2 k=(vec2(h1(b.yz+1.7),h1(b.yz+9.1))-.5)*mix(.16,.05,wet);
  float at=exp(-max(w.z,0.)/.45);vec3 her=vec3(0);for(int i=0;i<5;i++)her+=mirror(w,r,k*(1.-.7*at)+vec2(0.,(float(i)-2.)*mix(.22,.05,at)),mix(5.2,4.,wet)-1.5*at)/5.;
  /* right at the photo the ground gets lighter in its tone: it is lit, like the street behind it */
  vec3 pt=pow(textureLod(ph,vec2(clamp((w.x-(${(PX - TALL * 0.375).toFixed(3)}))/${(TALL * 0.75).toFixed(1)},.03,.97),.965),5.).rgb,vec3(2.2));
  float by=exp(-max(abs(w.x-(${PX.toFixed(3)}))-1.35,0.)*1.1);vec3 c=al*(E*vec3(3.6,3.1,3.0)+vec3(.030,.026,.032)*(.4+.6*edge));c=mix(c,pt*(.55+.6*al/vec3(.21,.09,.055)),exp(-max(w.z,0.)/.55)*.85*by);c+=al*vec3(1.15,.80,.56)*exp(-max(w.z,0.)/2.2)*by;
  c=c*(1.-.45*at*by)+her*mix(fr*mix(.5,1.1,wet),.62,at)*mix(.6,1.,b.x);o=vec4(night(c,d),1);return;}
 if(d<.35)discard;
 float fade=exp(-d/38.),near=min(1.,(d-.35)/.9);
 if(M>2.5){
  vec3 r=w-eye;float t=eye.y/max(eye.y-w.y,.01);vec2 g=eye.xz+r.xz*t;vec3 b=brick(g);
  float ang=abs(normalize(r).y),fr=.14+.86*pow(1.-ang,4.),puddle=smoothstep(.35,.75,ns(g*vec2(.9,.55)+4.));
  vec2 k=vec2(h1(b.yz+1.7),h1(b.yz+9.1))-.5;float sp=mix(.60,.22,puddle);
  vec2 u=U+k*vec2(.20,.10)*mix(1.,.3,puddle);vec3 c=vec3(0);float a=0.;
  for(int i=0;i<9;i++){float y=(float(i)-4.)/4.;vec2 v=u+vec2(y*.03,y*sp);vec2 sm=smoothstep(vec2(-.12,-.05),vec2(.12,.05),v)*(1.-smoothstep(vec2(.88,.95),vec2(1.12,1.05),v));float q=exp(-y*y*1.2)*sm.x*sm.y;vec4 s=neon(v,mix(3.6,2.6,puddle));c+=pow(s.rgb,vec3(1.35))*s.a*q;a+=exp(-y*y*1.2);}
  o=vec4(c/a*fr*mix(1.7,2.5,puddle)*mix(.6,1.,b.x)*fade*near,0);return;}
 if(M>1.5){vec2 h=max(max(-U,U-1.),0.)*B.zw*vec2(2048.,1632.)/${(200 / 1.0).toFixed(1)};float q=dot(h,h);o=vec4(mean()*(exp(-q*30.)*.20+exp(-q*7.)*.07)*fade*near,0);return;}
 if(M>.5){vec3 c=B.z>0.?mean()*mix(.34,.16,U.x):vec3(.03,.03,.035);o=vec4(c*(.3+.7*fade)*near,near);return;}
 /* right at the camera a sign blurs, as if out of focus */
 float bl=clamp((2.6-d)/1.8,0.,1.);vec4 c;
 if(bl>0.){c=vec4(0);for(int i=0;i<14;i++){float a=float(i)*2.4,r=sqrt((float(i)+.5)/14.)*.08*bl;c+=neon(U+vec2(cos(a),sin(a))*r,.5+3.*bl);}c/=14.;}else c=texture(sg,B.xy+clamp(U,.004,.996)*B.zw);
 vec2 e=min(U,1.-U)*B.zw*vec2(2048.,1632.);float rim=mix(.55,1.,smoothstep(1.,7.,min(e.x,e.y)));
 float a=c.a*near;o=vec4(c.rgb*rim*mix(.5,1.08,fade)*a,a);}`,
}

export function createStreet(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('webgl2', { antialias: !LITE, alpha: false, powerPreference: 'high-performance' })
  if (!ctx) return null
  const gl = ctx, at = hang(), geo = model(at), job = compile(gl, ['p', 'uv', 'm', 'box'], [SHADER])
  let main: Program | null = null, lit = false, W = 1, H = 1
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, geo.V, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.I, gl.STATIC_DRAW)
  for (const [i, n, o] of [[0, 3, 0], [1, 2, 12], [2, 1, 20], [3, 4, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o) }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), set = (k: number, v: number) => gl.texParameteri(gl.TEXTURE_2D, k, v)
  const bind = (unit: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); set(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); set(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
  // the light is computed in pieces between frames: all at once it would take about 0.1 seconds and the scroll would stutter
  const lamps = light(at).then(v => { bind(4, gl.createTexture()!); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LW, LH * BANDS, 0, gl.RGBA, gl.FLOAT, v); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR); lit = true }).catch(() => {})
  const FILES = ['street-signs.webp', 'street-shop.jpg', 'street-window.jpg', 'street-0071.jpg']
  const pics = shelf(gl, FILES.length, i => bitmap(DIR + FILES[i]), (im, unit, t) => {
    bind(unit, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); set(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (aniso) set(aniso.TEXTURE_MAX_ANISOTROPY_EXT, LITE ? 2 : 8)      // the facades are seen almost along their plane
  })
  const loaded = Promise.all([lamps, pics.take()]).then(() => {})

  return {
    loaded, take: pics.take, drop: pics.drop,
    ready(all = false) {
      if (!main && (all || job.ready())) {
        ;[main] = job.done()
        gl.useProgram(main.p); ['sg', 'shop', 'glass', 'ph', 'lm'].forEach((n, i) => gl.uniform1i(main!.u[n], i))
      }
      return !!main && lit && pics.full()
    },
    resize(w: number, h: number, dpr: number) { W = w; H = h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) },
    frame({ go: g, land, photo: [x, y, w, h], mx, my }: GatesView) {
      if (!main) return
      // the camera stops a little before the screen starts shrinking: there is time to look at the photo
      const go = clamp(g / 0.93, 0, 1), o = 1 - land, f0 = Math.max(W * 0.64, H * 1.02)
      // at the end of the flight the photo covers the whole screen together with its dissolved edges, the top of the head stands under the header; this also gives the place where the camera stops
      const full = Math.max(W * 1.14 / 0.75, H * 1.32), stop = TALL * f0 / full
      const s = go < 0.5 ? 2 * go * go : 1 - 2 * (1 - go) * (1 - go), z = mix(START, stop, mix(go, s, 0.6))
      const low = mix(H * 0.56, Math.max(H * 0.17 + (VY - CAP) * full, H * 0.56), sstep(0.45, 1, go))
      const cx = mix(x + w * VX, W * 0.5 - (0.5 - VX) * full * 0.75 * sstep(0.45, 1, go), o)
      // the screen shrinks to the sheet, and the photo is always wider than this window: the walls do not get into the sheet
      const ph = Math.max(Math.exp(mix(Math.log(h), Math.log(full), o)), (cx - x * land) / VX / 0.75, (W - (W - x - w) * land - cx) / (1 - VX) / 0.75), f = f0 * ph / full
      const cy = mix(y + h * VY, low, o), walk = o * (1 - go)
      const eye = [mx * 0.24 * o + Math.sin(z * 0.7) * 0.05 * walk, EYE - my * 0.1 * o + Math.sin(z * 2.2) * 0.014 * walk, z], n = 0.06, far = 90
      // the gaze after the pointer moves the camera while the photo stays in place: the shift of the screen brings it back
      const sx = cx + eye[0] * f / z, sy = cy - (eye[1] - EYE) * f / z
      const PV = mul(new Float32Array([2 * f / W, 0, 0, 0, 0, 2 * f / H, 0, 0, -(sx / W * 2 - 1), -(1 - sy / H * 2), -(far + n) / (far - n), -1, 0, 0, -2 * far * n / (far - n), 0]),
        new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -eye[0], -eye[1], -eye[2], 1]))
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0.012, 0.012, 0.018, 1); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.bindVertexArray(vao); gl.useProgram(main.p); gl.uniformMatrix4fv(main.u.PV, false, PV); gl.uniform3fv(main.u.eye, eye)
      gl.uniform1f(main.u.fea, 1 - sstep(0.3, 0.8, clamp(land, 0, 1)))
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, geo.I.length, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND)
    },
    error: () => gl.getError(),
  }
}
