import * as THREE from 'three';
import { mat } from './sky.js';
import { L, HGL } from './land.js';
// Open water: swell from summed waves, colour from the real depth under it, foam where it meets the rocks.
export function makeSea() {
  const g = new THREE.PlaneGeometry(13600, 13600, 1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat({
    uniforms: L, transparent: true, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: HGL + `varying vec3 vW;
    void main(){ vec2 p=vW.xz; vec3 V=cameraPosition-vW; float far=length(V); V/=far; vec2 g=p/SIZE+.5; float dep=g.x<0.?40.:max(-hAt(p),0.); float px=far*far*.0011/max(cameraPosition.y-vW.y,1.);
      vec4 n1=texture2D(uNoise,p*.0021+uTime*.0008),n2=texture2D(uNoise,p*.011-uTime*.0021); vec2 q=p+(vec2(n1.r,n1.a)-.5)*46.+(vec2(n2.r,n2.b)-.5)*7.; vec2 s=vec2(0.); float h=0.,k=.085,a=.17,an=.35,lost=0.;
      for(int i=0;i<11;i++){ vec2 d=vec2(cos(an),sin(an)); float f=smoothstep(1.1,.35,px*k); float ph=dot(d,q)*k+uTime*sqrt(9.8*k)*.8; float e=exp(sin(ph)-1.); s+=d*a*e*cos(ph)*f*(.45+1.1*n1.b); h+=e*a*f; lost+=a*a*(1.-f); k*=1.47; an+=2.17+n1.g*.25; a*=.86; }
      float calm=smoothstep(0.,5.,dep)*.8+.2; s*=calm; vec3 n=normalize(vec3(-s.x,1.,-s.y)); float rough=sqrt(lost)*.5*calm;
      vec3 R=reflect(-V,n); R.y=abs(R.y)+rough*.35; R=normalize(R); float F=.02+.98*pow(1.-max(dot(n,V),0.),5.)/(1.+rough*5.); float sh=shadowAt(p); vec2 cg=vec2(uTime*.0011);
      float cs=mix(1.,smoothstep(.28,.62,texture2D(uNoise,p*.00042+cg).r),uCloud*.65)*sh; vec3 L0=uAmb*.8+uSunCol*max(uSun.y,.06)*.8*cs;
      vec3 deep=mix(vec3(.006,.050,.075),vec3(.012,.085,.095),n1.r),shal=vec3(.05,.33,.31),sand=vec3(.42,.36,.25); float t1=exp(-dep*.75),t2=exp(-dep*.13); vec3 c=mix(mix(deep,shal,t2),sand,t1*.75)*L0; c+=shal*h*.12*L0*pow(max(dot(-V,uSun)*.5+.5,0.),3.);
      vec3 sky=mix(skyBase(R),uAmb*.55+uHor*.45,.25*uCloud*smoothstep(.1,.5,R.y)); vec3 o=mix(c,sky,clamp(F,0.,1.));
      float pw=mix(900.,70.,clamp(rough*7.,0.,1.)); float sp=pow(max(dot(normalize(reflect(-V,normalize(n*vec3(1.,1.+rough,1.)))),uSun),0.),pw)*pw*.016; sp+=pow(max(dot(R,uSun),0.),28.)*.55; o+=uSunCol*min(sp,16.)*cs*(.3+F)*(uNight>.5?2.2:1.);
      float edge=n2.b*.7+n1.r*.5+texture2D(uNoise,p*.06+uTime*.004).b*.7; float w1=sin(dep*2.1+uTime*.85+n1.a*9.); float foam=smoothstep(1.25,.05,dep+(edge-.95)*1.7)+smoothstep(.62,1.,w1)*smoothstep(4.2,.5,dep)*smoothstep(.75,1.15,edge)*.9; foam+=smoothstep(1.02,1.3,h*1.05+n2.r*.5)*smoothstep(520.,60.,far)*.3*calm; float ft=texture2D(uGround,p*.35+uTime*.006).r; foam=clamp(foam,0.,1.)*smoothstep(.30,.62,texture2D(uNoise,p*.031-uTime*.003).a+foam*.3)*smoothstep(.25,.62,ft+foam*.35);
      o=mix(o,vec3(.86,.9,.92)*(uAmb*.9+uSunCol*.33*cs),foam*.9); o+=headLight(vW,n)*.02; gl_FragColor=vec4(fogged(o,vW),clamp(max(smoothstep(.0,.55,dep),foam),0.,1.)); }`
  }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
