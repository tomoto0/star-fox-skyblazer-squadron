import { BOOST, CRUISE } from './drive.mjs';

export const DRIFT = .35;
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
export function intercepts(a,b,c,d,r) {
  const x=a.x-c.x, y=a.y-c.y, z=a.z-c.z;
  const dx=b.x-d.x-x, dy=b.y-d.y-y, dz=b.z-d.z-z;
  const t=Math.max(0,Math.min(1,-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)));
  return (x+dx*t)**2+(y+dy*t)**2+(z+dz*t)**2<=r*r;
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
