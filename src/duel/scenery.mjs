import {Color,Vector3} from 'three';
import {cataract,tree} from '../world/ecology.mjs';
import {cliffGarden} from '../world/botany.mjs';

const {sin,cos,abs,PI}=Math;
const tau=2*PI;
const C=hex=>new Color(hex);
const sat=v=>Math.max(0,Math.min(1,v));
const prismatic=[C(0x4299bf),C(0x6c5bce),C(0x76e8ec),C(0x353a93)];

// Six unequal facets meet a slanted termination. Short clusters grow out of
// seams, with the brightest facet facing the open part of the bore.
function geode(g,p,normal,size){
  const axis=new Vector3(),u=new Vector3(),v=new Vector3(),q=new Vector3();
  for(let k=0;k<5;k++){
    axis.set(g.detail()-.5,g.detail()-.5,g.detail()-.5).addScaledVector(normal,1.6).normalize();
    u.set(-axis.y,axis.x,0).normalize();v.crossVectors(u,axis);
    const height=size*(.32+.68*g.detail()),width=height*(.12+.13*g.detail());
    const foot=p.clone().addScaledVector(u,(k-2)*size*.22);
    for(let j=0;j<6;j++){
      const at=g.kind.length,colour=prismatic[(j+k)%4];
      for(const [i,rise] of [[j,-.25],[j+1,-.25],[j+1,.7],[j,.7],[j,1]]){
        const w=rise===1?0:width;
        q.copy(foot).addScaledVector(axis,rise*height)
          .addScaledVector(u,w*cos(i*PI/3)).addScaledVector(v,w*sin(i*PI/3));
        g.add(q.x,q.y,q.z,colour,12,.58+rise);
      }
      g.index.push(at,at+1,at+2,at,at+2,at+3,at+3,at+2,at+4);
    }
  }
}

// A vein follows the actual triangles on the wall. The two strips of
// cooling crust flank a narrow animated stream. Draw it off the surface
// by less than a metre so it never closes a route.
function magma(g,vertices,band,n,start){
  const base=C(0xff7922);
  let last;
  const direction=start>n/4?1:-1;
  for(let k=0;k<=15;k++){
    const j=(start+direction*k+n)%n;
    const a=vertices[band.start+j].p;
    const b=vertices[band.start+j+n].p;
    const c=vertices[band.start+(j+1)%n].p;
    const normal=new Vector3().subVectors(c,a).cross(new Vector3().subVectors(b,a)).normalize();
    const width=.21+.14*g.detail()+.06*sin(k*1.71);
    const first=g.kind.length;
    for(const f of [-1,-.55,0,.55,1]){
      const p=a.clone().lerp(b,.49+f*width+.11*sin(k*1.52)).addScaledVector(normal,.68);
      g.add(p.x,p.y,p.z,base,3,1,f,k/15);
    }
    if(last!==undefined)for(let j=0;j<4;j++){
      const i=last+j;
      g.index.push(i,i+1,i+5,i+5,i+1,i+6);
    }
    last=first;
  }
}

function caveDetails(g,shape,map){
  const {bands,n,vertices,spec}=shape;
  const hot=map.base==='ember',orbit=map.base==='space';
  const wall=bands.filter(b=>b.part==='wall');
  const lamp=C(orbit?0x88e8ff:hot?0xffbf66:0x6ff1da);
  const iron=C(0x202835),alloy=C(0x81909c),marker=C(0xffa944);
  // Pairs of small inset navigation lamps indicate both exits. The
  // interior stays open, with no checkpoints or bonus rings to collect.
  for(let i=2;i<wall.length;i+=4){
    for(const j of [0,n/2]){
      const p=vertices[wall[i].start+j].p;
      const inward=new Vector3(spec.x-p.x,spec.y-p.y,spec.z-p.z);
      if(spec.axis==='x')inward.x=0;else inward.z=0;
      inward.normalize();
      const azimuth=Math.atan2(inward.x,inward.z);
      const along=new Vector3(cos(azimuth),0,-sin(azimuth));
      function panel(x,y,depth,w,h,d,color,lit=false){
        const q=p.clone().addScaledVector(inward,depth).addScaledVector(along,x);
        g.put('box',q.x,q.y+y,q.z,w,h,d,color,lit?11:10,0,azimuth);
      }
      panel(0,0,0,5.1,1.85,2.2,iron);
      panel(0,0,1.09,4.4,1.36,.42,alloy);
      panel(0,0,1.31,4.1,1.14,.23,iron);
      panel(0,0,1.45,2.86,.52,.16,lamp,true);
      for(const side of [-1,1]){
        panel(0,side*.92,.78,5.34,.18,1.7,alloy);
        panel(side*1.82,0,1.45,.21,.48,.15,marker,true);
      }
    }
  }
  if(orbit){
    for(let i=0;i<98;i++){
      const band=wall[Math.floor(g.detail()*wall.length)];
      const p=vertices[band.start+Math.floor(g.detail()*n)].p;
      geode(g,p,new Vector3(spec.x-p.x,spec.y-p.y,0).normalize(),3+g.detail()*6);
    }
  }else if(hot){
    for(const i of [1,5,10,12,16,21,26])magma(g,vertices,wall[i],n,i%2?17:8);
    for(const b of bands)if(b.part==='ridge' && abs(b.t)<.85 && g.detail()<.23)
      magma(g,vertices,b,n,b.t>0?15:12);
  }else if(map.base==='gorge'){
    // The lip is part of the mountain, so the water starts at the
    // actual face instead of hanging above a detached support.
    for(const side of [-1,1]){
      const b=bands.find(b=>b.part==='mouth'&&b.t===side*.7);
      for(const j of [6,22]){
        const p=vertices[b.start+j].p;
        cataract(g,g.detail,p.x-side*4,p.y,p.z,-side,39,44);
      }
    }
  }
}

export function paintMassif(g,shape,map,zone){
  const {vertices,index,n,bands,spec}=shape;
  if(spec.kind==='dock'){
    const plating=C(0x344258);
    for(const {p,light} of vertices)g.add(p.x,p.y,p.z,plating,10,light);
    for(const i of index)g.index.push(i);
    return;
  }
  const orbit=map.base==='space',hot=map.base==='ember',coast=map.base==='sea';
  const shadow=C(orbit?0x2c3657:hot?0x261e29:coast?0x25465a:0x564636);
  const sun=C(orbit?0xb6b3bb:hot?0x754449:coast?0xa0ad9e:zone.rock.top);
  const moss=C(coast?0x497d35:0x658342),salt=C(0xffd584),glow=C(0xf3450c);
  const tint=new Color(),violet=C(0x4e4875),ice=C(0x325d7d);
  for(const {p,light,cover,hot:vein} of vertices){
    const bed=sin(.18*p.y+.021*p.x-.084*p.z)+.51*cos(.39*p.y+.035*p.x);
    const height=orbit?(p.y-spec.y)*.003+.45:p.y/(spec.height||spec.h);
    tint.copy(shadow).lerp(sun,sat(.26+.51*height+.15*bed+.1*sin(p.z*.056)));
    if(!orbit && !hot){
      tint.lerp(moss,sat((cover-.24)*1.69)*sat((p.y-11)*.06));
      if(p.y<13)tint.lerp(salt,sat(.81-.054*p.y+.21*bed));
    }
    if(hot)tint.lerp(glow,sat(.49-.012*p.y)+.54*sat((vein-.89)*10));
    if(orbit){
      const facet=sin(p.x*.041+1.7*sin(p.y*.16))+cos(p.z*.078+p.y*.123);
      tint.lerp(violet,sat(.35+.21*facet));
      if(cover===0)tint.lerp(ice,.45);
    }
    g.add(p.x,p.y,p.z,tint,0,light);
  }
  for(const i of index)g.index.push(i);
  if(spec.axis)caveDetails(g,shape,map);
  if(!hot&&!orbit){
    const wet=map.base==='gorge';
    const normal=new Vector3(),a=new Vector3(),bEdge=new Vector3();
    for(const b of bands){
      if(b.part==='wall')continue;
      // Plant only on upward-facing terraces. Roots and hanging tendrils
      // use the same positions as the tessellated rock.
      for(let j=0;j<n;j+=2){
        const id=b.start+j,{p,cover}=vertices[id];
        if(cover<.38||p.y<24||g.detail()>.28)continue;
        const angle=Math.atan2(p.z-spec.z,p.x-spec.x);
        cliffGarden(g,p.x,p.y,p.z,angle,5+g.detail()*4,wet);
        if(id+n>=vertices.length)continue;
        normal.crossVectors(a.subVectors(vertices[id+1].p,p),bEdge.subVectors(vertices[id+n].p,p)).normalize();
        if(!spec.axis)normal.negate();
        if(normal.y>.48){
          // Only sheltered ledges carry full canopies. Short scrub on
          // exposed rock does not need individual sprays of leaves.
          const h=cover>.75 && normal.y>.66?11+g.detail()*9:6+g.detail()*3;
          tree(g,g.detail,p.x,p.y-.91,p.z,h,map.stage);
        }
      }
    }
  }
}

// Two staggered ranges beyond the return buffer. Depth, sunlight and
// valley haze are baked into the vertex colours of one continuous mesh.
export function horizon(g,map,zone){
  const hot=map.base==='ember',coast=map.base==='sea';
  const low=C(hot?0x381c32:coast?0x374765:0x345368);
  const high=C(hot?0xbc6264:coast?0xd8b0a8:0xb9ccbe);
  const sun=C(hot?0xe86c35:coast?0xf2c791:0xddf4e1);
  const tone=new Color(),fog=C(zone.fog.color);
  const steps=448;
  for(let layer=0;layer<2;layer++){
    for(let k=0;k<=8;k++){
      const t=k/8,base=g.kind.length;
      for(let i=0;i<steps;i++){
        const a=tau*i/steps,b=a+layer*1.8+map.stage;
        const slope=abs(sin(9*b+.39*cos(13*a)))+.47*abs(cos(23*b+.6*sin(5*a)));
        const comb=.17*abs(sin(43*b))+.124*abs(cos(84*b));
        const jag=.99-.38*slope+.22*cos(4*b)+.12*sin(12*b)+comb;
        const pass=coast?.68-.34*cos(a):1;
        const h=Math.max(25,jag*(232+layer*232+(hot?148:0))*pass);
        const rib=sin(37*b+.73*t)+.43*cos(87*b+t*3);
        const r=map.radius+196+layer*209+137*t+58*sin(7*b)+41*rib*(1-t);
        const y=-18+(h+18)*t+44*sin(PI*t)*rib;
        const x=sin(a)*r,z=-cos(a)*r;
        tone.copy(low).lerp(high,.28*t+.31*layer).lerp(fog,.15+.19*layer);
        const edge=sat((y-242+31*rib)*.016);
        tone.lerp(sun,(hot?.28:.76)*edge*t*t);
        g.add(x,y,z,tone,0,.74+.16*rib+.22*t);
        if(k){
          const v=base+i,w=base+(i+1)%steps;
          g.index.push(v-steps,w,v,v-steps,w-steps,w);
        }
      }
    }
  }
}
