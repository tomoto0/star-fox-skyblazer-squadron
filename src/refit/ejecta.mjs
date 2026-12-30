import * as T from 'three';
import { reliefMap } from '../world/bedrock.mjs';

const capacity=160;
// A curved strip follows each fragment's last fraction of a second. The
// whole group is drawn once. Matrix columns pack velocity, width, age,
// seed, lifetime, surface response and the world-space point of release.
export class Ejecta extends T.InstancedMesh {
  constructor(){
    const geo=new T.PlaneGeometry(2,1,1,14);
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      premultipliedAlpha:true,uniforms:{grain:reliefMap},
      vertexShader:`
        varying vec4 path;
        varying vec3 hue;
        varying float kind;
        varying float depth;
        vec3 track(vec3 v,float t,float g){
          float drag=kind==1.?1.48:.73;
          return v*((1.-exp(-drag*t))/drag)+vec3(0.,.5*g*t*t,0.);
        }
        void main(){
          vec3 v=instanceMatrix[0].xyz;
          float w=instanceMatrix[0].w;
          float age=instanceMatrix[1].x;
          float progress=age/instanceMatrix[1].y;
          float seed=instanceMatrix[1].z;
          kind=instanceMatrix[1].w;
          float gravity=instanceMatrix[2].x;
          vec3 start=instanceMatrix[3].xyz;
          float u=uv.y;
          float tail=kind==0.?.043:kind==1.?.39:.21;
          float t=max(0.,age-tail)*(1.-u)+age*u;
          if(kind==2.)t=u*(.082+.095*sin(progress*2.3));
          vec4 mv=modelViewMatrix*vec4(start+track(v,t,gravity),1.);
          vec3 tangent=mat3(modelViewMatrix)*(track(v,t+.009,gravity)-track(v,t,gravity));
          vec2 screen=tangent.xy-tangent.z*mv.xy/min(-.01,mv.z);
          vec2 perp=vec2(-screen.y,screen.x)/max(.0001,length(screen));
          float jitter=sin(17.*seed+u*16.+age*6.)*.52+sin(u*27.-seed*9.)*.31;
          if(kind==2.)mv.xy+=perp*(jitter+sin(seed+u*144.+floor(age*44.)))*sin(u*3.14159)*1.64;
          if(kind==1.)mv.xy+=perp*jitter*(1.-u)*w*.86;
          float extent=kind==1.?.17+1.19*(1.-u):kind==3.?.26+.78*u:.21+.79*sqrt(u);
          mv.xy+=perp*position.x*extent*w;
          depth=-mv.z;
          gl_Position=projectionMatrix*mv;
          path=vec4(position.x,u,progress,seed);
          hue=instanceColor;
        }`,
      fragmentShader:`
        uniform sampler2D grain;
        varying vec4 path;
        varying vec3 hue;
        varying float kind;
        varying float depth;
        void main(){
          float x=abs(path.x),u=path.y,t=path.z;
          float fade=(1.-smoothstep(.39,1.,t))*smoothstep(8.,42.,depth);
          float core=1.-smoothstep(.0,1.,x);
          float tip=smoothstep(.86,1.,u);
          float mask=smoothstep(0.,.21,u)*(1.-smoothstep(.94,1.,u));
          float alpha=0.;
          vec3 col;
          if(kind==1. || kind==3.){
            vec4 grit=texture2D(grain,vec2(.094*path.x,u*.49+t*.09)+path.w);
            float mist=smoothstep(.17,.88,grit.r+.21*grit.b+.42*core-.28*x);
            alpha=mist*mask*fade*(.64+.25*core);
            float ember=pow(u,5.)*(1.-smoothstep(.23,.75,t));
            if(kind==3.){
              col=mix(vec3(.22,.52,.64),vec3(.97,1.2,1.4),grit.b+.4*u)*alpha;
            }else{
              col=mix(vec3(.009,.011,.016),vec3(.165,.142,.127),.7*grit.r+.22*path.x)*alpha;
              col+=(hue*1.65+vec3(.32,.22,.11))*ember*fade*core;
            }
          }else{
            float jet=kind==2.?mask:pow(u,.71)*(1.-tip*.84);
            col=(hue*1.52+.88*vec3(1.,.91,.82)*core)*fade*core*jet;
          }
          gl_FragColor=vec4(col,alpha);
          #include <colorspace_fragment>
        }`
    });
    super(geo,mat,capacity);
    this.name='Ballistic sparks and vapour';
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.visible=this.frustumCulled=false;
    this.head=this.count=0;
    this.slots=Array.from({length:capacity},()=>({life:0,tint:new T.Color()}));
  }
  launch(x,y,z,kind,number,speed,width,life,color,budget,gravity,side=0,up=0) {
    const total=Math.max(2,Math.round(number*budget));
    for(let i=0;i<total;i++){
      const k=this.head++, s=this.slots[k%capacity];
      const a=k*2.39996, d=.5+.5*Math.sin(17.21*k+.12);
      const v=(.64+.51*d)*speed;
      s.vx=v*(Math.cos(a)+side);
      s.vy=v*((kind===3?Math.abs(Math.sin(a)):Math.sin(a))*.89+up);
      s.vz=v*(Math.sin(k*4.751)*.85+(kind===0?.38:0));
      s.x=x;s.y=y;s.z=z;s.kind=kind;s.gravity=gravity;
      s.width=width*(.72+.38*d);
      s.age=0;s.life=life*(.76+.4*d);s.seed=(k*.7949)%1;
      s.tint.set(color);
    }
  }
  clearBursts(){
    this.visible=false;
    this.head=this.count=0;
    for(const s of this.slots)s.life=0;
  }
  advance(dt,scroll) {
    let n=0;
    const a=this.instanceMatrix.array;
    for(const s of this.slots) {
      if(!s.life)continue;
      s.age+=dt;
      if(s.age>=s.life){s.life=0;continue;}
      // Foam travels with the water. A broken aircraft has its own momentum.
      if(s.kind===3)s.z+=scroll*dt;
      const i=n*16;
      a[i]=s.vx;a[i+1]=s.vy;a[i+2]=s.vz;a[i+3]=s.width;
      a[i+4]=s.age;a[i+5]=s.life;a[i+6]=s.seed;a[i+7]=s.kind;
      a[i+8]=s.gravity;a[i+12]=s.x;a[i+13]=s.y;a[i+14]=s.z;
      this.setColorAt(n++,s.tint);
    }
    this.count=n;
    this.visible=n>0;
    if(n)this.instanceMatrix.needsUpdate=this.instanceColor.needsUpdate=true;
  }
}
