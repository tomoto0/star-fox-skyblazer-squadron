import * as T from 'three';
import { crests } from './bossCrests.mjs';

// At most twelve ridges (the serpent's jaws) + three lance collars. Both
// index layouts point into the same packed rows. Changing quality mid-shot
// needs neither a new geometry nor a second draw call.
const RIDGES=15, STEPS=24, LITE=12, FULL_COUNT=RIDGES*STEPS*12;
function sheets() {
  const g=new T.BufferGeometry(), capacity=RIDGES*(STEPS+1)*3;
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('flow',new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage));
  const indices=[];
  for (const n of [STEPS,LITE]) for (let k=0; k<RIDGES; k++) {
    for (let i=0; i<n; i++) {
      const j=3*(k*(n+1)+i);
      indices.push(j,j+1,j+3, j+1,j+4,j+3, j+1,j+2,j+4, j+2,j+5,j+4);
    }
  }
  g.setIndex(indices);
  g.setDrawRange(0,0);
  return g;
}

function light(color, sockets) {
  return new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
    premultipliedAlpha:true,toneMapped:false,
    defines:{SOCKETS:sockets.length},
    uniforms:{tint:{value:new T.Color(color)},clock:{value:0},power:{value:0},
      fire:{value:0},cool:{value:0},sockets:{value:sockets},exposed:{value:0}},
    vertexShader:`
      attribute vec4 flow;
      varying vec4 v;
      varying vec3 sight;
      void main(){
        v=flow;
        sight=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec4 sockets[SOCKETS];
      uniform int exposed;
      uniform vec3 tint;
      uniform float clock,power,fire,cool;
      varying vec4 v;
      varying vec3 sight;
      void main(){
        // Cut out the view cone, not a hole in the boss XY plane. In a
        // banking pass a wing socket may be well behind the near fold.
        vec3 ray=normalize(sight);
        float clear=1.;
        for(int i=0;i<SOCKETS;i++){
          if(i>=exposed)break;
          vec3 d=sockets[i].xyz-cameraPosition;
          d-=dot(d,ray)*ray;
          float r=sockets[i].w;
          clear=min(clear,smoothstep(1.44*r*r,3.24*r*r,dot(d,d)));
        }
        float t=v.x,x=v.y,edge=abs(x);
        float current=14.*t+v.z+clock*6.-fire*5.5;
        float wave=.5+.5*cos(current+1.3*sin(current*.54)+x*1.9);
        float crest=1.-smoothstep(.02,.18,abs(t-1.24*fire+.12));
        float spark=wave*wave*wave*wave;
        float ridge=1.-smoothstep(.035,.34,edge);
        float rim=smoothstep(.47,.68,x)*(1.-smoothstep(.68,.82,x));
        float ends=smoothstep(0.,.09,t)*(1.-smoothstep(.88,1.,t));
        float dissolve=smoothstep(cool-.28,cool+.13,.45*wave+.55*(1.-t));
        float alpha=ends*power*v.w*clear*mix(1.,dissolve,cool)*(1.-smoothstep(.8,1.,edge));
        float glass=(1.-edge)*(.4+.34*wave+.22*x);
        vec3 band=tint*(glass+ridge+.71*rim+.27*spark+.46*crest);
        vec3 glint=vec3(.81,.92,1.)*(ridge*(.47+.74*spark)+.18*rim+.42*crest);
        // A dark trailing bevel still reads on water and snow. The narrow
        // luminous ridge is additive; the broad faces never bleach the HUD.
        gl_FragColor=vec4((band+glint)*alpha,alpha*(.52+.28*ridge));
      }`
  });
}

const up=new T.Vector3(0,1,0);
const smooth=x=>T.MathUtils.smoothstep(x,0,1);

// Replaces the old one-mesh ion ring one-for-one. In particular there are
// no additional Object3D / geometry / material UUIDs (Three uses random
// numbers for those), no particle spawns, and no independent effect timers.
export class BossSignature extends T.Mesh {
  constructor(wave,color,points) {
    const sockets=Array.from({length:Math.max(1,points)},()=>new T.Vector4());
    super(sheets(),light(color,sockets));
    this.name='Reactor crest '+wave;
    this.drawCrest=crests[wave];
    this.renderOrder=2; // behind aim rails (3), predicted paths and vents (4)
    this.frustumCulled=false;
    this.start=new T.Vector3();
    this.axis=new T.Vector3();
    this.right=new T.Vector3();
    this.top=new T.Vector3();
    this.point=new T.Vector3();
    this.jets=Array.from({length:3},()=>({origin:new T.Vector3(),axis:new T.Vector3()}));
    this.reset();
  }

  reset() {
    this.visible=false;
    for (const jet of this.jets) jet.active=jet.fresh=false;
    this.geometry.setDrawRange(0,0);
    this.material.uniforms.power.value=0;
    this.material.uniforms.exposed.value=0;
  }

  // Three vertices across a folded strip: a raised luminous vein and two
  // tilted translucent facets. Each crest controls its own cross-section.
  row(t,x,y,z,dx,dy,dz,gain) {
    const {position,flow}=this.geometry.attributes, j=this.vertex, s=this.size;
    const seed=2.4*Math.floor(j/(3*(this.n+1)));
    position.setXYZ(j,(x-dx)*s,(y-dy)*s,(z-dz)*s);
    position.setXYZ(j+1,x*s,y*s,(z+.65*Math.sqrt(dx*dx+dy*dy))*s);
    position.setXYZ(j+2,(x+dx)*s,(y+dy)*s,(z+dz)*s);
    flow.setXYZW(j,t,-1,seed,gain);
    flow.setXYZW(j+1,t,0,seed,gain);
    flow.setXYZW(j+2,t,1,seed,gain);
    this.vertex+=3;
  }

  ignite(src,dst,port=0) {
    // One impulse per physical outlet, even when a fan of seven shots is
    // released at once. Reuse the corresponding ArcField kick below.
    const jet=this.jets[1+Math.sign(port)];
    if (jet.fresh) return;
    jet.origin.copy(src);
    jet.axis.subVectors(dst,src).normalize();
    jet.fresh=true;
  }

  // A short helical break in the wave at the physical discharge, not a
  // second trajectory. Stop well before the cockpit even on a close dive.
  nozzle(origin,a,kick) {
    const r=this.right.crossVectors(up,a).normalize(), v=this.top.crossVectors(a,r);
    const scale=Math.min(1,(-origin.z-44)/30);
    if (scale<=0) return;
    const base=this.point.subVectors(origin,this.position);
    for (let i=0; i<=this.n; i++) {
      const t=i/this.n, spin=7.8*t+this.clock*5;
      const c=Math.cos(spin), s=Math.sin(spin);
      const u=r.x*c+v.x*s, w=r.y*c+v.y*s, h=r.z*c+v.z*s;
      const d=scale*(2+t*(9+9*kick)), radius=scale*(6+3*kick+4*t);
      const width=scale*(1.35+1.25*kick);
      this.row(t,base.x+d*a.x+radius*u,base.y+d*a.y+radius*w,base.z+d*a.z+radius*h,
        width*u,width*w,width*h,kick);
    }
  }

  update(gun,game,plan,elapsed,power) {
    const {boss,front,sweep}=gun, phase=boss.phase??game._bossPhaseNum;
    const age=gun.ventDuration-gun.vent;
    // A cancelled attack never creates a tail. Clear an old phase's heat
    // immediately, without cancelling a real shot that is still in progress.
    if (!plan && (!this.visible || !gun.vent || phase!==this.phase || age>=1.05)) {
      if (this.visible) this.reset();
      return;
    }
    const changed=this.phase!==phase;
    this.phase=phase;
    this.visible=true;
    this.position.copy(gun.center);
    this.clock=boss.time;
    this.charge=plan?smooth(power):1;
    this.fire=plan?smooth(elapsed/.15):1;
    this.cool=plan?0:smooth(age/1.05);
    this.run=1;
    if (gun.plan) {
      if (elapsed<0) this.run=0;
      else if (plan===sweep) this.run=1-sweep.progress;
      else if (plan===front) this.run=front.travel;
      else this.run=elapsed/plan[plan.length-1].at;
    }
    const u=this.material.uniforms;
    u.clock.value=this.clock;
    u.fire.value=this.fire;
    u.cool.value=this.cool;
    u.power.value=(.18+.66*this.charge+.16*gun.recoil)*(1-.27*this.run)*(1-this.cool);
    u.exposed.value=0;
    for (const w of boss.weakpoints) {
      if (!w.active || !w.alive) continue;
      const p=this.point;
      w.worldPos(p);
      const radius=(w.radius??4)*(1+.38*(gun.vent/gun.ventDuration)**7);
      u.sockets.value[u.exposed.value++].set(p.x,p.y,p.z,radius);
    }

    this.lite=game._qualityIndex>=2 || !!game.input?.touch?.capable;
    this.n=this.lite?LITE:STEPS;
    this.vertex=0;
    this.size=Math.min(1,(-this.position.z-20)/128);
    this.drawCrest(this);
    this.size=1;
    if (plan===sweep && gun.plan) {
      // Read the finished ray transforms, including axial fallback and all
      // three paths of Totality. Do not re-sample or steer the attack.
      const beam=sweep.rig.beam;
      const data=beam.instanceMatrix.array;
      for (let i=0; i<beam.count; i++) {
        this.start.fromArray(data,i*16+12);
        this.axis.fromArray(data,i*16+8).normalize();
        this.nozzle(this.start,this.axis,sweep.live?.88:.58*this.charge);
      }
    } else {
      for (let i=0; i<this.jets.length; i++) {
        const jet=this.jets[i], kick=gun.arcs.slots[i].kick;
        jet.active=jet.fresh || (jet.active && !changed && kick>0);
        jet.fresh=false;
        if (jet.active) this.nozzle(jet.origin,jet.axis,kick);
      }
    }
    const strips=this.vertex/(3*(this.n+1));
    this.geometry.setDrawRange(this.lite?FULL_COUNT:0,strips*this.n*12);
    this.geometry.attributes.position.needsUpdate=true;
    this.geometry.attributes.flow.needsUpdate=true;
  }
}
