import * as THREE from 'three';
import { reliefMap } from './bedrock.mjs';
import { shoulderX, ventBay, relayBay } from './portalWorks.mjs';
import { skyNoise } from './skyMeshes.mjs';

// All trim is baked into the existing section buffers. These are ribs,
// pipes, stone beds and inset lights, never extra per-rivet draw calls.
const alloy=new THREE.Color(0x8babc2), iron=new THREE.Color(0x182937);
const gold=new THREE.Color(0xc38c4e), joint=new THREE.Color(0x33495a);
const white=new THREE.Color(0xeaffff), sand=new THREE.Color(0xffcb79);
const lichen=new THREE.Color(0x649344), moss=new THREE.Color(0x254d32);
const wet=new THREE.Color(0x2c6371), lava=new THREE.Color(0xff510b);
const TAU=Math.PI*2;
const accent=[0,0x40dfff,0x48fff6,0x65e6ff,0x78ffe0,0x92ffb2,0x63ffdc,
  0xff6320,0xff9f40,0xff5135,0xffdc85,0xffd363,0xffab41,0xff5350,0xe06aff,0xbf88ff,0x65ddff,
  0x55ecff,0x74f4ff,0x7c9bff,0x5dffdf,0xffce6b,0x71eaff,0xffc062,0xff732b,0x6bbdff,0xfd85ca];

// Tubes that follow the sloping shell. A separate outside collar every
// six frames catches different light as the pilot flies past.
function tube(body,a,b,r,paint,n=8) {
  const vertex=(p,i)=>[p[0]+Math.cos(i*TAU/n)*r,p[1]+Math.sin(i*TAU/n)*r,p[2]];
  for (let j=0;j<n;j++) body.quad(vertex(a,j),vertex(a,j+1),vertex(b,j+1),vertex(b,j),
    paint,.82+.18*Math.sin(TAU*j/n),j%4<2?1:2);
}

// An extruded polygon in the vertical plane of a wall. The local axes
// are distance along the route and height, including the current bend.
function plaque(surface,at,left,bottom,right,top,depth,face,edge=iron) {
  const ring=d=>[at(left,bottom,d),at(right,bottom,d),at(right,top,d),at(left,top,d)];
  const front=ring(depth),back=ring(.02);
  surface.quad(...front,face,1,1);
  for (let j=0;j<4;j++) {
    const k=(j+1)%4;
    surface.quad(back[j],back[k],front[k],front[j],edge,j===2?1.4:.83,1);
  }
}

export function machineGallery(course,p,solid,lights) {
  const glow=new THREE.Color(accent[course.wave]);
  const warm=course.wave===11 || course.wave===8;
  const ceramic=course.wave>=15 ? new THREE.Color(0x716b98) : warm ? gold : alloy;
  for (let i=1;i<=p.n;i++) {
    const a=p.frames[i-1],b=p.frames[i];
    for (const side of [-1,1]) {
      // Map each vent to its own loft segment to keep it flush with a turn.
      const at=(u,v,d)=>{
        const mix=k=>a[k]+(b[k]-a[k])*u;
        return [mix('x')+side*(mix('w')-d),mix('y')+mix('h')*v,-mix('s')];
      };
      const seam=i%6===0;
      for (const height of [-.46,.46]) {
        tube(solid,at(0,height,.58),at(1,height,.58),seam?.64:.46,seam?gold:ceramic);
        tube(solid,at(0,height*.83,.42),at(1,height*.83,.42),.24,joint,6);
        if (seam) {
          tube(solid,at(.68,height,.58),at(.93,height,.58),.76,iron);
          tube(lights,at(.74,height,.58),at(.79,height,.58),.78,glow);
        }
      }
      if(i%12===9){
        relayBay(solid,a,b,course.wave,side);
      }else if(i%12===3){
        ventBay(solid,a,b,course.wave,side);
      }else if (i%6===2 || i%6===3 || i%6===4) {
        plaque(solid,at,.03,-.29,.97,.29,.24,iron,joint);
        for (let k=0;k<7;k++) {
          const v=-.245+k*.075;
          solid.quad(at(.08,v,.31),at(.92,v,.31),at(.92,v+.039,.68),at(.08,v+.039,.68),ceramic,.84,1);
        }
      } else {
        plaque(solid,at,.08,-.30,.92,.30,.48,joint,ceramic);
        for (const y of [-.21,.21]) for (const u of [.22,.78])
          plaque(solid,at,u-.045,y-.012,u+.045,y+.012,.60,alloy);
        // Inset direction chevrons with a silhouette at speed.
        for (const sign of [-1,1]) lights.quad(at(.21,.127*sign,.52),at(.41,.127*sign,.52),
          at(.81,0,.52),at(.61,0,.52),glow,i%3===0?1.35:.64);
      }
      // Drainage grates and raised running strips give the deck parallax.
      if(!p.open){
        const pt=(u,w,d)=>{
          const mix=k=>a[k]+u*(b[k]-a[k]);
          return [mix('x')+side*w*mix('w'),mix('y')-mix('h')+d,-mix('s')];
        };
        solid.quad(pt(0,.46,.12),pt(0,.57,.12),pt(1,.57,.12),pt(1,.46,.12),iron,.74,2);
        for(let k=0;k<4;k++){
          const u=k/4;
          solid.quad(pt(u,.46,.18),pt(u,.57,.18),pt(u+.101,.57,.23),pt(u+.101,.46,.23),alloy,.73,2);
        }
        if(seam)for(let k=0;k<4;k++){
          const u=k/4;
          solid.quad(pt(u,.16,.15),pt(u+.1,.16,.15),pt(u+.21,.33,.15),pt(u+.11,.33,.15),gold,.98,2);
        }
      }
      // Ceiling cable trays and a segmented luminous spine, offset from
      // centre so the gunsight remains clear when climbing.
      const ceil=(f,u,v)=>[f.x+side*u*f.w,f.y+f.h-v,-f.s];
      solid.quad(ceil(a,.23,.35),ceil(a,.38,.35),ceil(b,.38,.35),ceil(b,.23,.35),iron,1,2);
      if (!seam) lights.quad(ceil(a,.28,.39),ceil(a,.31,.39),ceil(b,.31,.39),ceil(b,.28,.39),glow,.77);
      // Suspended conduits follow the roof curvature in three dimensions.
      // Keep their underside above the existing bulkhead clearance.
      if(!p.open){
        for(const [lane,paint] of [[.24,gold],[.36,alloy]]) {
          tube(solid,ceil(a,lane,.55),ceil(b,lane,.55),.13,paint,5);
        }
        if(i%3===0){
          const cross=(u,v,d)=>ceil({
            x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,w:a.w+(b.w-a.w)*u,
            h:a.h+(b.h-a.h)*u,s:a.s+(b.s-a.s)*u
          },v,d);
          solid.quad(cross(.29,.2,.73),cross(.29,.41,.73),cross(.44,.41,.73),cross(.44,.2,.73),ceramic,1,2);
          for(const u of [.29,.44])
            solid.quad(cross(u,.2,.32),cross(u,.41,.32),cross(u,.41,.73),cross(u,.2,.73),iron,.83);
        }
      }
      // Staggered latches and grilles with a visible recess behind each slot.
      if(i%6===5)for(const h of [-.2,.2]){
        plaque(solid,at,.44,h-.048,.56,h+.048,.72,ceramic);
        lights.quad(at(.46,h-.021,.74),at(.54,h-.021,.74),
          at(.54,h+.021,.74),at(.46,h+.021,.74),sand,.85);
      }
      if(i%6===3)for(const u of [.19,.81]){
        plaque(solid,at,u-.024,-.29,u+.024,.29,.71,joint);
        for(let j=-2;j<=2;j++)plaque(solid,at,u-.016,j*.12-.009,u+.016,j*.12+.009,.74,alloy);
      }
      // Flush amber and cyan guide lights sunk into the floor.
      const floor=(f,u)=>[f.x+side*u*f.w,f.y-f.h+.18,-f.s];
      if (i%3) lights.quad(floor(a,.39),floor(a,.41),floor(b,.41),floor(b,.39),warm?white:glow,.96);
    }
  }
  // Recessed turbine wells on either cheek of the entrance. The vanes,
  // teeth and bright ceramic collars are part of the same two buffers.
  const f=p.frames[0];
  for (const side of [-1,1]) for (const y of [-.35,.35]) {
    const center=f.x+side*(f.w+4);
    const at=(angle,r,d)=>[center+r*Math.cos(angle),f.y+y*f.h+r*Math.sin(angle),-f.s+d];
    for (let j=0;j<24;j++) {
      const a=j*TAU/24,b=(j+1)*TAU/24;
      for (const [r1,d1,r2,d2,col] of [[0,1.72,2.67,1.72,iron],[2.6,1.72,2.78,2.16,joint],
        [2.78,2.16,3.05,2.16,ceramic],[3.05,2.16,3.34,1.18,iron],[.1,2.23,.7,2.21,glow]]) {
        (col===glow?lights:solid).quad(at(a,r1,d1),at(b,r1,d1),at(b,r2,d2),at(a,r2,d2),col);
      }
      if (j%2) solid.quad(at(a,.6,2),at(b,.6,2),at(b+.32,2.55,2.06),at(a+.32,2.55,1.83),ceramic);
      if (j%6) lights.quad(at(a,2.38,2.19),at(b,2.38,2.19),at(b,2.54,2.19),at(a,2.54,2.19),glow,1.32);
    }
  }
}

// Scalloped, tapered stacks. The upper lobes split into separate pinnacles
// but share a broad foot embedded in the rock, avoiding floating props.
function stack(p,solid,x,y,z,r,h,stone,cap,seed) {
  p.peaks.push({x,y,s:-z,r,h});
  p.lowestPeak=Math.min(p.lowestPeak,y);
  const n=12;
  const node=(j,v,k)=>{
    const t=j*TAU/n+.33*seed+v*.19;
    const ribs=.075*Math.cos(3*t+seed)+.052*Math.sin(5*t-seed+v*7);
    const radius=r*k*(.96+ribs);
    const lean=r*v*.09*Math.sin(seed*8.5);
    return [x+lean+radius*Math.cos(t),y+h*v+k*r*(.15*Math.sin(t+seed)+.072*Math.cos(4*t-v*6)),z+radius*Math.sin(t)];
  };
  const profile=[[0,1],[.23,.99],[.34,.88],[.51,.95],[.58,.84],[.66,.92],[.75,.86],[.93,.66],[1,.45],[1,0]];
  for (let k=1;k<profile.length;k++) for (let j=0;j<n;j++) {
    const p=profile[k-1],q=profile[k];
    solid.quad(node(j,...p),node(j+1,...p),node(j+1,...q),node(j,...q),
      k>=8?cap:stone,(k===2||k===4?.54:.87)+.13*Math.sin(j+seed),j%3?1:0);
  }
}

// Vertical sheets are split into tapered filaments with a shared time
// uniform. Their bottoms follow the exact floor even on a steep ramp.
function cataract(flow,a,b,side,molten,open) {
  const color=molten ? lava : new THREE.Color(0x74dfff);
  const vert=(u,v)=>{
    const mix=k=>a[k]+u*(b[k]-a[k]);
    const top=open ? mix('rim')-.8:mix('y')+mix('h')*.48;
    const base=Math.max(.3,mix('floor')+.18);
    const t=mix('s');
    const drop=1-v;
    const curl=Math.sin(t*.46)*.34+Math.sin(t*1.93)*.23;
    const dx=-1.38+2.91*(1-Math.exp(-8*drop))+.54*Math.sin(drop*2.5);
    const bend=.29*Math.sin(t*2.1+6*v)+.21*Math.sin(t*.54-v*3);
    const plunge=drop*drop;
    return [mix('x')+side*(mix('w')-dx+bend-curl*(.4+plunge)),
      top-(top-base)*plunge,-t+.6*plunge*Math.sin(.47*t)];
  };
  if (flow.vapour && Math.round(a.s)%3!==0)
    flow.vapour.push([...vert(.5,0),molten?5:8,molten?8:6,molten?1:0]);
  for (let j=0;j<7;j++) {
    const u=j/7,stop=(j+1)/7;
    for (let h=0;h<12;h++) {
      const v=h/12;
      const next=(h+1)/12;
      flow.curtain(vert(u,v),vert(stop,v),vert(stop,next),vert(u,next),
        h===0?(molten?sand:white):color,.85+.23*Math.sin(j*6.8+a.s),1-v,1-next,1);
    }
    // A few narrower streams leave the sheet in mid-air. Anchor both
    // ends and fan the lower part out just before it meets the plunge pool.
    if(j===1 || j===5) {
      const seed=.94*a.s+side+j*1.56;
      function braid(v,edge) {
        const q=u+(.48+edge*(.09+.23*(1-v))+.16*Math.sin(4*v+seed))/7;
        const p=vert(q,v), fan=4*v*(1-v);
        p[0]-=side*fan*(.87+.26*Math.cos(seed)+.21*Math.sin(8*v+seed));
        p[2]+=.49*fan*Math.cos(seed+v*4);
        return p;
      }
      for(let h=0;h<12;h++){
        const start=h/12,end=(h+1)/12;
        flow.curtain(braid(start,-1),braid(start,1),braid(end,1),braid(end,-1),
          color,1.16,1-start,1-end,2);
      }
    }
    const lip=vert(u,0), end=vert(stop,0);
    for (let k=0;k<4;k++) {
      const theta=j*2.17+k*5.2+a.s;
      const r=.32+.26*Math.cos(theta*2);
      const spray=(ang,d)=>[lip[0]-side*(.6+Math.sin(theta)+d),
        lip[1]+.6+.55*Math.cos(theta)+r*Math.sin(ang),lip[2]+r*Math.cos(ang)];
      flow.quad(spray(0,.1),spray(1.57,.2),spray(3.14,.1),spray(4.71,.18),molten?sand:white,1.3);
    }
    // Curled tongues of aerated water (or glowing lava) fold outward
    // at the plunge pool and split into short, uneven arcs of foam.
    const crest=(point,k)=>{
      const f=k/6, a=point[2]*2.7;
      const reach=molten ? 1.3:2.2+.86*Math.sin(a);
      return [point[0]-side*f*reach,
        point[1]+.17+4*f*(1-f)*(molten?.33:.79+.54*Math.cos(a)),point[2]+.26*f*Math.sin(a)];
    };
    for(let h=0;h<6;h++)
      flow.quad(crest(lip,h),crest(end,h),crest(end,h+1),crest(lip,h+1),molten?sand:white,1.17,2);
    const fan=q=>[q[0]-side*(1.3+Math.sin(q[2]*3.1)),q[1]+.32,q[2]];
    flow.quad(lip,end,fan(end),fan(lip),molten?sand:white,1.35,2);
  }
}

// Fold each blade around a raised midrib. Taller new shoots rise from
// the heart of the crown; older leaves curl down over the basalt lip.
function fern(solid,x,y,z,seed) {
  for(let k=0;k<13;k++){
    const az=seed+k*2.39996, dx=Math.cos(az),dz=Math.sin(az);
    const age=(k+1)/13, bend=.26*Math.sin(az*3.4);
    const length=1.45+3.23*age+.38*Math.sin(az*1.9);
    const height=4.3-2.56*age+.58*Math.cos(az*7.8);
    const node=(f,e)=>{
      const w=(.027+Math.sin(f*Math.PI)*(.36+.25*age));
      const along=.21+length*f, across=bend*f*f+e*w;
      return [x+dx*along+dz*across,
        y+height*f+age*6.1*f*(1-f)-Math.abs(e)*w*.54,
        z+dz*along-dx*across];
    };
    for(const side of [-1,1]){
      for(let h=0;h<3;h++){
        const a=h/3,b=(h+1)/3;
        solid.quad(node(a,0),node(a,side),node(b,side),node(b,0),
          age>.69&&h<2?moss:lichen,.72+.24*h+.12*side+.17*Math.sin(az),2);
      }
    }
  }
}

export function geology(course,p,solid,lights,flow,rock) {
  p.peaks=[];
  p.lowestPeak=Infinity;
  const wave=course.wave, glow=new THREE.Color(accent[wave]);
  const basalt=wave===7 || wave===9 || wave===24;
  const river=wave===4 || wave===5 || wave===22, sea=wave<=3;
  const crown=river||wave===6?lichen:new THREE.Color(rock.rim);
  const shade=new THREE.Color(rock.base), highlight=new THREE.Color(rock.top);
  const tint=new THREE.Color();
  for (let i=1;i<=p.n;i++) {
    const a=p.frames[i-1],b=p.frames[i];
    for (const side of [-1,1]) {
      const sign=side===1?0:5;
      if(p.open && (i===2 || i===p.n-1)) {
        // Offset stacks step down the promontory and hide its cut corners.
        // Keep roots in the bank, register each with the peak collision pass.
        const end=i===2 ? p.frames[0] : p.frames[p.n];
        const inward=i===2 ? 1 : -1;
        for (let k=0;k<3;k++) {
          const seed=end.s*.43+side*7+k*1.77;
          const r=4.7+1.45*k+.94*Math.cos(seed);
          const station=end.s+inward*(r+.6);
          let lateral=side*end.x+end.w+end.edge*(.38+.14*k);
          // The entrance flares quickly. Keep the whole footprint within
          // the shoulder throughout the turn, including the back of a column.
          for (const f of p.frames) if (Math.abs(f.s-station)<r+4)
            lateral=Math.min(lateral,side*f.x+f.w+f.edge+6-r);
          const x=side*lateral;
          const h=(end.rim+5)*(.41+.24*k+.14*Math.cos(seed*3.73));
          stack(p,solid,x,-5,-station,r,h,highlight,crown,seed);
        }
      }
      if (p.open && i>1 && i<p.n-1 && (i+sign)%(wave===9?2:4)===0) {
        const h=(wave===9?38:river?12:16)+Math.sin(a.s*3.1)*6;
        const x=a.x+side*(a.w+a.edge*.48);
        stack(p,solid,x,a.rim-7,-a.s,5.8,h,highlight,crown,i);
        if (wave===9) stack(p,solid,x+side*3,a.rim-5,-a.s+4,3,h*1.45,shade,crown,i+3);
        if (river) fern(solid,x,a.rim+h-7.6,-a.s,a.s*.874+side);
      }
      if ((river || basalt) && (i+sign*3)%32<4)
        cataract(flow,a,b,side,basalt,p.open);
      if (p.open) {
        // Multi-level outcrops and erosion lines with an undercut shadow.
        for (let j=1;j<=5;j++) {
          const at=(f,k,d)=>{
            const t=(j+.08*Math.sin(.072*f.s+j*2+side)+.036*Math.sin(f.s*.24+j))/6;
            return [f.x+side*(f.w-d),f.floor+(f.rim-f.floor)*t+k,-f.s];
          };
          const d=-.35+.81*Math.cos(.19*a.s+3*j);
          const e=-.35+.81*Math.cos(.19*b.s+3*j);
          tint.copy(highlight).lerp(crown,.41+.29*Math.cos(a.s*.18+j));
          solid.quad(at(a,-1.62,-4),at(b,-1.62,-4),at(b,0,e),at(a,0,d),shade,.82,1);
          solid.quad(at(a,0,d),at(b,0,e),at(b,.67,e),at(a,.67,d),tint,.95,1);
          solid.quad(at(a,.67,d),at(b,.67,e),at(b,1.24,-3),at(a,1.24,-3),tint,1.08,2);
          if (basalt && (i+j)%8<6) lights.quad(at(a,-.18,d+.08),at(b,-.18,e+.08),at(b,.01,e+.08),at(a,.01,d+.08),lava,1.52);
        }
        // Broken banks of foam and lava. The moving skin follows the
        // rock bed, including the rise/fall between adjacent checkpoints.
        if (river || basalt || sea) {
          const surf=(f,d)=>[f.x+side*(f.w-d),Math.max(f.floor+.17,.35),-f.s];
          const spread=f=>3.3+.91*Math.sin(f.s*.46+side)+.84*Math.cos(f.s*.22);
          flow.shoreline(surf(a,-.2),surf(b,-.2),surf(b,spread(b)),surf(a,spread(a)),basalt?lava:white);
          if (basalt && i%6) {
            const channel=f=>.58*f.w+Math.sin(f.s*.21+side)*2.4+2.8*Math.sin(f.s*1.89+side);
            flow.quad(surf(a,channel(a)),surf(b,channel(b)),surf(b,channel(b)+.98+.46*Math.sin(b.s)),surf(a,channel(a)+.98+.46*Math.sin(a.s)),lava,1.65,2);
          }
        }
      } else {
        // Broken calcite fans grow from the sheltered roof. Ripple the
        // lip laterally while keeping the tips inside the existing trim.
        if((i+sign)%3===0)for(let tooth=0;tooth<7;tooth++) {
          const u=(tooth+.5)/7,k=i*9+tooth*1.92;
          const w=.18+.32*Math.abs(Math.sin(k));
          const tip=.36+.53*Math.abs(Math.cos(k*.72));
          const x=a.x+(b.x-a.x)*u+side*(a.w+(b.w-a.w)*u)*(.29+.13*Math.sin(k));
          const y=a.y+(b.y-a.y)*u+a.h+(b.h-a.h)*u,z=-a.s+(a.s-b.s)*u;
          const toothPt=(j,r,h)=>[x+r*Math.cos(j*TAU/5)+.19*h,y+h,z+r*Math.sin(j*TAU/5)];
          for(let j=0;j<5;j++){
            solid.quad(toothPt(j,w,1.72),toothPt(j+1,w,1.72),
              toothPt(j+1,w*.12,-tip),toothPt(j,w*.12,-tip),
              (j+tooth)%3?highlight:crown,.72+.19*Math.cos(j),1);
          }
        }
        // Cambers in the stone gallery alternate with long recessed seams.
        for (const v of [-.44,.39]) {
          const q=(f,u,d)=>[f.x+side*(f.w-d),f.y+f.h*v+u,-f.s];
          solid.quad(q(a,-.4,.03),q(b,-.4,.03),q(b,.85,.54),q(a,.85,.54),sea?wet:shade,.75,1);
          if ((i+sign)%5<4) lights.quad(q(a,.25,.6),q(b,.25,.6),q(b,.67,.6),q(a,.67,.6),glow,.94);
        }
        if ((i+sign)%4===0) {
          const x=shoulderX(p,a,a.s,side,3.5,a.w*.51);
          stack(p,solid,x,a.rim-3,-a.s,3.5,6+3*Math.sin(i),highlight,crown,i);
        }
        if (river || wave===6) {
          // Small curved fronds root in a seam near the spring line.
          for (let j=0;j<6;j++) {
            const u=j/6, x=a.x+(b.x-a.x)*u+side*(a.w+(b.w-a.w)*u);
            const y=a.y+(b.y-a.y)*u+a.h*.55;
            const z=-a.s+(a.s-b.s)*u, len=2.5+2*Math.cos(11*j+a.s);
            solid.quad([x,y,z],[x,y,z-.41],[x-side*1.3,y-len,z-.37],[x-side*1.4,y-len-.18,z],
              j%2?lichen:moss,1,1);
          }
        }
      }
    }
  }
}

// Adapt the rim to each aperture without adding decorative blockers.
// The outside of each tile stops at the edge used by courseContact.
// All relief is merged into the same two indexed buffers as the tunnel.
const glass=new THREE.Color(0x482345), ash=new THREE.Color(0x211932);
const amberCore=new THREE.Color(0xff813b), pearl=new THREE.Color(0xffe6b0);
const indigo=new THREE.Color(0x473885), iris=new THREE.Color(0xc58aff);
const azure=new THREE.Color(0x5cdeff);
function across(loop,j,t) {
  const a=loop[j],b=loop[(j+1)%8];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]];
}

export function finalGallery(course,p,body,lights,contour) {
  const gates=course.wave===14, spiral=course.wave===15;
  const signal=gates ? amberCore : spiral ? iris : azure;
  const base=gates ? ash : spiral ? indigo : joint;
  const facing=gates ? glass : spiral ? alloy : gold;
  // Faceted lava glass, swept turbine vanes, or brass crown segments.
  // The sloping front of every tile gets an inlaid, illuminated spine.
  for (const end of [0,p.n]) {
    const f=p.frames[end],sign=end===0?1:-1;
    const foot=contour(f,2,sign*1.7),tip=contour(f,7.86,sign*1.55);
    for(let j=0;j<8;j++){
      const count=j%2 ? 3 : j%4===0 ? 11 : 6;
      for(let k=0;k<count;k++){
        const rake=spiral?.24:.02;
        const at=(u,v,d)=>{
          const a=across(foot,j,(k+u*(1-rake))/count);
          const b=across(tip,j,(k+rake+u*(1-rake))/count);
          return [a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v,-f.s+sign*d];
        };
        const height=gates ? 2.9+1.35*Math.sin(17*k+j)**2 :
          spiral ? 3.05 : 2.9+1.2*(k%2);
        const root=[at(.04,0,1.65),at(.96,0,1.65),at(.96,1,1.35),at(.04,1,1.35)];
        const peak=[at(.43,.08,height),at(.57,.08,height),at(.57,.92,height-.26),at(.43,.92,height-.26)];
        for(let i=0;i<4;i++){
          const h=(i+1)%4;
          body.quad(root[i],root[h],peak[h],peak[i],i===1?facing:base,i===3?.68:1);
        }
        lights.quad(...peak,signal,(k+j)%3===0?1.48:.72);
      }
    }
  }
  // Two interleaved, shallow helical tracks wind around the bevels. The
  // phase changes continuously along the route, including the return pass.
  if (spiral) {
    const edge=(loop,u)=>{
      const v=((u%8)+8)%8;
      return across(loop,Math.floor(v),v%1);
    };
    for(let i=1;i<=p.n;i++){
      const a=contour(p.frames[i-1],-1.05), b=contour(p.frames[i],-1.05);
      const rate=(course.sequence%2?-1:1)*11/p.n;
      for(const start of [.5,4.5]){
        const u=start+(i-1)*rate,v=start+i*rate;
        const strip=(surface,r,col,shade)=>surface.quad(edge(a,u-r),edge(a,u+r),
          edge(b,v+r),edge(b,v-r),col,shade,1);
        strip(body,.071,indigo,.86);
        if(i%6!==0) {
          const c=contour(p.frames[i-1],-1.16),d=contour(p.frames[i],-1.16);
          lights.quad(edge(c,u-.022),edge(c,u+.022),edge(d,v+.022),edge(d,v-.022),iris,1.38);
        }
      }
    }
  } else {
    // Staggered crystal plates for the moving gate. Paired climbing
    // chevrons carry the ascent direction along both inner walls.
    for(let i=1;i<=p.n;i++){
      const a=p.frames[i-1],b=p.frames[i];
      for(const side of [-1,1]){
        const at=(f,v,d)=>[f.x+side*(f.w-d),f.y+v*f.h,-f.s];
        if (gates) {
          for(const v of [-.29,.08]){
            body.quad(at(a,v,1),at(b,v,1),at(b,v+.30,1.31),at(a,v+.30,1.31),i%2?glass:ash,.96,1);
            const k=.05*Math.sin(i*2.48);
            lights.quad(at(a,v+.14+k,1.41),at(b,v+.12-k,1.41),at(b,v+.16-k,1.41),at(a,v+.18+k,1.41),signal,1.6);
          }
        } else if (i%5===1 || i%5===2) {
          const lo=i%5===1 ? a:b, hi=i%5===1 ? b:a;
          for(const v of [-.29,-.06,.17]) {
            body.quad(at(lo,v,1.13),at(hi,v+.14,1.13),at(hi,v+.24,1.13),at(lo,v+.10,1.13),gold,1,1);
            lights.quad(at(lo,v+.03,1.19),at(hi,v+.17,1.19),at(hi,v+.21,1.19),at(lo,v+.07,1.19),v<0?signal:pearl,1.35);
          }
        }
      }
    }
  }
}

export function flowMaterial(clock) {
  const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,
    transparent:true,opacity:.88,depthWrite:false,toneMapped:false});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.riverTime=clock;
    shader.uniforms.mineral=reliefMap;
    const varyings='varying vec2 cascadeUV; varying float shore; varying vec3 streamP; varying float streamDepth;\n';
    shader.vertexShader='attribute float swell; uniform float riverTime;'+varyings+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        cascadeUV=uv;
        if(uv.y>.5){
          float jet=4.*uv.x*(1.-uv.x);
          float phase=riverTime*mix(1.66,5.6,step(color.r*.72,color.b))-uv.x*8.;
          float flex=jet*(.105+.092*uv.y);
          transformed.x+=flex*(sin(phase+position.z*.73)+.48*cos(phase*2.2+position.z*1.73));
          transformed.z+=flex*.69*cos(phase+position.z*.54);
        }`)
      .replace('#include <project_vertex>','#include <project_vertex>\n streamP=transformed; streamDepth=-mvPosition.z; shore=swell;');
    shader.fragmentShader=skyNoise+'uniform sampler2D mineral;uniform float riverTime;'+varyings+
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (streamDepth<23.) discard;
        float water=step(diffuseColor.r*.72,diffuseColor.b);
        vec2 shift=vec2(streamP.z*.47+streamP.x*.13,streamP.y*.061+riverTime*mix(.62,2.77,water));
        // The mesh follows a parabola. Advection in time of flight makes
        // the water stretch and accelerate instead of sliding like a decal.
        float drop=cascadeUV.x;
        if(cascadeUV.y>.5){
          shift.y=riverTime*mix(.72,3.24,water)-drop*4.82;
          shift.x+=.097*sin(shift.y*1.9+streamP.z*.62);
        }
        float plait=noise2(shift);
        float flow=noise2(shift*vec2(2.5,2.1)+plait);
        float spray=noise2(shift*vec2(9.2,4.1)+flow*1.73);
        float foam=smoothstep(.26,.91,plait*.43+flow*.39+spray*.28);
        vec4 sprayGrain=texture2D(mineral,shift*vec2(.34,.14)+.028*plait);
        float streamlet=texture2D(mineral,shift*vec2(.095,.041)+sprayGrain.r*.013).r;
        float aeration=smoothstep(.28,.84,foam*.47+.3*streamlet+.25*sprayGrain.b+.14*sprayGrain.r);
        vec3 falls=mix(vec3(.019,.21,.31),vec3(.86,1.07,1.16),aeration);
        vec4 filaments=texture2D(mineral,vec2(shift.x*.42,shift.y*.063)+plait*.028);
        float air=smoothstep(.39,.75,filaments.r*.66+.34*sprayGrain.b);
        falls*=.54+.31*air+.29*filaments.b;
        falls+=vec3(.19,.24,.28)*smoothstep(.54,.87,sprayGrain.b)*air;
        falls+=vec3(.24,.33,.4)*(1.-smoothstep(.2,6.,streamP.y));
        vec3 hot=mix(vec3(.31,.017,.003),vec3(1.65,.31,.007),foam)+vec3(1.,.52,.081)*pow(foam,5.);
        float clinker=smoothstep(.47,.83,sprayGrain.r+.15*flow);
        hot*=1.-.77*clinker;
        hot+=vec3(1.,.69,.081)*pow(sprayGrain.b,4.)*foam;
        diffuseColor.rgb=mix(hot,falls,water)*(.79+.29*spray);
        diffuseColor.a*=mix(.99,.21+.61*aeration+.18*air,water);
        if(cascadeUV.y>.5) {
          float light=smoothstep(.32,.83,.69*filaments.b+.31*spray);
          float churn=smoothstep(.69,.98,drop)*(.32+.68*spray);
          float drips=step(1.5,cascadeUV.y);
          vec3 surf=mix(vec3(1.69,.46,.032),vec3(.83,1.15,1.23),water);
          diffuseColor.rgb*=.77+.19*drop+.27*light;
          diffuseColor.rgb=mix(diffuseColor.rgb,surf,.53*churn+.28*drips*light);
          diffuseColor.a*=mix(1.,smoothstep(.34,.62,.62*spray+.38*flow),drips);
        }
        if(shore>=0.) {
          float tide=.39+.12*sin(.54*streamP.z+riverTime*2.)+.23*plait+.19*spray;
          float front=shore-tide;
          float fizz=smoothstep(.32,.61,foam+.18*spray-.23*shore);
          float shoreLight=1.-smoothstep(.02,.14,abs(front));
          diffuseColor.rgb=mix(diffuseColor.rgb, mix(vec3(1.35,.38,.019),vec3(.81,1.12,1.26),water),
                               shoreLight*.75);
          diffuseColor.a*=max(fizz,shoreLight*.75)*(1.-smoothstep(.005,.12,front))*(1.-smoothstep(.79,1.,shore));
        }
      `);
  };
  return mat;
}
