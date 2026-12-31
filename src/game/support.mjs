import { DRIFT, SUPPORT_SPEED } from './ordnance.mjs';

// Reacquire after each pulse. A rail correction or a newly spawned craft
// must never imply a huge lead. Shorten the extrapolation during turns.
export function leadContact(origin,enemy,dt,out) {
  if (!enemy?.alive || enemy.dying) return false;
  const p=enemy.mesh.position, prev=enemy.previous;
  if (p.z>origin.z-10 || p.z< -360) return false;
  const inv=prev && dt>0 ? 1/dt : 0;
  const x=p.x-origin.x, y=p.y-origin.y, z=p.z-origin.z;
  let vx=(p.x-(prev?.x??p.x))*inv, vy=(p.y-(prev?.y??p.y))*inv, vz=(p.z-(prev?.z??p.z))*inv;
  if (vx*vx+vy*vy+vz*vz>230**2) vx=vy=vz=0;
  const k=SUPPORT_SPEED**2-vx*vx-vy*vy-vz*vz;
  const dot=x*vx+y*vy+z*vz;
  const time=(dot+Math.sqrt(dot*dot+k*(x*x+y*y+z*z)))/k;
  if (z+time*vz> -6) return false;
  const lead=Math.min(.24,time);
  out.set(p.x+lead*vx,p.y+lead*vy,p.z+lead*vz);
  return true;
}

// Commit to one break and leave a recovery interval. Steering itself still
// runs through the regular acceleration, bank and terrain limits.
export function chooseBreak(wing,rounds,scroll,floorMin,plan) {
  let soon=.62;
  for (const round of rounds) {
    if (!round.active || round.deflected || round.targetWingmate!==wing) continue;
    const p=round.mesh.position, v=round.vel;
    const speed=v.z+scroll*DRIFT-wing.vz;
    if (speed<=0 || p.z>=wing.z) continue;
    const t=(wing.z-p.z)/speed;
    if (t<.16 || t>=soon) continue;
    // Patrol turns change velocity quickly. A guided round can turn
    // inward during the coast, so leave more clearance for a live lock.
    const coast=Math.min(t,round.homing ? .16 : .31);
    const x=p.x+(v.x+.5*round.curveX*t)*t-wing.x-wing.vx*coast;
    const y=p.y+(v.y+.5*round.gravity*t)*t-wing.y-wing.vy*coast;
    const range=round.radius+(round.homing ? 17:10);
    if (x*x+y*y>range*range) continue;
    const vertical=wing.def.role==='cover' || Math.abs(wing.x)>140;
    const side=x===0 ? (wing.def.role==='point'?-1:1) : -Math.sign(x);
    plan.x=wing.x+(vertical?4:21)*side;
    const climb=wing.y<floorMin+17 || (wing.y<77 && y<=0);
    plan.y=wing.y+(vertical?17:6)*(climb?1:-1);
    plan.remaining=Math.min(.44,t+.04);
    soon=t;
  }
  return soon<.62;
}

// A lock is real only while a pursuer can still act. Neutralising the pair
// via scenery or friendly fire must not award a rescue to the player.
export function underPursuit(wing,list) {
  return list.some(e=>e.forcedWingmate===wing && e.alive && !e.dying);
}

export function supportDamage(type,radius) {
  if (type==='rail' || type==='superwave') return 15;
  if (radius>1.5) return 12;
  if (['missile','homing','torpedo','swarm','pursuit'].includes(type)) return 10;
  return 7;
}

export function restoreShield(wing,dt) {
  const repairing=wing.hidden>0;
  if (!repairing && (wing.danger>0 || wing.targetedBy>0 || wing.recharge>0)) return;
  wing.hp=Math.min(wing.maxHp,wing.hp+(repairing?11:.65)*dt);
}

// Lower scores win. A pilot in distress is a higher priority than a
// convenient second shot at a contact another wing is already engaging.
export function targetCost(wing,e) {
  const p=e.mesh.position,role=wing.def.role;
  const rescue=e.allyTarget && e.allyTarget!==wing && e.allyTarget.hidden<=0;
  const delta=p.y-wing.y;
  let cost=Math.hypot(p.x-wing.x,delta)+(wing.z-p.z)*.45;
  if (rescue) cost-=(role==='escort'?67:31)+(e.allyTarget.danger>0?42:0);
  if (role==='point') {
    if (e.hp<=3) cost-=24;
    if (p.y<34) cost-=12;
  } else if (role==='cover') {
    if (!rescue && p.y<18) return Infinity;
    if (p.y>=42) cost-=21;
  }
  return cost;
}

// Choose the tightest local group instead of averaging unrelated flights.
// Only run on a ready bomb rack. Reuse the caller's point for every pass.
export function bombGroup(list,origin,out) {
  const eligible=e=>e.alive && !e.dying && e.mesh.position.z> -250 &&
    e.mesh.position.z<origin.z-14;
  let most=2,best=Infinity;
  for(const seed of list){
    if(!eligible(seed))continue;
    const c=seed.mesh.position;
    let x=0,y=0,z=0,count=0;
    for(const e of list){
      if(!eligible(e))continue;
      const p=e.mesh.position;
      if(c.distanceToSquared(p)>40*40)continue;
      count++;x+=p.x;y+=p.y;z+=p.z;
    }
    const range=c.distanceToSquared(origin);
    if(count>most || (count===most && count>=3 && range<best)){
      most=count;best=range;
      out.set(x/count,y/count,z/count);
    }
  }
  return most>=3?out:null;
}
