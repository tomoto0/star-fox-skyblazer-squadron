import * as THREE from 'three';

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

export function plasmaMaterial(charge = false) {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value:new THREE.Color(0x55eaff) }, phase:{value:0} },
    defines: charge ? { CHARGE: 1 } : {},
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec3 local, n, eye;
      varying vec2 coords;
      uniform float phase;
      void main(){
        local = position;
        n = normalMatrix*normal;
        coords=uv;
        vec3 p=position;
        #ifdef CHARGE
          p*=1.+.055*sin(phase+position.y*8.)*sin(position.z*6.+phase*.47);
        #endif
        vec4 mv=modelViewMatrix*vec4(p,1.);
        eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 local, n, eye;
      varying vec2 coords;
      uniform float phase;
      uniform vec3 tint;
      void main(){
        float edge=1.-abs(dot(normalize(n),normalize(eye)));
        #ifdef CHARGE
          vec3 p=normalize(local);
          float stream=sin(7.*p.z+phase*.6+3.*p.y)+sin(9.*p.x-phase+3.*p.z);
          float veins=exp(-6.*abs(stream));
          vec3 col=tint*(.45+2.*edge+veins*2.4)+vec3(.10+veins*.75);
          float alpha=.46+edge*.32;
        #else
          float front=coords.y;
          float pulse=pow(.5+.5*cos(18.84956*coords.x),5.);
          float speed=.5+.5*cos(18.*front-phase);
          vec3 col=tint*(1.35+pulse*1.8+speed*.6)+vec3(pulse*speed*.69);
          float alpha=(.08+.26*edge+.36*pulse)*smoothstep(.02,.60,front);
        #endif
        gl_FragColor=vec4(col,alpha);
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
    const phases = new THREE.InstancedBufferAttribute(new Float32Array(capacity*9*2),2);
    g.setAttribute('lifeSeed',phases.setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`
        attribute vec2 lifeSeed;
        varying vec3 flow, n, eye;
        varying float age;
        void main() {
          age=lifeSeed.x;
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
        varying vec3 flow, n, eye;
        varying float age;
        void main() {
          vec3 p=flow+sin(flow.zxy*2.1)*.45;
          float swirl=dot(sin(p*3.)*cos(p.yzx*2.3),vec3(.26))+.12*sin(dot(p,vec3(11.,9.,6.)));
          float facing=clamp(dot(normalize(n),normalize(eye)),0.,1.);
          float heat=1.-age*1.25+.32*swirl+.15*facing;
          vec3 ash=mix(vec3(.036,.025,.042),vec3(.26,.17,.154),.45+.44*n.y);
          vec3 col=mix(ash,vec3(1.5,.125,.014),smoothstep(.12,.48,heat));
          col=mix(col,vec3(3.4,1.1,.035),smoothstep(.48,.80,heat));
          col=mix(col,vec3(5.,3.,1.1),smoothstep(.84,1.26,heat));
          float coverage=smoothstep(.0,.52,facing+.25*swirl)*(1.-smoothstep(.42,.98,age+.22*swirl));
          gl_FragColor=vec4(col,.86*coverage);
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

  ignite(x,y,z,radius,duration,budget) {
    const i=this.next;
    const b=this.slots[i];
    this.next=(i+1)%this.slots.length;
    b.x=x; b.y=y; b.z=z; b.r=radius; b.duration=duration; b.age=0;
    b.lobes=budget<.55 ? 4 : budget<.9 ? 6 : 9;
    b.seed=i*2.39996;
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
        this.transform.makeScale(r,r*(1+.29*t),r);
        this.transform.setPosition(b.x+d*Math.cos(a), b.y+(i ? spread*y : 0)+b.r*t*t*1.9, b.z+d*Math.sin(a));
        this.setMatrixAt(n,this.transform);
        phase.setXY(n++,t,a);
      }
    }
    this.count=n;
    this.visible=n>0;
    if (n) this.instanceMatrix.needsUpdate=phase.needsUpdate=true;
  }
}
