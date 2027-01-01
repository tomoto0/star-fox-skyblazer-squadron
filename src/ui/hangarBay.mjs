import * as T from 'three';
import { releaseTree } from '../core/release.mjs';

// A continuous deck, a bevelled turntable and a cylindrical service gallery.
// The light strips are part of their surfaces. No shadow map or bloom pass.
const vertex=`
  varying vec3 bay;
  void main() {
    vec4 p=modelMatrix*vec4(position,1.);
    bay=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;
const common=`
  varying vec3 bay;
  uniform vec3 signal;
  uniform float yaw;
  float line(float v,float w) {
    return 1.-smoothstep(w,w+max(.0002,fwidth(v)),abs(v));
  }
  float noiseAt(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float cell(float v){return abs(fract(v+.5)-.5);}
  void main(){
    float a=atan(bay.x,bay.z)/6.2831853;
    float r=length(bay.xz);
    vec3 col;
`;
const deck=`
    float panels=a*24.;
    float seams=line(cell(panels),.004)*smoothstep(2.,4.,r);
    float grain=noiseAt(floor(bay.xz*vec2(95.,198.)));
    float pool=exp(-.018*r*r);
    col=mix(vec3(.008,.018,.038),vec3(.065,.115,.19),pool);
    col*=.85+.1*grain+.11*noiseAt(vec2(floor(panels),floor(r*.8)));
    col*=1.-seams*.58;
    col+=vec3(.02,.037,.05)*line(cell(panels-.012),.002)*smoothstep(3.,5.,r);
    col*=1.-.42*line(cell(r*.8),.007);
    float rail=line(r-7.65,.17)+line(r-6.84,.055);
    col*=1.-rail*.79;
    col+=vec3(.12,.18,.23)*(line(r-7.43,.023)+line(r-6.98,.01)+line(r-9.34,.022));
    // Fine graduations, inset locks and interrupted perimeter lights.
    float ticks=line(cell(a*180.),.052)*line(r-7.16,.064);
    float cut=1.-smoothstep(.433,.451,cell(panels));
    float lamps=line(r-7.65,.049)*cut;
    float locator=line(r-6.88,.033)*line(cell(a*6.+.5),.12);
    col+=vec3(.25,.42,.55)*ticks;
    col+=mix(signal,vec3(.74,.92,1.),.21)*(1.9*lamps+locator);
    col+=signal*(.27*exp(-5.*abs(r-7.65))+.04*exp(-2.*abs(r-6.88)));
    col+=vec3(.69,.32,.055)*line(r-8.36,.14)*line(cell(panels*6.+r*1.6),.24)*line(cell(a*6.),.1);
    col+=vec3(.08,.17,.24)*exp(-.42*abs(r-10.3))*line(cell(a*18.),.19);
    col+=vec3(.25,.47,.63)*line(r-10.62,.075)*cut;
    // Two soft occlusion lobes under the hull and the span, in aircraft space.
    vec2 p=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*(bay.xz-vec2(.23,.35));
    col*=1.-.87*exp(-dot(p*p,vec2(.31,.055)));
    col*=1.-.81*exp(-dot(p*p,vec2(.045,.49)));
    col+=signal*.19*exp(-.35*p.x*p.x-.41*pow(abs(p.y-4.1),2.));
    col=mix(col,vec3(.006,.015,.033),smoothstep(5.,16.,r)*.77);
`;
const gallery=`
    float x=a*21., y=bay.y+2.37, u=cell(x);
    float bayLight=smoothstep(1.,4.,y);
    float frame=smoothstep(.36,.38,u);
    col=mix(vec3(.015,.038,.078),vec3(.051,.103,.17),bayLight);
    col+=vec3(.092,.173,.268)*exp(-.078*abs(y-5.)*abs(y-5.))*(1.-frame);
    col*=1.-frame*.76;
    col*=1.-.42*line(cell(y*.52),.009);
    col+=vec3(.19,.44,.63)*line(u-.375,.009)*bayLight;
    col+=vec3(.25,.58,.78)*line(y-1.55,.036)*(1.-frame);
    col+=vec3(.32,.64,.91)*line(y-7.8,.126)*(1.-frame);
    col+=vec3(.69,.24,.035)*line(y-.72,.07)*line(u-.443,.015);
    col+=vec3(.27,.57,.94)*exp(-7.*abs(y-1.55));
    col*=.48+.42*smoothstep(.1,.52,abs(a));
    col+=vec3(.023,.059,.11)*bayLight;
`;
function surface(code,uniforms){
  return new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:vertex,
    fragmentShader:common+code+`
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`});
}

// Studio softboxes reflected in the glass and metallic leading edges.
// A single environment is shared across every fighter in an open Hangar.
function studio(){
  const w=128,h=64,pixels=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h;
    const strip=(v>.62&&v<.70&&x%32<24)||(v>.82&&v<.91&&x%40<20);
    const window=v>.43&&v<.52&&x%12<9;
    const light=strip ? 230 : window ? 128 : v>.5 ? 29 : 9;
    pixels.set([light*.81,light,Math.min(255,light*1.18),255],(y*w+x)*4);
  }
  const tex=new T.DataTexture(pixels,w,h);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function buildBay(scene){
  const uniforms={signal:{value:new T.Color(0x53dfff)},yaw:{value:0}};
  const group=new T.Group();
  const profile=[[.001,0],[6.93,0],[7,-.07],[7.28,-.07],[7.4,-.015],
    [7.91,-.015],[8.12,-.19],[8.18,-.4],[8.32,-.49],[16.1,-.49]];
  const pad=new T.Mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),128),surface(deck,uniforms));
  pad.position.y=-2.29;
  const wall=new T.Mesh(new T.CylinderGeometry(16,16,15,96,1,true),surface(gallery,uniforms));
  wall.material.side=T.BackSide;
  wall.position.y=4.6;
  group.add(pad,wall);
  scene.add(group);
  scene.environment=studio();
  scene.environmentIntensity=.72;
  return {group,uniforms,dispose(){
    scene.environment.dispose();
    scene.environment=null;
    scene.remove(group);
    releaseTree(group);
  }};
}
