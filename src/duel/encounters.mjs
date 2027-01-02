import {Group,Vector3} from 'three';
import {Visitor} from '../world/wildlife.mjs';
import {cross,trace} from './flight.mjs';

// Components in m/s: across the flight lane, down, towards the merge.
// Layouts stay on the existing access path. No encounters in test volumes.
const skies=new Map([
  ['atoll',   {beast:'Crestwing',motion:'glide',scale:1.20,tint:0xffdda4,flight:[30,12,56],fall:[21,54,66],first:2.35,gap:7.4}],
  ['cascade', {beast:'Crestwing',motion:'dive', scale:1.04,tint:0x96faff,flight:[32,32,65],fall:[14,61,73],first:2.2,gap:6.9,left:true}],
  ['ember',   {beast:'Caldera',  motion:'breach',scale:1.45,tint:0xff9a65,flight:[36,18,68],fall:[32,72,85],first:2.4,gap:6.6,fireFirst:true,left:true}],
  ['drift',   {beast:'Crestwing',motion:'drift',scale:1.33,tint:0xd8affe,flight:[36,24,81],fall:[34,51,89],first:2.5,gap:7.7,fireFirst:true}],
]);
const a=new Vector3(),b=new Vector3(),hull=new Vector3(),part=new Vector3(),center=new Vector3();
const shipRadius=s=>3.6*(s.build.shotRadiusMul||1);

// Choose the corridor just once, at the sound cue. Never read the controls or
// steer towards a fighter after the lane lights up. Try the opposite shoulder
// and a narrower approach in canyons; don't materialise inside a ridge.
function lane(map,ship,sky,meteor,side,lead){
  const [across,down,inward]=meteor?sky.fall:sky.flight;
  const heading=ship.forward.clone().setY(0);
  if(heading.lengthSq()<.001)heading.copy(ship.up).setY(0);
  heading.normalize();
  const right=new Vector3(-heading.z,0,heading.x);
  const mark=ship.pos.clone().addScaledVector(ship.forward,lead*Math.min(156,ship.vel.dot(ship.forward)));
  if(map.base!=='space')mark.y=Math.max(14,mark.y);
  if(trace(map,ship.pos,mark,4)<=1)return null;
  const pad=meteor?8:6*sky.scale;
  for(const bank of [side,-side,side*.43,-side*.43]){
    const vel=heading.clone().multiplyScalar(-inward).addScaledVector(right,-across*bank).setY(-down);
    const pass=mark.clone().addScaledVector(right,-4*bank);
    const start=pass.clone().addScaledVector(vel,-lead);
    if(trace(map,start,pass,pad)<=1||trace(map,ship.pos,start)<=1)continue;
    const coast=meteor?2.3:1.85;
    const wall=trace(map,pass,a.copy(pass).addScaledVector(vel,coast),pad);
    return {start,vel,pass,side:Math.sign(bank),duration:lead+Math.min(wall,1)*coast,land:wall<=1};
  }
  return null;
}

// Same sub-tick for the hull, articulated wing/tail probe, and cover rays.
// Check the path back to the body too: a wing protruding through a narrow
// ridge cannot hurt a fighter on its sheltered side.
function contact(map,s,e,old,now,r,from,to,stop){
  const radius=r+shipRadius(s);
  a.subVectors(old,s.prev).divideScalar(radius);
  b.subVectors(now,s.pos).divideScalar(radius).sub(a);
  const u=cross(a.x,a.y,a.z,b.x,b.y,b.z);
  if(u>1||u>=stop||from+u*(to-from)<(s.side===1?e.pilotArmed:e.armed))return false;
  hull.lerpVectors(s.prev,s.pos,u);
  part.lerpVectors(old,now,u);
  if(trace(map,part,hull)<=1)return false;
  if(e.meteor)return true;
  center.lerpVectors(e.prev,e.pos,u);
  return trace(map,center,part)>1&&trace(map,center,hull)>1;
}

export class DuelHazards {
  constructor(map){
    this.map=map;this.sky=skies.get(map.id);
    this.time=0;this.next=this.sky?.first;this.serial=0;this.active=null;
    this.cooldown=new Map();
    if(!this.sky)return;
    // The campaign rig supplies BOTH morph targets and their moving hit probes.
    // One rig per match, never one per pass; DuelView owns its scene lifetime.
    this.posture={};
    this.visitor=new Visitor(new Group());
    this.visitor.show({kind:this.sky.beast,scale:this.sky.scale});
    this.visitor.active.mesh.material.color.setHex(this.sky.tint);
  }
  announce(m){
    const i=this.serial,sky=this.sky;
    const meteor=!!(i%2)!==!!sky.fireFirst,lead=meteor?2.4:2.55;
    const side=(sky.left?-1:1)*(i%4<2?1:-1)*(meteor?-1:1);
    // Teach both shapes in the opening merge. Over six passes each aircraft
    // supplies three lanes, including both hazards. Cover can veto either one.
    const rival=i%6===2||i%6>=4;
    let focus=rival?m.ace:m.pilot;
    let route=lane(m.map,focus,sky,meteor,side,lead);
    if(!route){
      focus=rival?m.pilot:m.ace;
      route=lane(m.map,focus,sky,meteor,side,lead);
    }
    if(!route){this.next=m.time+.6;return;}
    const e=this.active={...route,meteor,kind:meteor?'meteor':'monster',motion:sky.motion,
      born:m.time,armed:m.time+1.15,passAt:m.time+lead,end:m.time+route.duration,
      pos:route.start.clone(),prev:route.start.clone(),hit:new Set(),sounded:false,
      radius:meteor?8:(sky.beast==='Caldera'?19:27)*sky.scale,pilotArmed:Infinity};
    this.next=m.time+(i===0?4.8:sky.gap);this.serial++;
    m.fx('lane',focus,e);
    if(!meteor){
      this.visitor.fresh=true;
      this.pose(e,0);
    }
    if(focus===m.pilot||route.pass.distanceToSquared(m.pilot.pos)<370**2||this.threat(m.pilot))this.warn(m,e);
  }
  warn(m,e){
    e.pilotArmed=m.time+1.15;
    m.fx('hazardWarn',m.pilot,e);
  }
  pose(e,age){
    const {pos,vel,side}=e,p=this.posture;
    p.x=pos.x;p.y=pos.y;p.z=pos.z;
    p.yaw=Math.atan2(vel.x,vel.z);
    p.pitch=-Math.asin(vel.y/vel.length());
    p.bank=side*(.22*Math.sin(age*2.2)+(e.motion==='drift'?.48:.09));
    this.visitor.animate(e,p,age);
    // Visitor normally leaves rail Z to its parent. Duel positions are absolute.
    this.visitor.active.mesh.position.z=pos.z;
  }
  // A conservative envelope for decision-making, not the damage volume. The
  // offset and velocity are relative only for the forecast, never in the API.
  threat(s){
    const e=this.active;
    if(!e||e.hit.has(s))return null;
    const remaining=e.end-this.time,r=e.radius+shipRadius(s);
    a.subVectors(e.pos,s.pos).divideScalar(r);
    b.subVectors(e.vel,s.vel).multiplyScalar(remaining/r);
    const t=cross(a.x,a.y,a.z,b.x,b.y,b.z)*remaining;
    if(!Number.isFinite(t)||this.time+t<this.cooldown.get(s)||trace(this.map,s.pos,e.pos)<=1||
        trace(this.map,s.pos,hull.copy(s.pos).addScaledVector(s.vel,t),3)<=1)return null;
    return {pos:e.pos,vel:e.vel,radius:e.radius,eta:t};
  }
  sweep(m,s,e,from,to,stop){
    if(e.hit.has(s)||from<this.cooldown.get(s)||s.damageCd>0||s.hp<=0)return;
    if(e.meteor){
      if(!contact(m.map,s,e,e.prev,e.pos,e.radius,from,to,stop))return;
    }else{
      const v=this.visitor;
      if(!v.active.samples.some(p=>contact(m.map,s,e,p.old,p.now,p.r*v.scale,from,to,stop)))return;
    }
    e.hit.add(s);
    this.cooldown.set(s,to+3);
    m.hurt(s,e.meteor?8:9,e.kind);
  }
  tick(m){
    if(!this.sky)return;
    const from=this.time,to=this.time=m.time,e=this.active;
    if(!e){if(to+1e-8>=this.next)this.announce(m);return;}
    if(to<=from)return;
    const age=to-e.born;
    e.prev.copy(e.pos);
    e.pos.copy(e.start).addScaledVector(e.vel,age);
    if(!e.meteor)this.pose(e,age);
    if(!Number.isFinite(e.pilotArmed)&&((to<e.passAt&&e.pos.distanceToSquared(m.pilot.pos)<300**2)||this.threat(m.pilot)))this.warn(m,e);
    if(!e.sounded&&to>=e.passAt-.75&&to>=e.pilotArmed){
      e.sounded=true;
      m.fx('hazardPass',m.pilot,e);
    }
    // Clip the LAST relative sweep, rather than despawning at the start of
    // a long frame or moving the ship a full tick against a stopped object.
    if(to>=e.armed){
      const stop=(e.end-from)/(to-from);
      this.sweep(m,m.pilot,e,from,to,stop);
      this.sweep(m,m.ace,e,from,to,stop);
    }
    if(to>=e.end){
      e.pos.copy(e.start).addScaledVector(e.vel,e.duration);
      if(e.land&&e.meteor)m.fx('hazardLand',m.pilot,e);
      this.active=null;
    }
  }
  stop(){this.active=null;this.cooldown.clear();}
}
