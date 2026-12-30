import * as T from 'three';
import {reliefMap} from '../world/bedrock.mjs';

const segments=56, splashes=7, spokes=52, width=6;
const profiles={water:0,lava:1,ice:2,rock:3};
const row=()=>({x:0,z:0,age:1,strength:0,birth:0,speed:0,seed:0,kind:0,cut:false});

// Positions follow the scrolling ground, not the camera or the ship. One
// buffer holds both wing wakes and all the radial sheets from water impacts.
export class GroundWash extends T.Mesh {
  constructor(){
    const g=new T.BufferGeometry(),cap=(segments*2+splashes*(spokes+1))*width;
    for(const [name,size] of [['position',3],['flow',4]]){
      g.setAttribute(name,new T.BufferAttribute(new Float32Array(cap*size),size).setUsage(T.DynamicDrawUsage));
    }
    g.setIndex(new T.BufferAttribute(new Uint16Array(cap*6),1).setUsage(T.DynamicDrawUsage));
    g.setDrawRange(0,0);
    const m=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      uniforms:{mineral:reliefMap},
      vertexShader:`
        attribute vec4 flow;
        varying vec4 f;
        void main(){
          f=flow;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec4 f;
        uniform sampler2D mineral;
        void main(){
          vec2 uv=vec2(f.x,f.y);
          vec4 foam=texture2D(mineral,uv*vec2(.87,.69));
          vec4 detail=texture2D(mineral,uv*vec2(2.3,2.8)+foam.rg*.16);
          float lace=smoothstep(.22,.74,foam.b*.72+detail.b*.56);
          float drops=smoothstep(.51,.8,detail.r*.72+foam.g*.49);
          float density=f.z*(.16+.54*lace+.61*drops);
          vec3 c=mix(vec3(.079,.42,.57),vec3(.92,1.15,1.35),lace+.19*drops);
          if(f.w>.5&&f.w<1.5){
            float ember=smoothstep(.25,.82,foam.b*.61+detail.r*.49);
            c=mix(vec3(.55,.031,.003),vec3(2.5,1.13,.11),ember);
            density*=.28+1.1*ember;
          }else if(f.w>1.5){
            c=f.w>2.5?mix(vec3(.41,.17,.047),vec3(1.,.69,.32),lace)
                     :mix(vec3(.51,.79,1.),vec3(.93,.98,1.1),lace);
            density*=.61;
          }
          gl_FragColor=vec4(c,clamp(density,0.,.9));
          #include <colorspace_fragment>
        }`
    });
    super(g,m);
    this.name='Wing wash and impact spray';
    this.frustumCulled=false;
    this.renderOrder=2;
    this.path=Array.from({length:segments},row);
    this.hits=Array.from({length:splashes},row);
    this.clearWash();
  }

  clearWash(){
    this.visible=this.contact=false;
    this.time=this.head=this.next=this.used=0;
    this.geometry.setDrawRange(0,0);
    for(const p of this.path)p.age=1;
    for(const h of this.hits)h.age=1;
  }

  burst(x,z,floor,large=false){
    if(floor!=='water'&&floor!=='lava')return;
    const h=this.hits[this.next++%splashes];
    h.x=x;h.z=z;h.age=0;
    h.kind=profiles[floor];h.strength=large?1.55:1;
    h.seed=x*.42+z*.31;
  }

  // Stitch only adjacent live rows. Use the same winding on the closed
  // radial sheet, including the duplicated final row at 2 pi.
  stitch(start){
    const index=this.geometry.index.array;
    for(let k=start;k<start+width-1;k++){
      const j=this.used;
      index[j]=k;index[j+1]=k+width;index[j+2]=k+1;
      index[j+3]=k+1;index[j+4]=k+width;index[j+5]=k+width+1;
      this.used+=6;
    }
  }

  advance(dt,scroll,ship,floor,budget=1){
    const geo=this.geometry,p=geo.attributes.position,f=geo.attributes.flow;
    let vertex=0;
    this.used=0;
    this.time+=dt;
    for(const h of this.path){
      if(h.age>=1)continue;
      h.age+=dt/.74;
      h.z+=scroll*dt;
    }
    const kind=profiles[floor];
    const low=!!ship && kind!==undefined && ship.y<12 && scroll>0;
    if(low && dt>0){
      const prev=this.path[this.head];
      // Keep a fixed time span at high refresh rates, with a live nose.
      if(!this.contact||prev.age>=1||this.time-prev.birth>=.012||prev.kind!==kind){
        this.head=(this.head+1)%segments;
        this.path[this.head].birth=this.time;
        this.path[this.head].cut=!this.contact;
      }
      const h=this.path[this.head];
      h.x=ship.x;h.z=ship.mesh.position.z+1.54;
      h.strength=Math.min(1,(12-ship.y)/7)*(.67+.33*Math.min(1,scroll/46));
      h.age=0;h.kind=kind;h.seed=this.time*1.72;
      h.speed=Math.min(1.74,scroll/46);
    }
    if(dt>0)this.contact=low;
    for(let side=-1;side<=1;side+=2){
      let prev=null;
      for(let j=0;j<segments;j++){
        const h=this.path[(this.head+segments-j)%segments],t=h.age;
        if(t>=1)break;
        const a=h.seed*21+side*.62;
        const rise=t*(1-t)*4;
        const spread=2.27+(.61+.39*h.speed)*t*14;
        const force=h.strength*(1-t*t)*Math.min(1,t*17);
        const arc=(.7+.17*Math.cos(a)+.15*Math.sin(a*2.7))*h.strength;
        const gap=prev && (prev.cut || Math.abs(prev.x-h.x)>14 || Math.abs(prev.z-h.z)>11 || prev.kind!==h.kind);
        if(prev&&!gap)this.stitch(vertex-width);
        for(let k=0;k<width;k++){
          const u=k/(width-1),ridge=Math.sin(Math.PI*u);
          const x=h.x+side*(spread+(u-.4)*(2.17+t*5.9)+.36*Math.sin(a));
          const y=.36+arc*rise*(.42+2.85*ridge)*(.62+.38*h.speed);
          p.setXYZ(vertex,x,y,h.z+u*t*1.9);
          f.setXYZW(vertex++,u,h.seed,force*ridge*.85,h.kind);
        }
        prev=h;
      }
    }
    for(const h of this.hits){
      if(h.age>=1)continue;
      h.age+=dt/(h.kind?.9:.74);
      h.z+=scroll*dt;
      if(h.age>=1||h.z>32){h.age=1;continue;}
      const t=h.age;
      const count=budget<.63?spokes/2:spokes;
      for(let j=0;j<=count;j++){
        const a=(j%count)*2*Math.PI/count,c=Math.cos(a),s=Math.sin(a);
        const spray=.72+.19*Math.cos(7*a+h.seed)+.11*Math.sin(13*a);
        const height=h.strength*(h.kind?8.7:12.9)*spray*4*t*(1-t);
        if(j)this.stitch(vertex-width);
        for(let k=0;k<width;k++){
          const u=k/(width-1);
          const r=h.strength*(2.6+12*t+u*u*(2+4.1*t))*spray;
          p.setXYZ(vertex,h.x+c*r,.28+height*u,h.z+s*r);
          const fade=Math.min(1,t*22)*(1-t*t)*(1-u**4);
          f.setXYZW(vertex++,u,6*j/count+t*.79,fade,h.kind);
        }
      }
    }
    this.visible=this.used>0;
    geo.setDrawRange(0,this.used);
    if(this.visible)for(const a of [p,f,geo.index]){
      a.clearUpdateRanges();
      a.addUpdateRange(0,a===geo.index?this.used:a.itemSize*vertex);
      a.needsUpdate=true;
    }
  }
}
