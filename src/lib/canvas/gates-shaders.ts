// Shaders of the gates (gates.ts). Wood, floor and forest are drawn with noise; the photo is stretched over the corridor as a projection from the point where the camera stood.
import type { Source } from './d3gl'

/** The camera of the photo: size in pixels, focal length, vanishing point and eye height in metres */
export const PW = 1440, PH = 1920, FX = 1387, VX = 776, VY = 871, EY = 1.54

/** the gates into the shadow map of the sun */
export const SHADOW: Source = { vs: 'in vec3 p;uniform mat4 L;void main(){gl_Position=L*vec4(p,1);}', fs: 'void main(){}' }

/** M is the material: 0 wood, 1 black base, 2 stone, 3 ground, 4 forest, 5 photo, 6 figure */
export const GATES: Source = {
  vs: `in vec3 p,n;in float m;in vec2 uv;uniform mat4 PV;out vec3 w,N;flat out float M;out vec2 U;void main(){w=p;N=n;M=m;U=uv;gl_Position=PV*vec4(p,1);}`,
  fs: `in vec3 w,N;flat in float M;in vec2 U;uniform vec3 eye,sun;uniform float fea;uniform mat4 L;uniform sampler2DShadow sm;uniform sampler2D ph,her;out vec4 o;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 if(M>5.5){o=texture(her,U);o.rgb*=o.a>0.?1.:0.;if(o.a<.02)discard;return;}
 if(M>4.5){vec2 q=vec2(${VX}.+w.x/-w.z*${FX}.,${VY}.+(${EY}-w.y)/-w.z*${FX}.)/vec2(${PW}.,${PH}.);vec2 g=min(q,1.-q)*vec2(1440.,1920.);if(min(g.x,g.y)<(ign(gl_FragCoord.xy)*.9+.05)*70.*fea)discard;o=vec4(texture(ph,q).rgb,1);return;}
 vec3 v=normalize(eye-w),n=normalize(N);if(dot(n,v)<0.)n=-n;
 vec3 q=(L*vec4(w+n*.012,1)).xyz*.5+.5;float a=ign(gl_FragCoord.xy)*6.283,s=0.;
 for(int i=0;i<12;i++){float t=a+float(i)*2.39996,r=sqrt((float(i)+.5)/12.)*.0014;s+=texture(sm,vec3(q.xy+vec2(cos(t),sin(t))*r*vec2(1.,1.),q.z-.0012));}s/=12.;
 vec3 pr=w-sun*(w.y/sun.y);float dap=smoothstep(.43,.56,fb(pr.xz*1.15+3.)) ;dap*=.75+.25*smoothstep(.35,.6,fb(pr.xz*7.));
 float sl=max(dot(n,sun),0.)*s*dap;
 float hgt=clamp(w.y/3.,0.,1.),z=length(w-eye);vec3 c;float gloss=0.;
 if(M<.5){float g=fb(vec2(U.x*34.,U.y*1.6)),g2=fb(vec2(U.x*7.,U.y*.7+9.));float tone=.8+.35*fract(floor(U.x)*.37);c=mix(vec3(.60,.125,.045),vec3(.74,.215,.07),g2)*tone*(.84+.3*g);c*=1.-.55*smoothstep(.62,.86,fb(vec2(U.x*60.,U.y*.9)))*.5;gloss=.5;}
 else if(M<1.5){float ring=smoothstep(.012,.0,abs(fract(w.y*4.2)-.5)*.24);c=vec3(.055,.05,.05)*(1.+.7*fb(U*9.))+ring*.02;gloss=.28;}
 else if(M<2.5)c=vec3(.27,.235,.20)*(.5+.8*fb(w.xz*13.+w.y*9.));
 else if(M<3.5){float path=1.-smoothstep(.74,.80,abs(w.x));float j=smoothstep(.012,.004,abs(fract(w.z/1.7)-.5)*1.7);vec3 st=vec3(.30,.215,.18)*(.62+.6*fb(w.xz*5.))*(.9+.2*h2(floor(w.xz*160.)))*(1.-.5*j);vec3 so=vec3(.17,.115,.085)*(.35+1.1*fb(w.xz*17.));c=mix(so,st,path);}
 else{float f=fb(vec2(w.z*1.7,w.y*1.3)),b=smoothstep(.60,.80,fb(vec2(w.z*4.3+5.,w.y*3.7)));c=mix(vec3(.012,.017,.010),vec3(.10,.135,.05),f*f*1.4)+b*vec3(.55,.62,.30)*smoothstep(1.,5.,w.y)*.8;o=vec4(pow(c,vec3(.75)),1);return;}
 // ambient light: from the side through the gaps and from above, darker near the floor; red reflects in red
 float occ=mix(.34,1.,smoothstep(0.,1.6,w.y))*mix(1.,.55,smoothstep(2.3,3.2,w.y));
 float open=1.;if(M<2.5&&abs(w.x)>.86&&w.y<2.6){float inn=dot(n,vec3(-sign(w.x),0.,0.));open=mix(.10,1.,smoothstep(-.15,.95,inn));} // it is dark between the posts
 else if(M<.5)open=mix(.42,.9,abs(n.z));
 vec3 amb=vec3(.40,.35,.33)*(.55+.45*max(n.z,0.)+.25*max(n.y,0.))*occ*open+vec3(.16,.035,.012)*occ*(.4+.6*open);
 vec3 r=reflect(-v,n);float fr=.05+.95*pow(1.-clamp(dot(n,v),0.,1.),4.);
 // a highlight on the lacquer: a narrow vertical strip from the gap ahead and the sky
 float st=smoothstep(.80,.97,-r.z)*.5+smoothstep(.72,.97,abs(r.x))*.8;st*=.35+.9*fb(vec2(U.x*3.,w.y*1.1+4.));
 vec3 col=c*amb*1.30+c*sl*vec3(5.8,6.3,4.2)+vec3(1.,.78,.44)*sl*.34+gloss*st*vec3(.70,.50,.42)*(.07+fr*.8)*occ*open;
 col=mix(col,vec3(.055,.028,.018),1.-exp(-z*.075));
 col=col/(1.+max(max(col.r,col.g),col.b)*.28)*1.24;
 o=vec4(pow(clamp(col,0.,1.),vec3(.80)),1);}`,
}
