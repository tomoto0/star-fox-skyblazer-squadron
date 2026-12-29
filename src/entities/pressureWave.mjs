import * as THREE from 'three';
import { DRIFT } from '../game/ordnance.mjs';

// Each pulse is a set of continuous plasma filaments, not a spray of
// bullets. Build the flight-plane silhouette once per encounter. Distances
// are in rail coordinates, relative to the pilot at the instant of lock.
const pi=Math.PI;
const path=(n,at)=>Array.from({length:n+1},(_,i)=>at(i/n));
const line=(x,y,u,v)=>path(12,t=>[x+(u-x)*t,y+(v-y)*t]);
const arc=(r,start,end)=>path(32,t=>[r*Math.cos(start+t*(end-start)),r*Math.sin(start+t*(end-start))]);

export const fronts={
  3:{name:'REEF BREAKER',cue:'CLIMB OR DIVE',radius:2.3,
    paths:()=>[path(50,t=>[142*(t-.5),8*Math.sin(t*2*pi)])]},
  6:{name:'FLOODGATE',cue:'BANK LEFT OR RIGHT',radius:2.7,
    paths:()=>[-42,0,42].map(x=>path(24,t=>[x+6*Math.sin(t*2*pi),106*(t-.5)]))},
  9:{name:'LAVA FANG',cue:'FLY OVER THE FANGS',radius:2.6,
    paths:()=>[path(64,t=>[154*(t-.5),14*Math.sin(t*4*pi)])]},
  12:{name:'IRON LADDER',cue:'SLIP BETWEEN DECKS',radius:2.5,
    paths:()=>[-32,0,32].map(y=>line(-72,y-11,72,y+11))},
};
fullGame: Object.assign(fronts,{
  14:{name:'THORN CROWN',cue:'BREAK PAST PETALS',radius:2.5,
    paths:()=>[path(144,t=>{
      const a=2*pi*t, r=39*Math.sin(2*a);
      return [r*Math.cos(a),r*Math.sin(a)];
    })]},
  16:{name:'RIFT SPIRAL',cue:'THREAD THE SPIRAL',radius:2.4,
    paths:()=>[path(126,t=>[61*t*Math.cos(3.4*pi*t),52*t*Math.sin(3.4*pi*t)])]},
  18:{name:'RAZOR X',cue:'BREAK SIDEWAYS',radius:2.8,
    paths:()=>[line(-65,-49,65,49),line(-65,49,65,-49)]},
  21:{name:'SOLAR FLARE',cue:'DODGE VERTICALLY',radius:2.8,
    paths:()=>[-1,1].map(s=>path(48,t=>[148*(t-.5),s*37*(1-Math.cos((t-.5)*pi))]))},
  26:{name:'BLACK SUN',cue:'ESCAPE DIAGONALLY',radius:2.9,
    paths:()=>[line(-72,0,72,0),line(0,-60,0,60),
      ...[0,1,2,3].map(i=>arc(43,(i*.5-.17)*pi,(i*.5+.17)*pi))]}
});

// Continuous point-to-segment distance. The gaps between nodes of the
// visible mesh must not be holes in the hit test, or vice versa.
export function touchesFront(paths,x,y,r) {
  for (const strand of paths) {
    for (let j=1;j<strand.length;j++) {
      const [a,b]=strand[j-1], [c,d]=strand[j];
      const dx=c-a,dy=d-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
      const u=x-a-dx*t,v=y-b-dy*t;
      if (u*u+v*v<=r*r) return true;
    }
  }
  return false;
}

// Core, luminous sheath and trailing ion curtain share a single mesh.
// The last two are visual only. The fully bright tube has the hit radius.
function filament(paths,radius) {
  const positions=[], coords=[], faces=[];
  for (const strand of paths) {
    let length=0;
    for (let i=0;i<strand.length;i++) {
      const [x,y]=strand[i];
      const [a,b]=strand[Math.max(0,i-1)];
      const [c,d]=strand[Math.min(strand.length-1,i+1)];
      const s=1/(Math.hypot(d-b,c-a)||1), nx=(b-d)*s,ny=(c-a)*s;
      length+=Math.hypot(x-a,y-b);
      const start=positions.length/3;
      for(let k=0;k<22;k++){
        const angle=k*pi/5, layer=Math.floor(k/10);
        const cross=layer===2?0:Math.cos(angle)*(layer?2.15:1)*radius;
        const depth=layer===2?(k===20?-radius:-14):Math.sin(angle)*(layer?1.85:1)*radius;
        positions.push(x+nx*cross,y+ny*cross,depth);
        coords.push(length,Math.cos(angle),layer,k===21?0:1);
        if (!i||k===21) continue;
        const n=start+k, m=k%10===9?n-9:n+1;
        faces.push(n-22,m-22,n,n,m-22,m);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('beam',new THREE.Float32BufferAttribute(coords,4));
  geo.setIndex(faces);
  return geo;
}

function plasma(color) {
  return new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color(color)},clock:{value:0},charge:{value:0},preview:{value:1}},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 beam;
      uniform float clock;
      varying vec4 track;
      uniform float preview;
      void main(){
        track=beam;
        vec3 p=position;
        if (preview>.5) p.z*=.15;
        else {
          float u=beam.x;
          vec3 kink=vec3(sin(u*.68+clock*9.),cos(u*.85-clock*11.),2.*sin(u*.39-clock*12.));
          p+=kink*(.36+.61*step(.5,beam.z));
          p.z+=.65*sin(.22*u+clock*8.);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float clock,charge,preview;
      varying vec4 track;
      void main(){
        float s=track.x, across=track.y, t=clock;
        float turn=s*.35-t*8.+.47*sin(s*.67-t*5.);
        float spark=pow(.5+.5*cos(turn*.66),9.);
        float current=sin(s*1.67+t*16.)*.07+.11*sin(turn);
        float arc=exp(-abs(across-current)*5.);
        float strand=exp(-abs(across-.69*sin(turn)-current)*14.);
        float shaft=pow(max(0.,1.-abs(across)),1.3);
        float core=.13+.54*arc+.32*shaft+.14*strand;
        float field=.024+.10*shaft+.13*strand+.046*spark;
        float fog=track.w*(.15+.07*spark);
        float light=mix(core,field,step(.5,track.z));
        light=mix(light,fog,step(1.5,track.z));
        vec3 energy=tint*(.93+.65*spark)+vec3(.72*arc+.29*strand)*(1.-step(.5,track.z));
        if(preview>.5) {
          if(track.z>.5 || fract(.105*s-t*.72)>.69)discard;
          light=(.13+.18*charge)*(.4+.68*shaft);
        }
        gl_FragColor=vec4(energy,light);
      }`
  });
}

// Commit once, along with the attack. Recommend a gap on the side
// with the most room, even at a corner of the flight envelope.
export function escapeCue(wave,lock,bounds) {
  if (!bounds) return;
  const up = bounds.yMax-lock.y >= lock.y-bounds.yMin;
  const vertical = up ? 'CLIMB' : 'DIVE';
  const side = lock.x>0 ? 'LEFT' : 'RIGHT';
  if (wave===6) return 'BANK '+side;
  if (wave===12) return vertical+' BETWEEN DECKS';
  fullGame: {
    if (wave===21) return vertical+' PAST THE ARC';
    if (wave===26) return vertical+' + BANK '+side;
  }
}

const PLANE=-20;

export class PressureWave {
  constructor(wave,color) {
    this.wave=wave;
    this.spec={...fronts[wave]};
    this.paths=this.spec.paths();
    this.mesh=new THREE.Mesh(filament(this.paths,this.spec.radius),plasma(color));
    this.mesh.name=this.spec.name;
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=4;
    this.source=new THREE.Vector3();
    // Preserve the dashed impact silhouette as the live pulse rotates
    // towards it. Reuse the mesh buffers and keep the predictor visual only.
    this.guide=new THREE.Mesh(this.mesh.geometry,plasma(color));
    this.guide.frustumCulled=false;
    this.guide.renderOrder=3;
    this.reset();
  }
  reset() {
    this.mesh.visible=this.guide.visible=false;
    this.launched=false;
    this.travel=0;
  }
  update(dt,game,lock,center,power,elapsed,scroll,phase,clock) {
    const mesh=this.mesh, u=mesh.material.uniforms;
    mesh.visible=true;
    u.clock.value=clock;
    u.charge.value=power;
    if (elapsed<0) {
      // A dashed projection marks the fixed strike plane before launch.
      u.preview.value=1;
      this.spec.cue=escapeCue(this.wave,lock,game.player.bounds) ?? fronts[this.wave].cue;
      mesh.position.set(lock.x,lock.y,PLANE-10);
      mesh.scale.setScalar(1);
      mesh.rotation.z=0;
      return false;
    }
    let step=dt;
    if (!this.launched) {
      this.source.copy(center);
      this.launched=true;
      u.preview.value=0;
      step=Math.min(dt,elapsed);
      // Give even a point-blank lunge time to unfold. During flight the
      // front closes faster under boost and slower under braking.
      const span=PLANE-this.source.z;
      this.speed=span/THREE.MathUtils.clamp(span/(150+phase*9),.84,1.58);
    }
    const old=this.travel;
    const span=PLANE-this.source.z;
    this.travel+=(this.speed+DRIFT*scroll)*step/span;
    const t=Math.min(1,this.travel);
    this.guide.visible=t<.86;
    this.guide.position.set(lock.x,lock.y,PLANE-10);
    this.guide.material.uniforms.clock.value=clock;
    this.guide.material.uniforms.charge.value=.3+.5*t;
    mesh.position.lerpVectors(this.source,lock,t);
    mesh.scale.setScalar(.13+.87*t*(2-t));
    mesh.rotation.z=(1-t)**2*.98;
    if (this.travel<1) return false;

    // Interpolate both axes at the exact crossing, independent of FPS.
    // The shield, roll and hit cooldown are shared with normal fire.
    const p=game.player, fraction=1-(this.travel-1)/(this.travel-old)*step/dt;
    const x=THREE.MathUtils.lerp(game._startX??p.x,p.x,fraction)-lock.x;
    const y=THREE.MathUtils.lerp(game._startY??p.y,p.y,fraction)-lock.y;
    if (touchesFront(this.paths,x,y,this.spec.radius+p.radius)) {
      if (p.rolling) {
        game.particles.ring(p.x,p.y,PLANE,{color:0x86fff9,radius:14,dur:.34});
      } else {
        game.damagePlayer(game._enemyDamage('wave'),'bullet',{btype:'wave',special:this.spec.name});
      }
    }
    this.reset();
    return true;
  }
}
