import * as THREE from 'three';
import { reliefMap } from '../world/bedrock.mjs';

// A fluted, tapered plasma envelope. Local -Z is the leading edge.
// Lighting follows the actual helical ridges as the projectile spins.
export function lanceShell(length, radius, sections = 28) {
  const segments = 18;
  const g = new THREE.PlaneGeometry(1,1,segments,sections);
  const pos = g.attributes.position;
  for (let j=0; j<=sections; j++) {
    const t = j/sections, fade = Math.sin(Math.PI*t);
    const r = radius*(.053 + Math.pow(Math.max(0,fade),.62)*(1.35-.76*t));
    for (let i=0; i<=segments; i++) {
      const a = (i/segments + t*1.1)*Math.PI*2;
      const width = r*(1+.17*Math.cos(Math.PI*6*i/segments));
      pos.setXYZ(j*(segments+1)+i,width*Math.cos(a),width*Math.sin(a),length*(t-.5));
    }
  }
  g.computeVertexNormals();
  return g;
}

export function plasmaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value:new THREE.Color(0x55eaff) }, phase:{value:0} },
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec3 n, eye;
      varying vec2 coords;
      uniform float phase;
      void main(){
        n = normalMatrix*normal;
        coords=uv;
        vec3 p=position;
        float node=sin(uv.y*24.-phase*1.8);
        p.xy*=1.+.087*node*sin(uv.y*3.14159);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 n, eye;
      varying vec2 coords;
      uniform float phase;
      uniform vec3 tint;
      void main(){
        float edge=1.-abs(dot(normalize(n),normalize(eye)));
        float front=coords.y;
        float pulse=pow(.5+.5*cos(18.84956*coords.x),5.);
        float speed=.5+.5*cos(18.*front-phase);
        vec3 col=tint*(1.35+pulse*1.8+speed*.6)+vec3(pulse*speed*.69);
        float alpha=(.08+.26*edge+.36*pulse)*smoothstep(.02,.60,front);
        float helix=pow(.5+.5*cos(coords.x*12.56637+front*17.+phase*1.4),12.);
        float tip=smoothstep(.81,.985,front);
        float core=pow(max(0.,1.-edge),3.)*smoothstep(.32,.82,front);
        col+=vec3(.81,.93,1.)*(.57*helix+tip+.84*core);
        gl_FragColor=vec4(col,alpha*(.69+.45*speed)+.21*core+.11*helix*front);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Compact active lobes into one instanced draw. A plume expands under drag,
// rolls upward and cools from an incandescent core to a torn smoke edge.
export class BlastVolume extends THREE.InstancedMesh {
  constructor(capacity=14) {
    const g = new THREE.IcosahedronGeometry(1,3);
    const phases = new THREE.InstancedBufferAttribute(new Float32Array(capacity*9*4),4);
    g.setAttribute('lifeSeed',phases.setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, uniforms:{smokeMap:reliefMap},
      vertexShader:`
        attribute vec4 lifeSeed;
        varying vec3 flow, n, eye;
        varying float age,charge,wreck;
        void main() {
          age=lifeSeed.x;
          charge=lifeSeed.z;wreck=lifeSeed.w;
          float a=age*5.+lifeSeed.y;
          flow=position*2.6+vec3(a,-age*3.,lifeSeed.y);
          float lobe=sin(3.*flow.x+sin(flow.y))*sin(flow.y*2.+a)*cos(2.7*flow.z);
          vec3 p=position*(1.+lobe*.21);
          n=normalMatrix*normal;
          vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
          eye=-mv.xyz;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        uniform sampler2D smokeMap;
        varying vec3 flow, n, eye;
        varying float age,charge,wreck;
        void main() {
          vec3 p=flow+sin(flow.zxy*2.1)*.45;
          float swirl=dot(sin(p*3.)*cos(p.yzx*2.3),vec3(.26))+.12*sin(dot(p,vec3(11.,9.,6.)));
          float facing=clamp(dot(normalize(n),normalize(eye)),0.,1.);
          // Thin folded flame sheets tear into cinders as the exterior cools.
          float curl=sin(7.2*p.x+sin(p.z*11.))*sin(8.8*p.y+2.3*swirl);
          float heat=.92-age*1.35+.51*swirl+.14*curl+.22*facing;
          float crack=1.-smoothstep(.02,.13,abs(swirl-.17*curl));
          vec2 st=vec2(p.x+.45*p.z,p.y-.32*p.z);
          vec4 fold=texture2D(smokeMap,st*.092+age*vec2(.16,-.3));
          vec4 soot=texture2D(smokeMap,st*.39+vec2(fold.r,fold.b)*.18);
          float pockets=fold.r*.58+soot.b*.42;
          heat+=crack*.23*smoothstep(.08,.36,age)+.81*(pockets-.52);
          heat-=smoothstep(.38,.83,age)*.22;
          vec3 ash=mix(vec3(.036,.025,.042),vec3(.26,.17,.154),.45+.44*n.y);
          vec3 col=mix(ash,vec3(1.5,.125,.014),smoothstep(.12,.48,heat));
          col=mix(col,vec3(3.4,1.1,.035),smoothstep(.48,.80,heat));
          col=mix(col,vec3(4.1,2.2,.81),smoothstep(.94,1.38,heat));
          if(wreck>.5){
            // Incandescent filaments run between cooler folds of fuel.
            // Let the outer curls turn black before the core collapses.
            float fire=heat+.24*crack+1.36*(fold.r-.49)+.62*(soot.b-.5);
            fire-=.34*(1.-facing)+.24+.18*age;
            vec3 smoke=mix(vec3(.009,.009,.016),vec3(.16,.132,.114),
              clamp(.34+.3*n.y+.35*soot.r,0.,1.));
            col=mix(smoke,vec3(.69,.056,.005),smoothstep(.14,.47,fire));
            col=mix(col,vec3(1.8,.39,.018),smoothstep(.38,.81,fire));
            col=mix(col,vec3(3.15,1.75,.38),smoothstep(.81,1.32,fire));
            heat=fire;
          }
          float coverage=smoothstep(.0,.52,facing+.25*swirl)*(1.-smoothstep(.42,.98,age+.22*swirl));
          float sparks=smoothstep(.75,.97,soot.b)*smoothstep(.42,.77,age);
          col+=vec3(2.2,.47,.015)*sparks;
          vec3 discharge=vec3(.021,.13,.44)*max(0.,heat)*1.37
            + vec3(.13,1.35,2.87)*smoothstep(.27,.78,heat)
            + vec3(1.7,1.7,2.4)*smoothstep(.9,1.28,heat);
          col=mix(col,discharge,charge*smoothstep(.02,.33,heat));
          col*=.56+.84*fold.r+.29*soot.r;
          coverage*=smoothstep(.04,.48,pockets+.14*heat-.11*age);
          if(wreck>.5)coverage*=smoothstep(.17,.52,pockets+.46*facing+.38*swirl-.17*age);
          gl_FragColor=vec4(col,.84*coverage*smoothstep(5.,34.,eye.z));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    super(g,mat,capacity*9);
    this.name='Rolling combustion';
    this.frustumCulled=false;
    this.visible=false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count=0;
    this.slots=Array.from({length:capacity},()=>({age:1}));
    this.next=0;
    this.transform=new THREE.Matrix4();
  }

  ignite(x,y,z,radius,duration,budget,style=null) {
    const i=this.next;
    const b=this.slots[i];
    this.next=(i+1)%this.slots.length;
    b.x=x; b.y=y; b.z=z; b.r=radius; b.duration=duration; b.age=0;
    b.lobes=budget<.55 ? 4 : budget<.9 ? 6 : 9;
    b.seed=i*2.39996;
    b.charge=style?.charged?1:0;b.wreck=style?1:0;
    b.rise=style?.orbit?0:style?.rise??1;
    b.vx=style?.vx??0;b.vz=style?.vz??0;
    b.stretch=style?.stretch??1;
  }

  resetBursts() {
    for (const slot of this.slots) slot.age=1;
    this.next=this.count=0;
    this.visible=false;
  }

  advance(dt) {
    const phase=this.geometry.attributes.lifeSeed;
    let n=0;
    for (const b of this.slots) {
      if (b.age>=1) continue;
      b.age+=dt/b.duration;
      if (b.age>=1) continue;
      const t=b.age;
      const spread=b.r*(1-Math.exp(-5*t));
      for (let i=0; i<b.lobes; i++) {
        const a=b.seed+i*2.39996+.55*t;
        const y=1-2*(i+.5)/b.lobes;
        const d=i===0 ? 0 : spread*Math.sqrt(1-y*y);
        const r=b.r*(i===0 ? .80 : .34+.16*Math.sin(a*3.))*Math.min(1,.12+5.4*t)*(1+.48*t);
        this.transform.makeScale(r*b.stretch,r*(1+.29*t)/b.stretch,r);
        const drift=(1-Math.exp(-3*t))*b.duration/3;
        this.transform.setPosition(b.x+d*Math.cos(a)*b.stretch+b.vx*drift,
          b.y+(i ? spread*y : 0)+b.r*t*t*1.9*b.rise, b.z+d*Math.sin(a)+b.vz*drift);
        this.setMatrixAt(n,this.transform);
        phase.setXYZW(n++,t,a,b.charge,b.wreck);
      }
    }
    this.count=n;
    this.visible=n>0;
    if (n) this.instanceMatrix.needsUpdate=phase.needsUpdate=true;
  }
}
