import { LanceRig } from '../refit/lance.mjs';
import * as T from 'three';
import { ArenaWorld } from './landscape.mjs';
import {CrossingView} from './crossings.mjs';
import { EncounterRig } from './encounterRig.mjs';
import { rollAngle,trace } from './flight.mjs';
import { rollPhase } from '../game/barrelRoll.mjs';
import { createRollArcs,createShieldFx,DEFLECT_FLASH,updateRollFx } from '../entities/rollFx.mjs';
import { buildFighter } from '../refit/advancedFleet.mjs';
import { buildArwing } from '../entities/shipFactory.js';
import { animateAirframe } from '../refit/vectorFleet.mjs';
import { FlightWake } from '../refit/flightWake.mjs';
import { guidedRound } from '../refit/ordnance.mjs';
import { laserTint } from '../game/flightWeapons.mjs';
import { releaseTree } from '../core/release.mjs';
import { audio } from '../core/audio.js';

const v=new T.Vector3(),zAxis=new T.Vector3(0,0,1);
const cyan=0x6ceeff,pink=0xff394f,counterTint=0x66fff0;
const pilotCounter=b=>b.reflected&&b.owner.side===1;
// The HUD lingers longer than the campaign's brief shield flare.
const deflectAge=s=>.45-(s.deflectTime||0);

function model(scene,s,extras){
  const player=s.side===1;
  const m=player?buildFighter(s.id,extras):buildArwing({variant:'rival',wing:0xdc2848,darkWing:0x211f3b,engine:0xff373d});
  m.scale.setScalar(player?1.16:1.36);
  scene.add(m);
  const d=m.userData;
  const trails=[d.tipL,d.tipR].map((tip,i)=>new FlightWake(scene,tip,i?1:-1,player?cyan:0xff7047));
  if(player){
    // Inherit visibility and heading, but not the model's scale or spin.
    const frame=new T.Group();
    frame.scale.setScalar(1/m.scale.x);m.add(frame);
    return {m,trails,frame,rollArcs:createRollArcs(frame),shieldFx:createShieldFx(frame)};
  }
  const arcs=new T.Group();
  const hoop=new T.TorusGeometry(8.45,.095,6,36,Math.PI*.58);
  const glow=new T.MeshBasicMaterial({color:pink,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  for(let i=0;i<3;i++){
    const arc=new T.Mesh(hoop,glow);
    arc.rotation.z=i*2.1;arc.position.z=i*1.83;
    arc.scale.setScalar(.88+.09*i);arcs.add(arc);
  }
  m.add(arcs);
  return {m,arcs,trails};
}

function makeShot(kind,team,tint,counter){
  const group=new T.Group(),color=counter?counterTint:kind==='bomb'?0x8adfff:team===1?tint:pink;
  const outer=new T.MeshBasicMaterial({color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.56});
  const core=new T.MeshBasicMaterial({color:counter?0xeaffff:0xfff8de});
  if(kind==='laser'){
    const beam=new T.SphereGeometry(1,8,8);
    const spark=new T.Mesh(beam,core),halo=new T.Mesh(beam,outer);
    spark.scale.set(.37,.37,5.6);halo.scale.set(.83,.83,7.2);
    group.add(spark,halo);
  }else if(kind==='mine'){
    const hull=new T.MeshStandardMaterial({color:0x402c39,metalness:.72,roughness:.39});
    const shell=new T.Mesh(new T.IcosahedronGeometry(2.24,1),hull);
    const vents=new T.Mesh(new T.TorusGeometry(2.25,.27,6,28),core);
    const fins=new T.InstancedMesh(new T.ConeGeometry(.76,2.1,5),hull,8);
    const matrix=new T.Matrix4();
    for(let i=0;i<8;i++){
      const a=i*Math.PI*.25;
      matrix.makeRotationZ(a).setPosition(-3*Math.sin(a),3*Math.cos(a),0);
      fins.setMatrixAt(i,matrix);
    }
    const halo=new T.Mesh(new T.IcosahedronGeometry(3.2,2),outer);
    outer.color.setHex(0xff5011);
    group.add(shell,fins,vents,halo);
    group.userData.pulse=halo;
  }else if(kind==='rocket'){
    const {geometry,material}=guidedRound('missile');
    const rocket=new T.Mesh(geometry,material);rocket.userData.shared=true;
    material.userData.shared=true;
    const jet=new T.Mesh(new T.SphereGeometry(.39,8,6),core);
    jet.scale.z=6;jet.position.z=-3;
    if(!counter)outer.color.setHex(0xff8020);
    const tail=new T.Mesh(jet.geometry,outer);
    tail.scale.set(2.4,2.4,12);tail.position.z=-5;
    group.add(rocket,jet,tail);
  }else{
    group.add(new T.Mesh(new T.IcosahedronGeometry(1.9,2),core),new T.Mesh(new T.IcosahedronGeometry(3.4,2),outer));
  }
  return group;
}

export class DuelView {
  constructor(game,match){
    this.game=game;this.fx=game.particles;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(65,innerWidth/innerHeight,.15,3600);
    this.shots=new Map();this.kick=0;
    this.tint=laserTint(match.pilot.id,1);
    this.fx.clear();
    this.reflectLight=new T.PointLight(0x76fff0,0,110,1.35);
    this.scene.add(game.sceneryPool,this.reflectLight);
    try{
      this.lance=new LanceRig(0xff2457);
      this.scene.add(this.lance.root);
      this.world=new ArenaWorld(game,this.scene,match.map);
      if(match.hazards.sky){
        this.encounters=new EncounterRig(this.scene);
        this.crossings=new CrossingView(this.scene,match.encounters);
        const skin=this.crossings.animal.material;
        if(match.map.id==='drift'){
          skin.emissive.setHex(0x452080);skin.color.setHex(0x96caff);
          skin.metalness=.46;
        }else if(match.map.id==='cascade')skin.color.setHex(0xffca8a);
      }
      this.models=[model(this.scene,match.pilot,game.career.data.extras),model(this.scene,match.ace,[])];
    }catch(error){this.dispose();throw error;}
    this.reset(match);
  }
  reset(match){
    if(this.match!==match)this.match?.hazards.stop();
    this.match=match;
    this.fx.clear();
    this.kick=0;
    this.encounters?.reset(match.hazards);
    for(const {trails} of this.models)for(const t of trails)t.reset();
    for(const arc of this.models[0].rollArcs)arc.material.opacity=0;
    match.fx=(...args)=>this.event(...args);
    this.update(0);
  }
  event(kind,s,b){
    const p=b?.pos||s.pos,{x,y,z}=p;
    const hero=s.side===1,fx=this.fx;
    switch(kind){
      case 'flyover':case 'shower':{
        const p=this.match.pilot;
        if(b.pos.distanceToSquared(p.pos)<420**2){
          const pan=T.MathUtils.clamp(v.subVectors(b.pos,p.pos).dot(p.right)/175,-1,1);
          const call=this.match.map.base==='space'?'drift':'dive';
          audio.hazard(kind==='shower'?'meteor':call,true,pan);
        }
        break;
      }
      case 'airburst':
        fx.missileImpact(p,18,0xff8f28);
        if(p.distanceToSquared(this.match.pilot.pos)<210**2)audio.impact('heavy');
        break;
      case 'hazardWarn':case 'hazardPass':
        audio.hazard(b.meteor?'meteor':b.motion,kind==='hazardPass',v.subVectors(p,s.pos).dot(s.right)/93);
        break;
      case 'hazardLand':{
        const water=y<8.1&&['sea','gorge'].includes(this.match.map.base);
        const color=water?0x8feaff:0xff912e;
        fx.ring(x,y,z,{color,radius:19,dur:.44,horizontal:water});
        fx.sparks(x,y,z,1.6,color);
        break;
      }
      case 'monster':case 'meteor':{
        const color=kind==='meteor'?0xff912e:0x52ffdc;
        if(hero){this.kick=.18;audio.playerHit();}else audio.hitTick();
        fx.ring(x,y,z,{color,radius:13,dur:.28,shell:true});
        fx.sparks(x,y,z,1.4,color);
        break;
      }
      case 'windup':audio.induction(b.spec.warm,b.radius);break;
      case 'discharge':
        audio.lance(b.duration,b.radius);
        fx.muzzle(b.from.x,b.from.y,b.from.z,1.48,0xff2457);
        fx.ring(b.from.x,b.from.y,b.from.z,{color:0xff7e9b,radius:9,dur:.3});
        break;
      case 'scorch':fx.sparks(b.end.x,b.end.y,b.end.z,1.55);break;
      case 'fire':
        if(b.kind==='rocket')audio.missileLaunch();
        else if(b.kind==='bomb'||b.kind==='mine')audio.bomb(hero);
        else if(hero)audio.laser();else audio.enemyFire('bolt');
        fx.muzzle(x,y,z,.68,b.kind==='mine'?0xff952b:hero?cyan:pink);break;
      case 'hit':case 'impact':
        if(hero){this.kick=.12;audio.playerHit();}else audio.hitTick();
        if(kind==='impact')fx.sparks(x,y,z,1.6);
        break;
      case 'strike':case 'rock':
        if(b.kind==='rocket'){fx.missileImpact(b.pos,14,pilotCounter(b)?counterTint:0xff8127);audio.explosion();}
        else fx.laserImpact(x,y,z,1,false);
        break;
      case 'roll':audio.roll();break;
      case 'lock':audio.lockBeep(hero?1:2);break;
      case 'extra':audio.ui();break;
      case 'reflect':
        fx.deflectBurst(x,y,z);
        if(hero){audio.deflect();this.reflectLight.position.copy(s.pos);}
        else audio.impact('bolt');
        break;
      case 'blast':fx.bombBlast(x,y,z,1,hero);audio.explosion(true);break;
      case 'end':
        audio.updateEngine(1,0,false,false);
        if(s.hp<=0){fx.explosion(x,y,z,true,1.5);audio.explosion(true);}
        else audio.ui();
        break;
    }
  }
  pose(s,rig,dt){
    const {m,trails,arcs}=rig;
    m.visible=s.hp>0;
    m.position.copy(s.pos);
    const spin=rollAngle(s),bank=s.bank+spin;
    m.quaternion.copy(s.q);m.rotateZ(bank);
    if(rig.frame){
      rig.frame.rotation.z=-bank;
      updateRollFx(rig,dt,{time:this.match.time,remaining:s.rollTime,angle:spin,guard:s.id==='titan',
        deflect:Math.max(0,DEFLECT_FLASH-deflectAge(s))});
    }else{
      arcs.visible=s.rollTime>0;
      if(arcs.visible)arcs.children[0].material.opacity=.14+.36*Math.sin(rollPhase(s.rollTime)*Math.PI);
    }
    const boost=Math.max(0,s.speedFactor-1),brake=Math.max(0,1-s.speedFactor);
    const d=m.userData;
    const charge=s.side<0&&this.match.lance.active?this.match.lance.power:s.lock;
    animateAirframe(d,this.match.time*6,charge,boost,brake);
    if(s.side<0)for(const panel of d.airBrakes??[]){
      panel.rotation.x=-.69*charge;
      if(panel.userData.glowMat)panel.userData.glowMat.emissiveIntensity=.12+2.16*charge;
    }
    if(d.turbineRing)d.turbineRing.rotation.z+=dt*(5+boost*11);
    for(const glow of d.engineGlows||[])glow.scale.setScalar(glow.userData.glowSize*(.92+.47*boost-.44*brake+.05*Math.cos(this.match.time*39)));
    if(d.flapL)d.flapL.rotation.x=-.48*s.lift-.52*s.turn;
    if(d.flapR)d.flapR.rotation.x=-.48*s.lift+.52*s.turn;
    for(const wing of [d.wingL,d.wingR])if(wing)wing.rotation.z=(wing.userData.baseRotZ??.08)-boost*.18+brake*.16;
    for(const t of trails){
      t.mesh.visible=m.visible;
      // World motion already advances the wake. Do not add the rail wind.
      if(dt>0)t.update(dt,0,Math.max(boost,Math.abs(s.turn)));
      t.uniforms.uOpacity.value=Math.min(1,.42+.26*boost+(s.rollTime?.3:0));
    }
  }
  update(dt){
    const {pilot:p,ace:e,rounds}=this.match;
    this.pose(p,this.models[0],dt);this.pose(e,this.models[1],dt);
    this.reflectLight.visible=this.game._dynamicLightEnabled;
    this.reflectLight.intensity=p.deflectTime>0?44*Math.exp(-14*deflectAge(p)):0;
    const lance=this.match.lance;
    this.lance.root.visible=lance.active;
    if(lance.active){
      this.lance.begin(this.match.time,lance.power,lance.firing,
        T.MathUtils.clamp((this.match.time-lance.ignition)/lance.duration,0,1));
      this.lance.ray(lance.from,lance.end,lance.radius,1.82);
      this.lance.flush();
    }
    for(const group of this.shots.values())group.used=0;
    for(const b of rounds){
      if(!b.live)continue;
      const counter=pilotCounter(b);
      const key=b.kind+b.owner.side+(counter?'counter':'');
      if(!this.shots.has(key))this.shots.set(key,{used:0,list:[]});
      const pool=this.shots.get(key);
      let mesh=pool.list[pool.used++];
      if(!mesh){
        mesh=makeShot(b.kind,b.owner.side,this.tint,counter);
        pool.list.push(mesh);this.scene.add(mesh);
      }
      mesh.visible=true;
      mesh.position.copy(b.pos);
      mesh.quaternion.setFromUnitVectors(zAxis,v.copy(b.vel).normalize());
      if(b.kind==='mine'){
        const glow=mesh.userData.pulse;
        const intensity=.5+.5*Math.sin(b.life*(b.life>3.2?9:19));
        mesh.rotateZ(b.life*2.5);
        glow.scale.setScalar(1+.5*intensity);
        glow.material.opacity=.24+.47*intensity;
      }
      if(b.kind==='rocket')this.fx.missileTrail(b.pos.x,b.pos.y,b.pos.z,counter?counterTint:0xffab43,true);
    }
    for(const {list,used} of this.shots.values())for(let i=used;i<list.length;i++)list[i].visible=false;
    this.kick=Math.max(0,this.kick-dt);
    this.frameCamera();
    this.crossings?.update(this.match);
    this.encounters?.update(this.match,this.camera,this.game._qualityIndex);
    this.world.update(dt,this.camera,this.game._qualityIndex);
    this.fx.update(dt,0);
  }
  frameCamera(){
    const {pilot:p,map}=this.match,cam=this.camera;
    cam.aspect=innerWidth/innerHeight;
    const back=(31-2.9*(p.speedFactor-1))*Math.max(1,.65/cam.aspect);
    v.copy(p.pos).addScaledVector(p.forward,-back).addScaledVector(p.up,6.4);
    const wall=trace(map,p.pos,v,1.2);
    cam.position.lerpVectors(p.pos,v,Math.max(.06,Math.min(1,wall-.035)));
    // Between cliff faces, move through the hull into a clear nose view.
    const shown=p.hp>0&&cam.position.distanceToSquared(p.pos)>=12*12;
    this.models[0].m.visible=shown;
    for(const trail of this.models[0].trails)trail.mesh.visible=shown;
    cam.position.addScaledVector(p.right,this.kick*Math.sin(87*this.match.time)*3);
    cam.quaternion.copy(p.q);
    cam.rotateX(-.055);
    cam.rotateZ(p.bank*.11);
    cam.fov=65+8*(p.speedFactor-1);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  }
  draw(){
    // A paused duel still redraws after rotation, with no physics tick.
    if(this.camera.aspect!==innerWidth/innerHeight)this.frameCamera();
    this.game.renderer.render(this.scene,this.camera);
  }
  dispose(){
    const g=this.game;
    this.match?.hazards.stop();
    g.scene.add(g.sceneryPool);
    this.fx.clear();this.world?.dispose();
    g._releaseEnvironment();
    releaseTree(this.scene);this.scene.clear();
    g.renderer.renderLists.dispose();
    audio.updateEngine(1,0,false,false);audio.stopMusic();
  }
}
