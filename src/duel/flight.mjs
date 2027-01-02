import {traceRelief} from './relief.mjs';
import {Vector3,Quaternion,MathUtils} from 'three';
import {advanceDrive,BOOST,BRAKE,CRUISE,resetDrive} from '../game/drive.mjs';
import {bufferRoll,ROLL_DURATION,rollPhase} from '../game/barrelRoll.mjs';
import {computeBuildStats} from '../game/upgrades.js';

const vec=()=>new Vector3();
const {clamp}=MathUtils;
const a=vec(),b=vec(),c=vec(),axis=vec(),rot=new Quaternion();
const vertical=vec().set(0,1,0);
// Both aircraft share a cruise speed; only the pilot gets the higher boost.
const DUEL_SPEED=1.35;
const DUEL_CRUISE=CRUISE*DUEL_SPEED;
const PILOT_BOOST=3.50;
export const PILOT_MAX_SPEED=DUEL_CRUISE*PILOT_BOOST;
const airspeed=s=>DUEL_CRUISE*s.speedFactor;
// Heavy armour keeps its full HP and reflection bonus in a duel, but
// trades some sustained turn rate for that protection. Rail handling is unchanged.
export const TITAN_TURN=.94;
export function aircraft(id,side,map) {
  const build=computeBuildStats({},0,id), pos=new Vector3(-side*31,map.altitude+(side<0?18:0),side*325);
  if(id==='titan')build.steering=TITAN_TURN;
  const ship={id,side,build,pos,prev:pos.clone(),q:new Quaternion().setFromAxisAngle(vertical,side>0?0:Math.PI),
    oldSpan:vec(),span:vec(),forward:vec(),right:vec(),up:vec(),vel:vec(),bank:0,turn:0,lift:0,roll:0,rollTime:0,rollCd:0,queuedRoll:0,
    meter:100,hp:build.maxHp,fireCd:0,missileCd:0,bomb:1,lock:0,damageCd:0,flash:0,
    hits:0,shots:0,tail:0,warning:false,crashes:0};
  resetDrive(ship);
  basis(ship);
  ship.vel.copy(ship.forward).multiplyScalar(airspeed(ship));
  return ship;
}
function basis(s){
  s.forward.set(0,0,-1).applyQuaternion(s.q);
  s.right.set(1,0,0).applyQuaternion(s.q);
  s.up.set(0,1,0).applyQuaternion(s.q);
}

// Earliest segment hit against the same half-axes used to build each solid.
// Works in either direction and for a stationary segment within a body.
export function cross(x,y,z,dx,dy,dz){
  const c=x*x+y*y+z*z-1;
  if(c<=0)return 0;
  const b=x*dx+y*dy+z*dz;
  if(b>=0)return Infinity;
  const a=dx*dx+dy*dy+dz*dz,d=b*b-a*c;
  if(d<0)return Infinity;
  const t=c/(-b+Math.sqrt(d));
  return t<=1?t:Infinity;
}
export function trace(map,from,to,pad=0,hit=null){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  let best=Infinity,rock=null;
  if(map.base!=='space' && to.y<=pad)best=from.y>pad?(pad-from.y)/dy:0;
  for(const r of map.rocks){
    if(r.seed!==undefined)continue;
    const w=r.w+pad,h=r.h+pad,d=r.d+pad;
    const x=from.x-r.x,y=from.y-r.y,z=from.z-r.z;
    if((x>w&&x+dx>w)||(x< -w&&x+dx< -w)||(y>h&&y+dy>h)||(y< -h&&y+dy< -h)
      ||(z>d&&z+dz>d)||(z< -d&&z+dz< -d))continue;
    const t=cross(x/w,y/h,z/d,dx/w,dy/h,dz/d);
    if(t<best){rock=r;best=t;}
  }
  if(hit && best<=1){
    hit.point.lerpVectors(from,to,best);
    const p=hit.point;
    if(rock)hit.normal.set((p.x-rock.x)/(rock.w+pad)**2,(p.y-rock.y)/(rock.h+pad)**2,
      (p.z-rock.z)/(rock.d+pad)**2).normalize();
    else hit.normal.copy(vertical);
  }
  return traceRelief(map,from,to,pad,hit,best);
}

const contact={normal:vec(),point:vec()};
const front=vec(),end=vec(),bounce=vec();
export function rollAngle(s){
  return -s.roll*rollPhase(s.rollTime)*Math.PI*2;
}
function span(s,target){
  const angle=s.bank+rollAngle(s);
  return target.copy(s.right).multiplyScalar(Math.cos(angle)*7.4).addScaledVector(s.up,Math.sin(angle)*7.4);
}
export function fly(s,command,dt,game) {
  const {map}=game,pilot=s===game.pilot;
  s.prev.copy(s.pos);
  span(s,s.oldSpan);
  if(pilot)bufferRoll(s,s.rollTime,command.roll);
  for(const key of ['fireCd','missileCd','rollTime','damageCd','flash'])s[key]=Math.max(0,s[key]-dt);
  advanceDrive(s,command,dt,s.build.boostRegenMul,pilot?PILOT_BOOST:BOOST);
  // Only Thorne must wait beyond a full rotation. Player taps survive substeps.
  s.rollCd=pilot?s.rollTime:Math.max(0,s.rollCd-dt);
  const request=pilot?s.queuedRoll:command.roll;
  if(request && !s.rollCd){
    s.roll=request;s.queuedRoll=0;
    s.rollTime=ROLL_DURATION;s.rollCd=pilot?ROLL_DURATION:1.16;
    game.fx('roll',s);
  }
  const response=1-Math.exp(-8.8*dt);
  s.turn+=(clamp(command.x||0,-1,1)-s.turn)*response;
  s.lift+=(clamp(command.y||0,-1,1)-s.lift)*response;
  // Scale turn rate with deceleration so full brake retains the old turn
  // radius, without making aiming twitchier at cruise or during a boost.
  const brakeTurn=1+(DUEL_SPEED-1)*Math.max(0,1-s.speedFactor)/(1-BRAKE);
  const rate=brakeTurn*1.1*(s.build.steering||1)*clamp(1.27-.27*s.speedFactor,.68,1.18);
  axis.set(s.lift,-s.turn,0);
  const tilt=axis.length();
  if(tilt>.001)s.q.multiply(rot.setFromAxisAngle(axis.normalize(),Math.min(1,tilt)*dt*rate));
  basis(s);
  s.bank+=(-s.turn*.92-s.bank)*(1-Math.exp(-6.8*dt));
  const space=map.base==='space',p=s.pos;
  // Continuous return assistance inside a wide buffer, never a position wrap.
  a.copy(p);
  if(!space)a.y=0;
  const r=a.length(),margin=96+98*s.speedFactor;
  const edge=clamp((r-map.radius+margin)/margin,0,1);
  const high=space?0:clamp((p.y-map.height+margin)/margin,0,1);
  s.warning=edge>.15||high>.15;
  if(edge>0||high>0){
    a.normalize().multiplyScalar(-edge);a.y-=high;
    a.normalize();
    axis.crossVectors(s.forward,a);
    if(axis.lengthSq()<1e-7)axis.copy(s.right);
    const angle=Math.min(s.forward.angleTo(a),dt*(Math.max(edge,high)*4.8));
    s.q.premultiply(rot.setFromAxisAngle(axis.normalize(),angle));
    basis(s);
  }
  s.vel.copy(s.forward).multiplyScalar(airspeed(s));
  const phase=rollPhase(s.rollTime);
  if(phase)s.vel.addScaledVector(s.right,s.roll*45*Math.sin(phase*Math.PI));
  p.addScaledVector(s.vel,dt);
  // Sweep the old and new wing positions through a roll. Both tips and
  // the fuselage compete for the earliest contact, regardless of side.
  span(s,s.span);
  let first=Infinity;
  for(let wing=-1;wing<=1;wing++){
    const pad=wing?1.15:3.2;
    front.copy(s.prev).addScaledVector(s.oldSpan,wing);
    end.copy(p).addScaledVector(s.span,wing);
    const t=trace(map,front,end,pad,contact);
    if(t<first){first=t;bounce.copy(contact.normal);}
  }
  if(first<=1){
    p.lerpVectors(s.prev,p,first).addScaledVector(bounce,1.35);
    if(!space)p.y=Math.max(4,p.y);
    const into=s.forward.dot(bounce);
    if(into<.12){
      b.copy(s.forward).addScaledVector(bounce,.36-1.52*into).normalize();
      s.q.premultiply(rot.setFromUnitVectors(s.forward,b));
      basis(s);
      span(s,s.span);
      s.vel.copy(s.forward).multiplyScalar(airspeed(s));
    }
    if(!s.damageCd){
      s.damageCd=.88;s.crashes++;
      game.hurt(s,Math.round(7+6*s.speedFactor),'impact');
    }
  }
  s.q.normalize();
}

// Steer towards an absolute point in the aircraft's rotating frame.
export function pointAt(s,point,out){
  c.subVectors(point,s.pos).normalize();
  let x=c.dot(s.right),y=c.dot(s.up);
  const z=c.dot(s.forward);
  if(z<0 && Math.hypot(x,y)<.045)x=s.turn<0?-.25:.25;
  const k=1/Math.max(.24,Math.hypot(x,y));
  out.x=x*k;out.y=y*k;
  return out;
}
export function terrainAhead(s,map,seconds,extra=7){
  end.copy(s.pos).addScaledVector(s.forward,seconds*airspeed(s));
  return trace(map,s.pos,end,extra);
}
