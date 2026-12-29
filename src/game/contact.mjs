import { wallTime } from './ordnance.mjs';

// Relative motion of both fuselages over one tick. The outer wings on a
// fighter remain good laser targets but are not part of its ram volume.
export function ramDistance(from, to, enemy, airframe) {
  const p=enemy.mesh.position, a=enemy.previous;
  const sy=airframe ? 1.38 : 1;
  const x=a.x-from.x, y=(a.y-from.y)*sy, z=a.z-from.z;
  const dx=p.x-to.x-x, dy=(p.y-to.y)*sy-y, dz=p.z-to.z-z;
  const t=Math.max(0,Math.min(1,-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)));
  return Math.hypot(x+t*dx,y+t*dy,z+t*dz);
}

// Track the rail centre through a scrolling cylinder. Keep a fast crossing
// even when the end of the tick is clear. Never drag a departing ship back.
export function resolveObstacle(p, from, to, scroll, x,y,z,r,h) {
  const radius=r+p.radius, height=h+p.radius;
  const dx=p.x-x, dz=to.z-z;
  const inside=Math.abs(p.y-y)<height && dx*dx+dz*dz<radius*radius;
  const t=wallTime(from,to,x,y,z,radius,height,scroll);
  if (!inside) {
    if (!(t>0 && t<1)) return false;
    // Exclude tangencies and a start already touching the surface.
    const u=Math.min(1,t+1e-5);
    const px=from.x+(to.x-from.x)*u-x, pz=dz+scroll*(1-u);
    return px*px+pz*pz<radius*radius && Math.abs(from.y+(to.y-from.y)*u-y)<height;
  }

  const up=y+height+.6, down=y-height-.6;
  const half=Math.sqrt(Math.max(0,radius*radius-dz*dz));
  const sideDepth=half-Math.abs(dx);
  // Deflect along the closest accessible face, including the underside
  // of a gantry. A floor-level footing cannot push the ship underground.
  if (up<=p.bounds.yMax && (from.y>=y+height || (p.y>=y && up-p.y<=sideDepth+.6))) {
    p.y=up;
    p.vy=Math.max(24,p.vy);
  } else if (down>=p.bounds.yMin && (from.y<=y-height || (p.y<y && p.y-down<=sideDepth+.6))) {
    p.y=down;
    p.vy=Math.min(-24,p.vy);
  } else {
    const entryX=Number.isFinite(t) ? from.x+(to.x-from.x)*t-x : dx;
    let side=Math.sign(entryX)||Math.sign(dx)||(x>0?-1:1);
    // While approaching the pier, clear its full width in one correction.
    // On the trailing face, use just the remaining cross-section.
    const width=(dz>0 ? radius : half)+.8;
    if (Math.abs(x+side*width)>p.bounds.x) side=-side;
    p.x=Math.max(-p.bounds.x,Math.min(p.bounds.x,x+side*width));
    p.vx=side*Math.max(60,Math.abs(p.vx)*.65);
  }
  return true;
}

// Polar cliffs use several stacked cylinders for each leaning column.
// Approach the innermost edge as one bank. The 15-unit reserve includes
// a banked wing, steering lag and the nose. Ease off once the tail clears.
// d is positive on approach. A gradual lateral taper also works on boost.
export function bankLimit(x, radius, d) {
  const ahead=Math.max(0,d-radius-30);
  const behind=Math.max(0,-d-radius-13);
  return Math.abs(x)-radius-15+.48*ahead+1.1*behind;
}

// A wingtip can enter a cliff while the fuselage clears it. Resolve
// only the protruding part of the banked wing, sliding along the face
// rather than inflating a sphere around the whole formation.
export function clearWingProbe(wing,offset,floor,x,y,z,r,h) {
  const dz=wing.z+offset.z-z, dx=wing.x+offset.x-x, dy=wing.y+offset.y-y;
  const radius=r+.7, height=h+.7;
  if (Math.abs(dy)>=height || dx*dx+dz*dz>=radius*radius) return;
  const depth=Math.sqrt(Math.max(0,radius*radius-dz*dz))-Math.abs(dx)+.25;
  const lift=(height-Math.abs(dy)+.25)*(dy>=0 ? 1:-1);
  if (Math.abs(lift)<depth && wing.y+lift>=floor && wing.y+lift<=96) {
    wing.y+=lift;
    if (wing.vy*lift<0) wing.vy=0;
  } else {
    const sign=Math.sign(dx)||Math.sign(wing.x-x)||1;
    wing.x=Math.max(-188,Math.min(188,wing.x+sign*depth));
    if (wing.vx*sign<0) wing.vx=0;
  }
}

// Cap the arc between proxies instead of capping the number of samples.
// Wide rings previously had uncovered gaps between every two cylinders.
export const rimSegments=(radius, arc, proxy)=>Math.max(6,Math.ceil(radius*Math.abs(arc)/proxy));

// The visible armoured footing extends 4 tube radii towards the aperture,
// with its centre 0.8 radii outboard. Keep even its edge outside the bore.
export const ringPierOffset=(radius,tube)=>radius+2.2*tube;
