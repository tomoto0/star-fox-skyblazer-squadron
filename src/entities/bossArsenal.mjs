import { Sweep } from './sweep.mjs';
import { releaseTree } from '../core/release.mjs';
import * as THREE from 'three';
import { ArcField } from '../refit/arcField.mjs';
import { PressureWave } from './pressureWave.mjs';
import { fitMechanisms } from '../refit/bossWorks.mjs';
import { buildBattery } from '../refit/bossBattery.mjs';
import { specials, makeVolley, firingVector } from './volley.mjs';

// Tapered aim rails stay legible when mobile WebGL limits line width to
// one pixel. The narrow end is 24 units ahead of the pilot.
function guides(color) {
  const geo=new THREE.CylinderGeometry(.11,.32,1,6,1,true);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:new THREE.Color(color)},power:{value:0},time:{value:0}},
    vertexShader:`
      varying float t;
      void main() {
        t=uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float power,time;
      varying float t;
      void main() {
        float tip=smoothstep(.95,.98,t);
        float dash=step(.38,fract(11.*t-time*2.));
        float a=.2+.46*dash+.34*tip;
        gl_FragColor=vec4(tint*(1.8+tip)+vec3(.42*tip),a*power);
      }`
  });
  const lines=new THREE.InstancedMesh(geo,mat,24);
  lines.frustumCulled=false;
  lines.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lines.renderOrder=3;
  const pose=new THREE.Object3D(), up=new THREE.Vector3(0,1,0), dir=new THREE.Vector3();
  let n=0;
  function trace(a,b,power) {
    dir.subVectors(b,a);
    const length=dir.length()*Math.max(.35,1-24/Math.max(1,dir.z));
    dir.normalize();
    pose.position.copy(a).addScaledVector(dir,length/2);
    pose.quaternion.setFromUnitVectors(up,dir);
    const width=.66+.50*power;
    pose.scale.set(width,length,width);
    pose.updateMatrix();
    lines.setMatrixAt(n++,pose.matrix);
  }
  function flush(alpha,time) {
    lines.visible=n>0;
    lines.count=n;
    if (n) {
      lines.instanceMatrix.needsUpdate=true;
      mat.uniforms.power.value=alpha;
      mat.uniforms.time.value=time;
    }
    n=0;
  }
  return {lines,trace,flush};
}

function shock(color) {
  // A rippled ion front expands from the physical barrel on discharge.
  const mesh=new THREE.Mesh(new THREE.RingGeometry(.18,1,128,12),new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false,
    forceSinglePass:true,
    uniforms:{tint:{value:new THREE.Color(color)},power:{value:0},time:{value:0}},
    vertexShader:`
      varying vec2 p;
      uniform float time;
      void main(){
        p=position.xy;
        vec3 q=position;
        float a=atan(p.y,p.x);
        float r=length(p);
        float fold=sin(7.*a+time+3.*r)+.37*cos(15.*a-time*.83);
        q.z=.069*fold*r+.52*(1.-r*r)+.043*sin(28.*r-time);
        q.xy*=1.+.026*fold;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform vec3 tint;
      uniform float power,time;
      void main(){
        float a=atan(p.y,p.x);
        float r=length(p)+.024*sin(6.*a+time)+.01*cos(11.*a-time);
        float crest=exp(-abs(r-.88)*72.)+.47*exp(-abs(r-.69)*54.);
        float rays=pow(.5+.5*sin(17.*a+time),8.)*smoothstep(.23,.86,r)*(1.-smoothstep(.85,1.,r));
        // Pale blue afterglow behind a hot annulus. Tangential
        // streamers accelerate into the rim as the reactor opens.
        float arc=4.*a+time*.83+sin(7.*a-time*.51)+r*5.;
        float fil=pow(max(0.,cos(arc*3.+sin(arc)*2.)),11.);
        float foam=pow(.5+.5*cos(arc-32.*r+time*2.3),4.);
        float shell=exp(-abs(r-.77)*7.)*(.09+.29*fil+.18*foam);
        float rim=1.-smoothstep(.91,1.,length(p));
        vec3 glow=mix(tint*1.51,vec3(1.68,1.77,2.),.51*crest+.22*fil);
        gl_FragColor=vec4(glow,power*(crest+.51*rays+shell)*rim);
      }`,
  }));
  mesh.renderOrder=4;
  return mesh;
}

// Three broken arcs rotate around each exposed reactor, leaving the
// target itself clear. A second, inset edge recedes into the socket.
function ventMarkers(capacity) {
  const positions=[], colors=[], indices=[];
  for (let arc=0;arc<3;arc++) {
    for (let i=0;i<=18;i++) {
      const a=(arc+i/27)*Math.PI*2/3, x=Math.cos(a), y=Math.sin(a);
      const k=.2+.8*i/18;
      const j=positions.length/3;
      positions.push(1.32*x,1.32*y,.52, (1.32-.116*k)*x,(1.32-.116*k)*y,.52, 1.07*x,1.07*y,.08);
      colors.push(.3,1,.88,k, .86,1,.97,k, .02,.38,.46,0);
      if (i) indices.push(j-3,j-2,j, j,j-2,j+1, j-2,j-1,j+1, j+1,j-1,j+2);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geo.setIndex(indices);
  const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,
    depthWrite:false,toneMapped:false,fog:false
  }),capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name='Exposed reactors';
  mesh.visible=mesh.frustumCulled=false;
  mesh.renderOrder=4;
  return mesh;
}

export class BossArsenal {
  constructor(boss,wave) {
    this.boss=boss;
    this.wave=wave;
    this.spec=specials[wave];
    this.ventDuration=this.spec.vent ?? 1.9;
    this.rig=buildBattery(wave,this.spec.color);
    const parent=boss.segs?.[0] ?? boss.group;
    parent.add(...this.rig.pair);
    this.articulate=fitMechanisms(boss,this.rig,wave);
    this.arcs=new ArcField(this.spec.color);
    this.paths=guides(this.spec.color);
    this.pulse=shock(this.spec.color);
    this.fx=new THREE.Group();
    this.vents=ventMarkers(boss.weakpoints.length);
    this.pose=new THREE.Object3D();
    this.sweep=new Sweep(wave);
    this.sweepDue=false;
    this.fx.add(this.sweep.rig.root);
    this.outlet=port=>this.origin(port);
    this.front=new PressureWave(wave,this.spec.color);
    this.fx.add(this.arcs.mesh,this.paths.lines,this.pulse,this.vents,this.front.mesh,this.front.guide);
    this.fx.visible=false;
    boss.scene.add(this.fx);
    this.center=new THREE.Vector3();
    this.from=new THREE.Vector3();
    this.to=new THREE.Vector3();
    this.vector=new THREE.Vector3();
    this.lock=new THREE.Vector3();
    this.plan=null;
    this.index=0;
    this.vent=0;
    this.recoil=0;
    this.opening=0;
  }

  // Attach the warning and the shot to the same joint, even when the
  // serpent raises its head or the ship's articulated wing is banking.
  origin(port) {
    const side=port<0?1:0;
    const part=this.rig.pair[side];
    if (port && part && this.wave!==16 && this.wave!==9) {
      part.localToWorld(this.from.copy(this.rig.port));
      if (this.from.z<-58 && this.from.y>0) return this.from;
    }
    return this.from.copy(this.center);
  }

  update(dt,game,scroll) {
    const boss=this.boss, cfg=this.spec;
    const warm=this.sweepDue?this.sweep.spec.warm:cfg.warm;
    const core=boss.headWeak ?? boss.core;
    core.worldPos(this.center);
    const visible=!boss.offscreen && this.center.z<-62 && this.center.y>=0 && this.center.y<139;
    this.vent=Math.max(0,this.vent-dt);
    this.recoil=Math.max(0,this.recoil-dt*3.2);
    if (!visible) {
      // A lost line of sight cancels a shot. Never discharge the remains
      // of a burst at point-blank range after emerging from a dive.
      // An interrupted charge is retried with a fresh lock and warning.
      // A diving ship can abandon its first broadside. Don't skip the
      // following sweep for an entire cycle when that happens.
      if(Array.isArray(this.plan))this.sweepDue=true;
      if (this.plan===this.front && !this.front.launched) this.index--;
      if(this.plan===this.sweep && this.sweep.live){
        this.sweepDue=false;
        boss.specialCd=cfg.rest;
      }
      this.sweep.reset();
      this.plan=null;
      this.front.reset();
      this.arcs.reset();
      this.paths.flush(0,boss.time);
      boss.specialCd=Math.max(boss.specialCd,(this.sweepDue?this.sweep.spec.warm:cfg.warm)+.38);
      this.fx.visible=false;
      this.opening=0;
      this.rig.animate(boss.time,0,this.recoil);
      this.articulate(boss.time,0,this.recoil);
      game.hud.setVolley();
      return;
    }
    boss.specialCd-=dt;
    if (!this.plan && boss.specialCd<=warm && boss._mv?.mode!=='offscreenExit') {
      this.phase=boss.phase ?? game._bossPhaseNum;
      // Insert one sweep after each completed battery volley. Keep the
      // existing front/volley index independent, even after a dive.
      if(this.sweepDue){
        this.plan=this.sweep;
        // Drop unlaunched railgun follow-ups while giving the pilot
        // the entire sweep warning. Already airborne projectiles persist.
        if(boss._bossShots)boss._bossShots.length=0;
        this.sweep.start(game.player);
      }else{
        this.plan=this.index%2 ? this.front : makeVolley(this.wave,this.phase,this.index/2);
        this.index++;
      }
      this.lock.set(game.player.x,game.player.y,-20);
      this.next=0;
      this.vent=0;
      game.particles.weaponTelegraph(this.center.x,this.center.y,this.center.z,this.sweepDue?this.sweep.spec.color:cfg.color,1.45);
    }
    const power=this.plan ? Math.min(1,1-Math.max(0,boss.specialCd)/warm) : 0;
    // Let the vanes recover after the last round. The next lock still
    // begins with the full warning interval and its authored trajectory.
    this.opening=this.plan ? power : Math.max(0,this.opening-2.45*dt);
    this.rig.animate(boss.time,this.opening,this.recoil);
    this.articulate(boss.time,this.opening,this.recoil);
    this.arcs.begin(dt);
    this.fx.visible=!!this.plan || this.recoil>0;
    if (this.plan) {
      // Keep a clear beat around a special. Normal weapons resume after
      // it, without banking up a second volley during the warning.
      const capital=this.wave>=14;
      boss.fireCd=Math.max(capital ? 1.32:.46,boss.fireCd);
      if (capital) boss.spawnCd=Math.max(1.9,boss.spawnCd);
      if (boss.ringCd!=null) boss.ringCd=Math.max(capital ? 1.72:.92,boss.ringCd);
      const elapsed=-boss.specialCd;
      const isFront=this.plan===this.front;
      const isSweep=this.plan===this.sweep;
      let finished;
      if(isSweep){
        const move=this.sweep;
        if(boss.droneCd!=null)boss.droneCd=Math.max(1.9,boss.droneCd);
        if(!move.live){
          this.arcs.arm(this.center,0,power,elapsed>=0);
          if(elapsed>=0){
            this.recoil=1;
            this.pulse.position.copy(this.center);
            boss._broadsideFx(game,this.center,move.spec.color,1.55);
          }
        }
        finished=move.update(dt,game,this.outlet,elapsed,boss.time,Math.min(6.2,3.3+this.wave*.11));
      }else if (isFront) {
        if (!this.front.launched) this.arcs.arm(this.center,0,power,elapsed>=0);
        if (boss.droneCd!=null) boss.droneCd=Math.max(1.9,boss.droneCd);
        if (elapsed>=0 && !this.front.launched) {
          this.pulse.position.copy(this.center);
          boss._broadsideFx(game,this.center,cfg.color,1.45);
          this.recoil=1;
        }
        finished=this.front.update(dt,game,this.lock,this.center,power,elapsed,scroll,this.phase,boss.time);
      } else {
        const previous=this.next;
        for(let i=this.next;i<this.plan.length;i++) {
          const s=this.plan[i], delay=s.at-elapsed;
          const src=this.origin(s.port);
          // Use the same physical outlet as the actual shot. A submerged
          // turret or either of the axial weapons falls back to the core.
          if(delay<cfg.warm) this.arcs.arm(src,src.equals(this.center)?0:s.port,
            1-Math.max(0,delay)/cfg.warm,delay<=0);
          const dst=this.to.set(this.lock.x+s.x,this.lock.y+s.y,this.lock.z);
          if (delay>0) {
            if (delay<=cfg.warm && (s.type==='rail'||s.type==='bolt'||s.type==='plasma'||s.type==='wave'||s.type==='superwave'||s.type==='heavy'||s.type==='venom'))
              this.paths.trace(src,dst,power);
            continue;
          }
          const dir=firingVector(this.vector,src,dst,s.speed,.35*scroll);
          game.proj.fireEnemy(src,dir,s.type,s.speed);
          if (previous===this.next) {
            this.pulse.position.copy(src);
            boss._broadsideFx(game,src,cfg.color,1.18);
            this.recoil=1;
          }
          this.next++;
        }
        finished=this.next===this.plan.length;
      }
      if (finished) {
        this.plan=null;
        this.vent=this.ventDuration;
        this.sweepDue=!isFront&&!isSweep;
        if (cfg.vent || isFront || isSweep) {
          // Keep the advertised counterattack window clear.
          boss.fireCd=Math.max(boss.fireCd,this.vent);
          boss.spawnCd=Math.max(boss.spawnCd,this.vent+.35);
          if (boss.ringCd!=null) boss.ringCd=Math.max(boss.ringCd,this.vent+.45);
        }
        boss.specialCd=this.sweepDue ? this.ventDuration+this.sweep.spec.warm+.36 :
          cfg.rest-.25*(game._bossPhaseNum-1);
      }
    }
    this.arcs.flush(boss.time);
    this.paths.flush(.53+.47*power,boss.time);
    this.pulse.visible=power>0 || this.recoil>0;
    if (this.pulse.visible) {
      const pulse=this.pulse;
      if (this.recoil===0) pulse.position.copy(this.center);
      pulse.scale.setScalar(this.recoil>0?9+27*(1-this.recoil):12+10*(1-power));
      pulse.material.uniforms.power.value=this.recoil||power*.68;
      pulse.material.uniforms.time.value=boss.time*7;
    }
    const markers=this.vents;
    markers.count=0;
    if (this.vent>0) {
      const fade=this.vent/this.ventDuration;
      markers.material.opacity=Math.min(1,fade*5);
      for (const w of boss.weakpoints) {
        if (!w.active || !w.alive) continue;
        w.worldPos(this.pose.position);
        this.pose.rotation.z=boss.time*2.6+fade;
        this.pose.scale.setScalar((w.radius??4)*(1+.38*fade**7));
        this.pose.updateMatrix();
        markers.setMatrixAt(markers.count++,this.pose.matrix);
      }
    }
    const opening=markers.visible=markers.count>0;
    if (opening) {
      this.fx.visible=true;
      markers.instanceMatrix.needsUpdate=true;
    }
    if (this.plan===this.front) game.hud.setVolley(this.front.spec,this.front.launched ? 1-this.front.travel : power);
    else if(this.plan===this.sweep)game.hud.setVolley(this.sweep.spec,this.sweep.progress);
    else if (this.plan) game.hud.setVolley(cfg,power);
    else if(opening) game.hud.setVolley(cfg,this.vent/this.ventDuration,true);
    else game.hud.setVolley();
  }

  destroy() {
    this.fx.removeFromParent();
    releaseTree(this.fx);
    this.plan=null;
  }
}
