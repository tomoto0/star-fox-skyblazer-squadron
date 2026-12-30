import { interceptPlan } from './intercepts.mjs';

// Course coordinates are local to a 300-unit scrolling section. s increases
// along the flight path (-Z). Each key is [centre X, centre Y, half-width,
// half-height]. The same loft samples drive the mesh, steering and hit tests.
const routes = [null,
  ['Reef Arches', 'arches', [[-12,24,45,27],[20,31,38,25],[-14,22,34,22]]],
  ['Tidal Tube', 'tube', [[0,30,40,27],[23,42,32,23],[12,29,29,21],[-16,21,35,22]]],
  ['Breakwater', 'steps', [[-12,20,38,21],[0,35,34,22],[18,50,32,23]]],
  ['Switchback', 'canyon', [[-24,22,34,23],[12,26,25,22],[35,34,23,22],[-9,26,27,22]]],
  ['Cascade Vault', 'vault', [[8,45,35,25],[-18,25,27,20],[-15,20,25,19],[12,47,31,22]]],
  ['Needle Eye', 'arches', [[-31,23,29,21],[12,48,26,19]]],
  ['Lava Steps', 'steps', [[-6,22,43,20],[0,55,35,21],[16,29,34,19],[18,58,30,21]]],
  ['Kiln Slalom', 'gates', [[-35,32,28,23],[23,50,25,21],[-27,30,26,21]]],
  ['Fang Pass', 'canyon', [[22,46,29,21],[-12,41,23,18],[-23,21,24,19]]],
  ['Wind Cut', 'canyon', [[-16,42,32,23],[22,55,23,21],[0,30,22,19],[-32,22,24,20]]],
  ['Sun Locks', 'lifts', [[0,30,31,19],[-18,55,27,18],[14,28,27,18]]],
  ['Buried Vault', 'vault', [[25,53,32,24],[8,28,26,19],[-16,20,24,18]]],
];
fullGame: routes.push(
  ['Blast Doors', 'sliders', [[-30,48,28,22],[26,26,27,20],[-18,56,26,20]]],
  ['Obsidian Cut', 'gates', [[-35,53,26,21],[23,26,24,20]]],
  ['Rift Spiral', 'tube', [[-19,28,31,23],[-26,51,27,21],[5,65,26,20],[27,42,26,20],[6,23,29,21]]],
  ['Crown Ascent', 'tube', [[19,24,32,22],[-15,40,27,21],[11,68,25,20]]],
  ['Blue Fault', 'steps', [[-23,24,33,21],[12,50,26,19],[33,36,25,20],[-8,23,27,20]]],
  ['Scissor Pass', 'shears', [[-21,44,31,22],[15,25,28,20],[-8,52,27,21]]],
  ['Glass Helix', 'vault', [[16,48,31,22],[-13,61,28,21],[-29,34,26,20],[0,23,26,19],[26,46,28,22]]],
  ['Tidal Locks', 'locks', [[-21,30,30,21],[14,48,27,20],[22,30,25,20],[-17,53,27,21]]],
  ['Solar Chimney', 'tube', [[-18,24,31,21],[8,47,27,21],[-8,70,25,19]]],
  ['Steam Gardens','arches',[[-20,25,33,22],[19,47,29,21],[35,28,27,21],[-4,55,27,21]]],
  ['Pendulum Rise','canyon',[[30,48,32,23],[7,24,26,21],[-28,42,25,21],[-8,60,26,20],[18,28,31,21]]],
  ['Cinder Stair','steps',[[-20,56,34,20],[18,25,29,21],[9,55,25,20],[-29,35,27,21],[-5,61,28,21]]],
  ['Periapsis Run','orbit',[[25,30,32,21],[-10,51,28,21],[-28,29,27,21],[8,38,27,20],[32,58,30,22]]],
  ['Shadow Spindle','tube',[[22,25,33,22],[-15,44,29,21],[-10,65,27,21],[16,51,27,21]]],
);

// Mid-span doglegs in local right/up axes. A sin² envelope meets the
// authored portals with zero slope. Different intervals tighten different
// axes, so the exit of a turn can be below a shelf or above a rising sill.
const doglegs = [null,
  [], [[-4,6],[6,-3],[-3,4]], [[5,-3],[-6,4]],
  [[-7,5],[3,-6],[8,4]], [[6,-4],[-5,5],[4,-7]], [],
  [[-8,0],[9,-4],[-10,2]], [], [[7,5],[-6,3]],
  [[4,-6],[7,4],[-6,5]], [], [[-5,3],[6,-5]],
];
fullGame: doglegs.push(
  [], [], [[-4,2],[-1,4],[4,0],[3,-3]], [[-2,5],[3,-3]],
  [[6,-3],[-5,6],[5,-4]], [], [[-3,3],[-3,-1],[1,-3],[3,1]], [], [[3,5],[-4,-2]],
  [], [[8,2],[-5,-2],[-4,4],[4,-5]], [[-4,4],[4,-1],[3,1],[-3,4]], [], [[-1,-3],[-5,2],[4,2]],
);

const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
const mix = (a,b,t) => a+(b-a)*t;
const easing = t => t*t*(3-2*t);
export function courseName(wave) { return routes[wave][0]; }

// Leave one ordinary combat section between runs. Retain the Flight 11
// high/low fork as a separate encounter, never inside a tunnel.
export function sectionType(ordinal, boss) {
  if (ordinal === 0) return 'runway';
  if (boss) return ordinal === 1 ? 'course' : 'scenery';
  if (ordinal % 2 === 0) return 'scenery';
  return ordinal % 6 === 3 ? 'fork' : 'course';
}

export function makeCourse(wave, sequence = 0, approach = false) {
  const [name, kind, path] = routes[wave];
  const open = kind === 'canyon' || kind === 'steps';
  const metal = !open && kind !== 'arches' && kind !== 'vault';
  const separate = kind === 'arches' || kind === 'gates' || kind === 'sliders' || kind === 'lifts' || kind === 'shears' || kind === 'locks' || kind === 'orbit';
  const start = approach ? 26 : 32, end = approach ? 188 : 266;
  const invert = sequence % 2 ? -1 : 1;
  const keys = path.map(([x,y,w,h], i) => ({
    s:mix(start, end, i/(path.length-1)),
    x:x*invert + (sequence ? 6*Math.sin(i*2.4+sequence) : 0),
    y:y+(sequence ? 5+5*Math.cos(i*2.1+wave+sequence) : 0), w, h,
  }));
  const sections = [];
  const checks = [];
  function addSection(a, b, keyIndex) {
    const n = Math.ceil((b-a)/(wave>=14 ? 2.75 : 4));
    const frames = [];
    for (let k=0;k<=n;k++) {
      const s = mix(a,b,k/n);
      const u = keyIndex ?? clamp((s-start)/(end-start),0,1)*(keys.length-1);
      const j = Math.min(keys.length-2, Math.floor(u));
      const t = easing(u-j), left = keys[j], right = keys[j+1];
      const bend=doglegs[wave][j];
      const arc=bend ? Math.sin(Math.PI*(u-j))**2 : 0;
      const x=mix(left.x,right.x,t)+(bend?.[0]??0)*invert*arc;
      const y=mix(left.y,right.y,t)+(bend?.[1]??0)*arc;
      const w=Math.max(20,mix(left.w,right.w,t)-arc*(wave>=14 ? 1.25 : j%2 ? 1:3));
      const h=Math.max(16,mix(left.h,right.h,t)-arc*(j%2 ? 2:.5));
      const flare = !separate ? Math.max(0, 1-Math.min(s-a,b-s)/27) : 0;
      const ripple = Math.sin(.099*s+wave) + .44*Math.sin(.32*s+sequence);
      const edge = open ? 25+4*ripple : metal ? 8 : 14+2*ripple;
      // Raised beds grow out of the plain. Use this profile for both the mesh
      // and courseSlice so there is no invisible wall above the entrance.
      const ramp=easing(clamp(Math.min(s-a,b-s)/13,0,1));
      const raised=kind==='steps' || wave===9 || wave===10;
      const floor=open ? (raised ? mix(-4,y-h,ramp) : -4) : y-h;
      frames.push({
        s,x,y,w:w+flare*(open?22:6),h,edge,floor,
        rim:open ? (kind==='steps' ? 75 : 104)+10*ripple : y+h+edge,
      });
    }
    const section = {a,b,n,frames, dx:0,dy:0, open, metal, peaks:[],lowestPeak:Infinity, phase:sections.length*1.85, scraped:false};
    sections.push(section);
    return section;
  }
  const shell = separate ? null : addSection(start-13,end+13);
  for (let i=0;i<keys.length;i++) {
    const key=keys[i];
    const section=shell ?? addSection(key.s-11,key.s+11,i);
    checks.push({...key, section, passed:false, hit:false});
  }
  const course = {name,kind,wave,sequence,intercept:interceptPlan(wave,sequence),metal,open,sections,checks,first:sections[0].a,
    last:sections.at(-1).b,next:0,hits:0,scrapes:0,done:false,dirty:false};
  animateCourse(course,0);
  return course;
}

export function animateCourse(course, time) {
  if (course.clock) course.clock.value=time;
  for (const p of course.sections) {
    // Opposing gates sweep around the flight axis. Each panel, lamp,
    // target and physical hit volume moves with the same transform.
    if (course.wave===6) p.dy=5*Math.sin(time*1.1+p.phase);
    if (course.wave===8) p.dy=6*Math.sin(time*1.28+p.phase);
    if (course.kind==='lifts') p.dy = 9*Math.sin(1.45*time + p.phase);
    fullGame: {
      if (course.wave===14) {
        p.dx=7*Math.cos(time*1.14+p.phase);
        p.dy=6*Math.sin(time*1.14+p.phase);
      }
      if (course.kind==='sliders') p.dx = 11*Math.sin(1.37*time + p.phase);
      if (course.kind==='shears') p.dx=10*Math.sin(time*1.36+p.phase*1.7);
      if (course.kind==='orbit') {
        const t=time*.97+p.phase;
        p.dx=8*Math.cos(t);
        p.dy=7*Math.sin(t);
      }
      if (course.kind==='locks') {
        const t=time*1.13+p.phase;
        p.dx=9*Math.sin(t);
        p.dy=6*Math.sin(2*t);
      }
    }
    if (p.group) p.group.position.set(p.dx,p.dy,0);
  }
}

// Interpolate the exact slices used by the renderer. Scratch outputs keep the
// projectile and wingmate paths allocation-free.
export function courseSlice(p, s, out) {
  const u = clamp((s-p.a)/(p.b-p.a),0,1)*p.n;
  const i = Math.min(p.n-1, Math.floor(u)), f = u-i;
  const a = p.frames[i], b = p.frames[i+1];
  out.s = mix(a.s,b.s,f);
  out.x = mix(a.x,b.x,f)+p.dx;
  out.y = mix(a.y,b.y,f)+p.dy;
  out.w = mix(a.w,b.w,f);
  out.h = mix(a.h,b.h,f);
  out.floor = mix(a.floor,b.floor,f)+p.dy;
  out.rim = mix(a.rim,b.rim,f)+p.dy;
  out.edge = mix(a.edge,b.edge,f);
  return out;
}

// The eight-sided portal has 45-degree bevels. The outside of a closed
// shell is also chamfered. Flying around it is legal but forfeits the line.
export const bevel = (w,h) => .46*Math.min(w,h);
const slice = {};
// Cut back only the outside of the bluff. The same height profile is
// sampled for both the rendered silhouette and the bypass collision.
export function bluffWidth(f,side,y) {
  const v=clamp((y+6)/(f.rim+6),0,1);
  const phase=f.s*.071+side*2.9;
  const bend=.11*Math.sin(phase+v*10)+.046*Math.cos(phase*2.8-v*24);
  const notch=.073*Math.sin(43*v+phase)+.043*Math.cos(89*v-phase);
  const foot=.19*Math.exp(-v*11);
  return f.edge*clamp(.89+foot+bend+notch-.31*v*v,.36,1.19);
}

export function courseContact(course,s,x,y,pad,out) {
  if (s < course.first-pad || s > course.last+pad) return false;
  for (const p of course.sections) {
    if (s < p.a-pad || s > p.b+pad) continue;
    const f=courseSlice(p,s,slice);
    const dx=x-f.x, sign=dx<0 ? -1:1, ax=Math.abs(dx);
    const outer=f.w+(p.open?bluffWidth(f,sign,y):f.edge)+pad;
    if (ax>=outer || y>=f.rim+pad) {
      // Tapered rocks can rise beyond the mathematical rim. Probe their
      // narrow tops without extending the whole wall into open sky.
      if (y>=p.lowestPeak+p.dy-pad) for (const peak of p.peaks) {
        const height=y-p.dy-peak.y;
        if (height < -pad || height >= peak.h+pad) continue;
        const radius=peak.r*(1-.41*clamp((height/peak.h-.7)/.3,0,1))+pad;
        const dz=s-peak.s, dx=x-peak.x-p.dx;
        if (dx*dx+dz*dz>=radius*radius) continue;
        const shift=Math.sqrt(radius*radius-dz*dz);
        const climb=peak.h+pad-height;
        if (climb<shift-Math.abs(dx) && y+climb<116) {
          out.x=x; out.y=y+climb;
        } else {
          out.x=peak.x+p.dx+(dx<0?-shift:shift);out.y=y;
        }
        out.section=p;
        return true;
      }
      continue;
    }
    const inner=f.w-pad, low=f.floor+pad;
    let tx=x, ty=y;
    if (p.open) {
      if (ax<=inner && y>=low) continue;
      tx=ax<=inner ? x : f.x+clamp(dx,-inner,inner);
      ty=Math.max(y,low);
    } else {
      const ay=Math.abs(y-f.y);
      const foot=course.wave>=25 ? 0 : f.w*.5+pad;
      if (y<=f.floor-f.edge+pad && ax<foot && f.floor-f.edge-pad>=3.4) {
        out.x=f.x+sign*foot; out.y=Math.max(3.4,Math.min(y,f.floor-f.edge-pad)); out.section=p;
        return true;
      }
      const outerCut=f.w+f.h+2*f.edge-bevel(f.w+f.edge,f.h+f.edge)+pad*Math.SQRT2;
      if (ay>=f.h+f.edge+pad || ax+ay>=outerCut) continue;
      const high=f.h-pad;
      const limit=f.w+f.h-bevel(f.w,f.h)-pad*Math.SQRT2;
      if (ax<=inner && ay<=high && ax+ay<=limit) continue;
      let px=Math.min(ax,inner), py=Math.min(ay,high);
      // Project the original point onto the finite 45° face. Clipping
      // both axes first skews the normal at the ends of a chamfer.
      if (px+py>limit) {
        px=clamp((ax-ay+limit)*.5,limit-high,inner);
        py=limit-px;
      }
      const vertical=y<f.y ? -1 : 1;
      tx=px===ax ? x : f.x+sign*px;
      ty=py===ay ? y : f.y+vertical*py;
      // A wing grazing the outside corner should slide off that face,
      // not snap sideways to the bounding box or through the roof.
      const inset=(outerCut-ax-ay)*.5;
      const exitY=y+vertical*inset;
      if (inset*Math.SQRT2<Math.hypot(tx-x,ty-y) &&
          exitY>4 && exitY<116 && (vertical>0 || ax+inset>=foot)) {
        tx=x+sign*inset; ty=exitY;
      }
      const edgeY=f.h+f.edge+pad;
      if (edgeY-ay<Math.hypot(tx-x,ty-y) && edgeY-ay<outer-ax) {
        const alt=f.y+Math.sign(y-f.y)*edgeY;
        if ((ax>=foot || alt>f.y) && alt>4 && alt<116) { tx=x;ty=alt; }
      }
    }
    // Prefer the exterior on a grazing hit from outside the corridor.
    const dist=Math.hypot(tx-x,ty-y);
    if (outer-ax<dist) { tx=f.x+sign*outer; ty=y; }
    else if (p.open && f.rim+pad-y<dist && f.rim+pad<116) { ty=f.rim+pad; tx=x; }
    out.x=tx;out.y=ty;out.section=p;
    return true;
  }
  return false;
}

// Sweep the checkpoint plane so brake, boost and lower frame rates agree.
export function advanceCourse(course, before, after, x0, y0, x1, y1) {
  if (course.done || after<=before || after<course.first) return null;
  let points=0, clean=false;
  while (course.next<course.checks.length && course.checks[course.next].s<=after) {
    const key=course.checks[course.next++];
    if (key.marker) key.marker.visible=false;
    const t=(key.s-before)/(after-before);
    const dx=mix(x0,x1,t)-key.x-key.section.dx;
    const dy=mix(y0,y1,t)-key.y-key.section.dy;
    if (t>=0 && !course.dirty && Math.hypot(dx/(key.w*.74),dy/(key.h*.78))<=1) {
      course.hits++;
      key.hit=true;
      points+=100;
    }
    course.dirty=false;
  }
  if (after>=course.last) {
    course.done=true;
    clean=course.hits===course.checks.length && course.scrapes===0;
    if (clean) points+=300;
  }
  return points ? {points,clean} : null;
}

export function markScrape(course,p) {
  course.dirty=true;
  if (p.scraped) return false;
  p.scraped=true;
  course.scrapes++;
  return true;
}

// Use one route for a whole supply chain. In the open space between locks,
// interpolate between the adjacent apertures.
const next = {};
export function flightLine(course,s,out) {
  let prev=course.sections[0];
  for (const p of course.sections) {
    if (s<=p.b) {
      if (s>=p.a || p===prev) return courseSlice(p,s,out);
      courseSlice(prev,prev.b,out);
      courseSlice(p,p.a,next);
      // Hold the line until the tail has cleared a moving lock. Finish
      // the next turn before the nose enters its leading collision slab.
      const buffer=course.kind==='orbit' || course.kind==='arches' ? 9 : course.kind==='locks' || course.kind==='shears' ? 8 : 0;
      const k=easing(clamp((s-prev.b-buffer)/(p.a-prev.b-2*buffer),0,1));
      out.x=mix(out.x,next.x,k);out.y=mix(out.y,next.y,k);
      out.w=Math.min(out.w,next.w);out.h=Math.min(out.h,next.h);
      return out;
    }
    prev=p;
  }
  return courseSlice(prev,prev.b,out);
}
