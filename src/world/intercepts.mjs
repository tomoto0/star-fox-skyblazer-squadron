// Intercept runs start at a physical distance before the first opening.
// start, spacing and aircraft travel are all in world units. Sign flips
// alternate wings so neither side gets the same shot on the return pass.
const runs = [null,
// type        ships lead gap   motion      side pitch   rate
  ['drone',       5, 184, 27, 'peel',         1,  .14, 1.45],
  ['drone',       5, 143, 36, 'corkscrew',   -1,  .42, 2.10],
  ['drone',       4,  94, 30, 'dive',         1,  .56, 1.36],
  ['scout',       3, 126, 40, 'cross',       -1, -.24, 1.80],
  ['drone',       4,  98, 38, 'rise',         1,  .50, 2.12],
  ['drone',       3,  81, 44, 'peel',        -1, -.43, 1.72],
  ['strafer',     3, 108, 42, 'dive',        -1,  .66, 2.48],
  ['fighter',     4, 162, 43, 'cross',        1,  .46, 2.66],
  ['ray',         3,  83, 38, 'rise',        -1,  .58, 1.92],
  ['fighter',     4, 135, 45, 'peel',         1,  .52, 2.64],
  ['scout',       4, 103, 36, 'rise',         1,  .64, 2.72],
  ['drone',       4, 105, 32, 'dive',        -1,  .42, 2.20],
];
fullGame: runs.push(
  ['harrier',     5, 151, 42, 'cross',       -1, -.35, 3.15],
  ['phantom',     3, 125, 57, 'cross',        1,  .62, 2.51],
  ['harrier',     5, 138, 55, 'corkscrew',    1,  .65, 3.48],
  ['phantom',     3, 108, 54, 'corkscrew',   -1,  .56, 2.82],
  ['skate',       4, 144, 50, 'braid',        1,  .57, 2.43],
  ['skate',       3, 102, 52, 'peel',        -1,  .55, 2.56],
  ['skate',       4, 134, 52, 'corkscrew',   -1,  .53, 2.80],
  ['weaver',      3, 125, 61, 'braid',       -1,  .48, 2.15],
  ['skate',       3, 108, 56, 'rise',         1,  .59, 2.50],
  ['kestrel',     3, 129, 51, 'ripple',       1,  .51, 2.12],
  ['scarab',      3, 131, 60, 'peel',        -1,  .55, 2.25],
  ['kestrel',     3, 147, 57, 'rise',         1,  .54, 2.54],
  ['nautilus',    3, 126, 57, 'corkscrew',  -1,  .43, 2.37],
  ['nautilus',    3, 104, 52, 'ripple',       1,  .51, 2.35],
);

export function interceptPlan(wave,sequence=0) {
  const [type,count,lead,gap,motion,side,pitch,rate]=runs[wave];
  return {type,count:sequence ? Math.min(count,3) : count,lead,gap,motion,
    side:sequence%2 ? -side:side,pitch,rate,released:0};
}

// At most one new aircraft per tick, even after a slow frame. The final
// patrol flies off before the end of the wave and cannot stall a clear.
export function releaseInterceptor(course, s) {
  const plan=course.intercept;
  if (plan.released>=plan.count || s<course.first-plan.lead+plan.gap*plan.released) return null;
  const rank=plan.released++;
  return {plan,rank,side:rank%2 ? -plan.side:plan.side};
}

export function attackOffset(run,age,z,out) {
  const {plan,rank,side}=run;
  const t=age*plan.rate+rank*.63;
  let x=side*.74, y=plan.pitch;
  switch(plan.motion) {
    case 'ripple': x*=Math.sin(t)*.85; y*=Math.cos(t*1.6); break;
    case 'braid': x*=Math.cos(t); y*=side*Math.sin(2*t); break;
    case 'peel': x*=Math.min(1,age*.64); y*=Math.cos(t); break;
    case 'cross': x*=Math.cos(t); y*=side*Math.sin(t); break;
    case 'dive': y*=Math.cos(Math.min(Math.PI,age*plan.rate)); x*=.65+.34*Math.sin(t); break;
    case 'rise': y*=-Math.cos(Math.min(Math.PI,age*plan.rate)); x*=.78+.21*Math.sin(t); break;
    case 'corkscrew': x*=Math.cos(t); y*=side*Math.sin(t); break;
  }
  // Break off before reaching the cockpit instead of ramming the safe line.
  const peel=Math.max(0,Math.min(1,(z+77)/42));
  out.x=x+(side*.95-x)*peel;
  out.y=y+(side*.34-y)*peel;
  return out;
}

// At a split, passing fighters bank away from the occupied channel. Pick
// the nearest lane once and hold the bank through the pilot's plane.
export function clearFork(e,pass) {
  const p=e.mesh.position;
  if (e.flyout && !pass.lanes.includes(e.flyout)) e.flyout=null;
  if (!e.flyout) {
    let distance=Infinity;
    for (const lane of pass.lanes) {
      const dx=p.x-lane.x, dy=p.y-lane.y;
      if (Math.abs(dx)>lane.rx+18 || Math.abs(dy)>lane.ry+23) continue;
      const d=dx*dx+dy*dy;
      if (d<distance) { e.flyout=lane;distance=d; }
    }
  }
  const lane=e.flyout;
  if (!lane) return;
  const side=Math.sign(lane.x-pass.center);
  const u=Math.min(1,Math.max(0,(p.z+108)/68));
  const k=u*u*(3-2*u);
  // Climb above the beacon before reaching the rock shoulder. Beyond
  // twelve units of outward bank the widest ridges clip the outer wing.
  p.x+=(lane.x+side*12-p.x)*k;
  p.y+=Math.max(0,lane.y+lane.ry+16-p.y)*k;
}
