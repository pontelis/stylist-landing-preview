// Shaders of the canvas. One sheet serves for everything: a frame on the rail, an open pair, a lifted garment layer.

/** Vertices of a sheet. Scene coordinates are screen pixels from its centre, the camera is at a distance of uCam.z. */
export const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aUV;
uniform vec4 uTop, uBot;        // centre x, centre z, turn, width: at the top edge and at the bottom (the bottom lags, the sheet bends like cloth)
uniform vec3 uGeo;              // y of the top edge, height, full width
uniform vec3 uCam;              // W, H, camera distance
uniform vec2 uEye;              // the eye follows the pointer: camera shift in pixels
uniform vec2 uLift;             // the lift of a layer above the sheet: at the top edge and at the bottom
uniform vec2 uZoom;             // the finale: how many times the frame is shrunk and the height of the rail on the screen (from -1 to 1), it shrinks towards it
out vec2 vUV; out float vShade;
void main(){
  float s=pow(aUV.y,1.5);
  vec4 c=mix(uTop,uBot,s);
  float lx=(aUV.x-0.5)*c.w, lz=mix(uLift.x,uLift.y,s);
  float cs=cos(c.z), sn=sin(c.z);
  vec3 p=vec3(c.x+lx*cs+lz*sn, uGeo.x-aUV.y*uGeo.y, c.y-lx*sn+lz*cs);
  float dist=uCam.z-p.z, n=uCam.z*0.2, f=uCam.z*4.0;
  gl_Position=vec4((uEye.x*dist+(p.x-uEye.x)*uCam.z)*2.0/uCam.x, (uEye.y*dist+(p.y-uEye.y)*uCam.z)*2.0/uCam.y, (f+n)/(f-n)*dist-2.0*f*n/(f-n), dist);
  gl_Position.xy=vec2(gl_Position.x*uZoom.x, uZoom.y*dist+(gl_Position.y-uZoom.y*dist)*uZoom.x);
  vUV=vec2(0.5+(aUV.x-0.5)*c.w/uGeo.z, aUV.y); vShade=mix(0.84,1.0,cs);
}`

/** Pixels of a sheet: the photo, relief from the depth map, the layer mask, the shadow under a lifted garment. */
export const FS = `#version 300 es
precision highp float;
uniform sampler2D uTex, uDepth, uMask;
uniform float uFade, uShow; uniform vec3 uBg;   // uShow: how far the photo has appeared on the paper of the sheet
uniform vec3 uPar;              // xy: the shift of the gaze in uv over the whole depth of the relief, z: how open the sheet is
uniform vec4 uLayer;            // xyz: the mask channel of the lifted layer, w: 1 is a layer, 0 the sheet itself
uniform vec4 uShadow;           // xyz: the shadow of each channel's layer on the sheet, w: the shadow shift in uv
uniform vec4 uWin;              // which piece of the frame is on the sheet: the middle and how many times smaller than the frame it is (a large work, xl.ts; the others have the whole frame)
uniform vec3 uDim;              // a large work: the shadow under the header and under the bottom line, canvas height in pixels
in vec2 vUV; in float vShade; out vec4 o;
const vec3 PAPER=vec3(0.886,0.875,0.847);   // a sheet whose photo has not appeared yet
const float FOCUS=0.3;          // this depth stands still, what is nearer and farther moves apart
// Relief from a depth map: the gaze ray goes through layers of height until it hits the surface.
vec2 relief(vec2 uv){
  vec2 par=uPar.xy;
  if(dot(par,par)<1e-10) return uv;
  const int N=20; float dh=1.0/float(N);
  float h=1.0; vec2 p=uv+par*(1.0-FOCUS), dp=par*dh;
  float d=textureLod(uDepth,p,0.0).r, ph=h, pd=d;
  for(int i=0;i<N;i++){ if(d>=h) break; ph=h; pd=d; h-=dh; p-=dp; d=textureLod(uDepth,p,0.0).r; }
  float a=d-h, b=ph-pd;
  vec2 hit=p+dp*clamp(a/(a+b+1e-5),0.0,1.0);
  // the ray hit a cliff of depth: the background behind the edge of the figure has opened, take it a little farther away and do not stretch the edge
  return mix(hit,p+dp*4.0,smoothstep(0.04,0.12,d-pd));
}
void main(){
  vec2 q=relief(uWin.xy+(vUV-0.5)*uWin.zw*(1.0-0.04*uPar.z));
  vec3 c=mix(mix(PAPER,texture(uTex,q).rgb,uShow)*vShade,uBg,uFade);
  if(uDim.z>0.0){ float y=gl_FragCoord.y/uDim.z, a=smoothstep(0.80,1.0,y), b=smoothstep(0.34,0.0,y); c*=1.0-uDim.x*a*a-uDim.y*b*b; }
  if(uLayer.w>0.5){ float a=smoothstep(0.3,0.95,dot(texture(uMask,q).rgb,uLayer.xyz)); o=vec4(c*a,a); return; }
  // on the sheet under a lifted garment only the pale photo and the shadow of the garment stay. A silhouette in the colour of paper stuck out from under it as a white halo
  float sh=dot(textureLod(uMask,q-vec2(uShadow.w,uShadow.w*0.75),4.0).rgb,uShadow.xyz);
  c*=1.0-0.3*clamp(sh,0.0,1.0);
  o=vec4(c,1.0);
}`

/** Lines: the rail and the short hangers of the sheets. */
export const LVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; uniform vec3 uCam; uniform vec2 uEye, uZoom;
void main(){ float dist=uCam.z-aP.z, n=uCam.z*0.2, f=uCam.z*4.0;
  gl_Position=vec4((uEye.x*dist+(aP.x-uEye.x)*uCam.z)*2.0/uCam.x, (uEye.y*dist+(aP.y-uEye.y)*uCam.z)*2.0/uCam.y, (f+n)/(f-n)*dist-2.0*f*n/(f-n), dist);
  gl_Position.xy=vec2(gl_Position.x*uZoom.x, uZoom.y*dist+(gl_Position.y-uZoom.y*dist)*uZoom.x); }`

export const LFS = `#version 300 es
precision highp float; uniform vec4 uCol; out vec4 o; void main(){ o=uCol; }`

/**
 * The close-up: one rectangle on the screen. It is a curtain across the whole screen width (uRect) with a face strip in it, with relief.
 */
export const CVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aUV;
uniform vec4 uRect;             // left and top edge, width, height: screen pixels from the top left corner
uniform vec2 uScr;              // W, H
out vec2 vUV; out vec2 vS;
void main(){
  vec2 p=uRect.xy+aUV*uRect.zw;
  vUV=aUV; vS=p/uScr;
  gl_Position=vec4(p.x/uScr.x*2.0-1.0, 1.0-p.y/uScr.y*2.0, 0.0, 1.0);
}`

export const CFS = `#version 300 es
precision highp float;
uniform sampler2D uB, uDepth;
uniform vec2 uFitB;             // the share of the strip in x and y that fits the screen (a “cover” crop to the centre, with a margin for the relief)
uniform float uLag;             // how far (in shares of the screen) the picture lags behind its place: the parallax of the curtain
uniform vec2 uPar;              // the shift of the gaze in strip uv over the whole depth of the relief
uniform float uShade;           // darkening of the bottom under the caption and of a narrow band under the header
uniform float uPanW;            // the share of the screen width the photo takes (to the right of it is the paper with the series, closeup.ts)
in vec2 vUV; in vec2 vS; out vec4 o;
const float FOCUS=0.45;         // this depth (about the cheekbones) stands still
vec2 relief(vec2 uv){
  if(dot(uPar,uPar)<1e-10) return uv;
  const int N=24; float dh=1.0/float(N);
  float h=1.0; vec2 p=uv+uPar*(1.0-FOCUS), dp=uPar*dh;
  float d=textureLod(uDepth,p,0.0).r, ph=h, pd=d;
  for(int i=0;i<N;i++){ if(d>=h) break; ph=h; pd=d; h-=dh; p-=dp; d=textureLod(uDepth,p,0.0).r; }
  float a=d-h, b=ph-pd;
  vec2 hit=p+dp*clamp(a/(a+b+1e-5),0.0,1.0);
  // a cliff of depth (the edge of the figure): take the background a little farther away and do not stretch the edge
  return mix(hit,p+dp*3.0,smoothstep(0.05,0.14,d-pd));
}
void main(){
  vec2 s=vec2(vS.x/uPanW, vS.y-uLag);
  vec3 c=texture(uB,relief(0.5+(s-0.5)*uFitB)).rgb;
  float g=smoothstep(0.55,1.0,s.y), t=1.0-smoothstep(0.0,0.18,vS.y);   // the bottom under the caption (moves with the photo) and a narrow band under the header
  o=vec4(c*(1.0-uShade*(0.42*g*g+0.45*t*t)),1.0);
}`
