import { BOOST, CRUISE } from './drive.mjs';

export const DRIFT = .35;
export const SUPPORT_SPEED = 520;

// Impact, wall contact and timeout resolve exactly once at the clipped point.
// Visual scale affects the fireball, the radius upgrade also moves the front.
export function detonateCharge(game, shot) {
  if (!shot.active) return;
  shot.active = shot.mesh.visible = false;
  // A lock stores a closure over the complete target. Park only the rocket.
  shot.target = shot.outpost = null;
  const p = shot.mesh.position;
  if (game.boss?.alive && game.boss.hitTest(p, 8)) game.boss.addScorch(p);
  const radius = 27 * (shot.radMul ?? 1);
  game.explodeAt(p, true, { scaleMul: 1.14, lightColor: 0xffb662 });
  game.particles.missileImpact(p, radius, shot.trailCol);
  game._areaDamage(p, radius, 5 * (shot.dmgMul ?? 1), true);
}

export function coverCandidate(b, boss, alert) {
  return b.active && !b.deflected && b.shootable &&
    !!(b.targetWingmate || boss || (alert && (b.homing || b.splitT>0)));
}

// Solve |relativePosition + incomingVelocity*t| = supportSpeed*t.
// NOVA can cover a crossing missile as well as a head-on one. Use the
// current rail speed and reject interceptions beyond the gun's forward arc.
export function coverPoint(origin, b, scroll, out) {
  const p=b.mesh.position, v=b.vel;
  const x=p.x-origin.x,y=p.y-origin.y,z=p.z-origin.z;
  const vz=v.z+DRIFT*scroll;
  if (z> -24 || z< -155 || vz<=0) return Infinity;
  const d2=x*x+y*y+z*z, dot=x*v.x+y*v.y+z*vz;
  const speed2=SUPPORT_SPEED**2-v.x*v.x-v.y*v.y-vz*vz;
  if (speed2<=0 || d2>175*175) return Infinity;
  const time=(dot+Math.sqrt(dot*dot+d2*speed2))/speed2;
  if (z+vz*time> -8) return Infinity;
  // A shell may airburst on its proximity fuse before the clock runs out.
  // Do not spend the escort's shot on an already dispersed target.
  if (b.splitT>0) {
    const distance=-20-p.z-vz*time;
    if (distance<MIN_BURST_RANGE || clusterBurst(distance,b.splitT-time,v.z)) return Infinity;
  }
  out.set(p.x+v.x*time,p.y+v.y*time,p.z+vz*time);
  return time;
}
export const FRAGMENT_SPEED = 112;
const maxDrift = DRIFT * CRUISE * BOOST;

// Retest moving muzzles when a scheduled round is actually released.
// Reserve four units for both hit radii in addition to steering time.
export function burstRoom(depth, speed, drift) {
  return depth>=4+(speed+drift)*.37;
}
export const MIN_BURST_RANGE = 3 + (FRAGMENT_SPEED + maxDrift) * .40;

// A shell first seen too close to split stays a single shootable target.
// Arm the fuse early enough for one long tick at maximum closing speed.
export function clusterBurst(distance, fuse, vz) {
  if (distance < MIN_BURST_RANGE) return false;
  return fuse <= 0 || distance <= MIN_BURST_RANGE + (Math.max(0, vz) + maxDrift) * .05;
}

// Integrate the arc analytically. Use the same acceleration for the HUD
// forecast and for contact at the pilot's plane, including during braking.
export function advanceArc(pos, vel, ax, ay, dt) {
  pos.x += (vel.x + .5*ax*dt)*dt;
  pos.y += (vel.y + .5*ay*dt)*dt;
  pos.z += vel.z*dt;
  vel.x += ax*dt;
  vel.y += ay*dt;
}

export function incomingShot(b, player, z, scroll, out) {
  if (b.deflected || b.targetWingmate || b.homing || b.helixR || b.splitT>0) return Infinity;
  const pos=b.mesh.position, vel=b.vel;
  const closing=vel.z + scroll*DRIFT;
  if (closing<=0 || pos.z>=z) return Infinity;
  const t=(z-pos.z)/closing;
  if (t>.72) return Infinity;
  const x=pos.x+(vel.x+.5*b.curveX*t)*t, y=pos.y+(vel.y+.5*b.gravity*t)*t;
  // Show only the round that intersects the current lane or a short coast.
  const dx=x-player.x, dy=y-player.y, coast=Math.min(t,.14);
  const r2=(player.radius+b.radius+4)**2;
  if (dx*dx+dy*dy>r2 && (dx-player.vx*coast)**2+(dy-player.vy*coast)**2>r2) return Infinity;
  out.set(x,y,z);
  return t;
}

// Compare the paths over one tick in the moving target's frame. Checking
// only the endpoints misses two fast projectiles travelling in opposite directions.
// The end of a wall-clipped segment may be only partway through a tick.
// Compare both objects over the same time interval, up to the first impact.
export function closestSquared(a,b,c,d,endA=1,endB=1) {
  const x=a.x-c.x, y=a.y-c.y, z=a.z-c.z;
  const until=Math.min(endA,endB);
  if (until<=0) return x*x+y*y+z*z;
  const dx=(b.x-a.x)/endA-(d.x-c.x)/endB;
  const dy=(b.y-a.y)/endA-(d.y-c.y)/endB;
  const dz=(b.z-a.z)/endA-(d.z-c.z)/endB;
  const t=Math.max(0,Math.min(until,-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)));
  return (x+dx*t)**2+(y+dy*t)**2+(z+dz*t)**2;
}

export function intercepts(a,b,c,d,r,endA,endB) {
  return closestSquared(a,b,c,d,endA,endB)<=r*r;
}

// A support shot must beat its target to the protected craft and clear
// the same solid faces that stop ordinary lasers.
export function coverLane(game,origin,aim,round,flight,scroll) {
  const target=round.targetWingmate;
  if (target && (target.hidden>0 || target.hp<=0 || !target.mesh.visible ||
      aim.z>=target.z+(target.vz??0)*flight-4)) return false;
  return supportLane(game,origin,aim,flight,scroll);
}

// In terrain space the far end of the ray moves back by one flight's
// scroll. The same relative displacement is used in the cylinder sweep.
const sightEnd={x:0,y:0,z:0};
export function supportLane(game,origin,aim,flight,scroll,pad=0) {
  if (aim.z>=origin.z) return false;
  const shift=scroll*flight;
  sightEnd.x=aim.x; sightEnd.y=aim.y; sightEnd.z=aim.z-shift;
  if (game.terrain.traceCourse(origin,sightEnd,pad)) return false;
  let clear=true;
  game.forEachWorldObstacle((x,y,z,r,h)=>{
    if (clear && wallTime(origin,aim,x,y,z+shift,r+pad,h+pad,shift)<=1) clear=false;
  },aim.z-shift,origin.z);
  return clear;
}

// The broad phase follows the projectile instead of using the pilot's
// local collision band. A distant tower must stop a laser on the same tick
// as a nearby one. Keep the full scroll interval when tracing the tunnel.
export function clipWorldShot(game, shot, pad=0) {
  const a=shot.previous, b=shot.mesh.position, scroll=game.terrain._scrollStep;
  let limit=1, surface=0;
  shot.outpost=null;
  game.forEachWorldObstacle((x,y,z,r,h,_damage,obstacle,metal)=>{
    const t=wallTime(a,b,x,y,z,r+pad,h+pad,scroll);
    if (t<=limit) {
      limit=t;
      surface=metal ? 2:1;
      shot.outpost=obstacle?.isOutpost ? obstacle : null;
    }
  }, Math.min(a.z+scroll,b.z)-pad, Math.max(a.z+scroll,b.z)+pad);
  shot.until=limit;
  const course=game.terrain.traceCourse(a,b,pad,true,limit,shot);
  if (course) {shot.outpost=null;return course.metal ? 2:1;}
  if (surface) b.lerpVectors(a,b,limit);
  return surface;
}

// First overlap between the swept horizontal disk and the vertical slab.
// The cylinder is at its end-of-tick position. A miss returns Infinity.
export function wallTime(a,b,x,y,z,r,h,scroll) {
  const ox=a.x-x, oy=a.y-y, oz=a.z-z+scroll;
  const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z-scroll;
  if (Math.abs(ox)>r+Math.abs(dx) || Math.abs(oz)>r+Math.abs(dz) ||
      Math.abs(oy)>h+Math.abs(dy)) return Infinity;
  let lo=0, hi=1;
  if (dy) {
    const t=-oy/dy, half=h/Math.abs(dy);
    lo=Math.max(0,t-half); hi=Math.min(1,t+half);
    if (hi<lo) return Infinity;
  }
  const u=dx*dx+dz*dz, v=ox*dx+oz*dz, w=ox*ox+oz*oz-r*r;
  if (u<1e-10) return w<=0 ? lo : Infinity;
  const discriminant=v*v-u*w;
  if (discriminant<0) return Infinity;
  const root=Math.sqrt(discriminant);
  lo=Math.max(lo,(-v-root)/u);
  return lo<=Math.min(hi,(-v+root)/u) ? lo : Infinity;
}
