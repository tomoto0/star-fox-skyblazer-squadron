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
