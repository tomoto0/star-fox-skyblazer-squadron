import { Color } from 'three';
import { casting } from '../refit/workshop.mjs';

// Stamp directly into the loft's two existing buffers. The frame supplies
// position and orientation, so the moving leaves never separate from trim.
const amber=new Color(0xffa535),ice=new Color(0x85f6ff);
function append(surface,name,paint,body,map,mul=1,stone=null){
  const {position:p,color:c}=casting(name,paint,body).attributes;
  const base=surface.xyz.length/3;
  const tint=new Color();
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),depth=p.getZ(i);
    map(u,v,depth);
    tint.fromBufferAttribute(c,i);
    if(stone){
      const light=.36+.54*tint.g+.12*Math.sin(v*7.1+u);
      tint.copy(stone.base).lerp(stone.top,light);
      tint.lerp(stone.rim,.081+.094*Math.max(0,depth));
    }
    surface.rgb.push(tint.r*mul,tint.g*mul,tint.b*mul);
    surface.uv.push(.21*u+.16*depth,.21*v+.07*depth);
    surface.index.push(base+i);
  }
}

// The new louvres occupy the same .68-unit relief as the old slats.
// Map each vertex independently into one interval, including steep climbs.
export function ventBay(surface,a,b,wave,side){
  const paint=wave===8||wave===11?0xd1a060:wave>=14?0x9092ba:0x86a3b7;
  append(surface,'Baffle',paint,0x566e87,(u,v,d)=>{
    const t=.5+.475*u,h=a.h+(b.h-a.h)*t;
    const x=a.x+(b.x-a.x)*t;
    const w=a.w+(b.w-a.w)*t;
    surface.xyz.push(x+side*(w-.142-1.015*d),a.y+(b.y-a.y)*t+h*.32*v,
      -a.s-(b.s-a.s)*t);
  });
}

// Both metal pistons and eroded stone beds follow the octagonal shell.
// Their back faces intersect the existing threshold. Keep every vertex
// on the solid side of the aperture as each lock translates.
export function portalRelief(course,p,solid,lights,contour,rock){
  const f=p.frames[0],inner=contour(f),outer=contour(f,f.edge);
  const wave=course.wave;
  const stone=p.metal?null:{base:new Color(rock.base),top:new Color(rock.top),rim:new Color(rock.rim)};
  const paint=wave%3===0?0xd4974f:wave%3===1?0xc05838:0x326f95;
  const lamp=wave%3===0?amber:ice;
  const short=p.n<=8;
  if(!p.metal)ridge(p,solid,stone,wave);
  if(wave<25)for(const face of [1,-1]){
    const q=p.frames[face===1?0:p.n];
    const roof=q.floor-q.edge;
    if(roof<.1)continue;
    // Dress only the central pier. The bays to either side remain open
    // to low passes and the width never exceeds courseContact's foot.
    if(stone){
      append(solid,face>0?'Schist':'Limestone',0,0,(u,v,d)=>{
        solid.xyz.push(q.x+q.w*.435*u,roof*(.5+.56*v)+1.8*(v-1),-q.s+face*(.15+2.27*d));
      },.98,stone);
    }else{
      for(const offset of [-.415,-.14,.14,.415]){
        append(solid,'Abutment',paint,0x8295ad,(u,v,d)=>{
          solid.xyz.push(q.x+q.w*(offset+.105*u),(roof*.5+1.4)*v+roof*.5-1.2,-q.s+face*(.36+1.82*d));
        });
      }
    }
  }
  for(const j of [0,1,2,3,4,5,6,7]){
    const k=(j+1)%8;
    const A=inner[j],B=inner[k],C=outer[j],D=outer[k];
    function at(t,h,z){
      const x=A[0]+(B[0]-A[0])*t,y=A[1]+(B[1]-A[1])*t;
      return [x+h*(C[0]+(D[0]-C[0])*t-x),y+h*(C[1]+(D[1]-C[1])*t-y),A[2]+z];
    }
    if(p.metal){
      // Hydraulic boxes sit on the upper shoulders. The lower shoulders
      // carry exhaust screens, with amber or blue position lights.
      if(j===0){
        // An armoured observation bay above the approach, flanked by
        // the original luminous pilot cues on the lower sill.
        append(solid,'Lantern',paint,0xc2d4dd,(u,v,d)=>{
          solid.xyz.push(...at(.5+.184*u,.56+.392*v,1.637+2.74*d));
        });
        continue;
      }
      if(j%2===0)continue;
      const top=j===1||j===7;
      if(short&&!top)continue;
      append(solid,top?'Lock':'Baffle',paint,0x94a3af,(u,v,d)=>{
        solid.xyz.push(...at(.5+.401*u,.544+.35*v,1.59+2.69*d));
      });
      for(const end of [.03,.92]){
        lights.quad(at(end,.36,2.53),at(end+.05,.36,2.53),
          at(end+.05,.81,2.53),at(end,.81,2.53),lamp,1.45);
      }
    }else{
      // Broken caprock across the crown and mineral ledges on the jambs.
      // Stagger strata and tilt the bedding planes from one portal to the next.
      const count=j===0?3:j===2||j===6?2:j===1||j===7?1:0;
      for(let n=0;n<count;n++){
        const phase=.71*wave+.37*p.a+j*1.31+n*5.17;
        const flip=Math.sin(phase)<0?-1:1;
        const which=(wave+j+n)%2?'Schist':'Limestone';
        append(solid,which,0,0,(u,v,d)=>{
          const t=(n+.5+.39*flip*u)/count;
          const h=.56+.332*v+.065*Math.sin(phase+u);
          solid.xyz.push(...at(t,h,2.47+1.99*d));
        },.86+.18*Math.cos(phase),stone);
      }
    }
  }
}

// Leave twelve units either side of the centreline for pilots crossing
// the roof. Check the whole footprint, including the samples that bracket
// its edges on a bend. The allowance covers lean and fluting in the mesh.
export function shoulderX(p,f,s,side,r,offset=0){
  const reach=1.18*r;
  let edge=side*f.x+offset;
  for(const station of p.frames){
    if(Math.abs(station.s-s)<=reach+(p.b-p.a)/p.n)
      edge=Math.max(edge,side*station.x+12+reach);
  }
  return side*edge;
}

// Cluster the broken crown towards one abutment. Keep the footprint
// inside this section. A pilot above the roof can fly between the spires.
function ridge(p,solid,stone,wave){
  const phase=p.a*.72+wave;
  const f=p.frames[Math.round(9*p.n/(p.b-p.a))];
  const side=Math.cos(phase)<0?-1:1;
  const iceCap=wave===19,green=wave<=6||wave===22;
  const rim=new Color(iceCap?0xdeffff:green?0x738242:0xb38561);
  const stratum={base:stone.base,top:stone.top,rim};
  for(let j=0;j<6;j++){
    const seed=phase+j*2.39;
    const s=f.s+.92*Math.sin(seed);
    const bank=j<3?-side:side;
    const r=3.99+1.02*Math.cos(seed);
    const shift=[9,4.5,0,0,5.1,9.2][j];
    const x=shoulderX(p,f,s,bank,r)+bank*shift;
    const y=f.rim-6.21;
    const h=6.8+[9.5,5.4,3.9,8.2,13.5,7.4][j]+2.35*Math.sin(seed);
    const ca=Math.cos(seed),sa=Math.sin(seed);
    p.peaks.push({x,y,s,r,h});
    p.lowestPeak=Math.min(p.lowestPeak,y);
    append(solid,'Pinnacle',0,0,(u,v,d)=>{
      solid.xyz.push(x+r*(ca*u+sa*d),y+v*h,-s+r*(ca*d-sa*u));
    },.86+.09*Math.sin(seed),stratum);
  }
}
