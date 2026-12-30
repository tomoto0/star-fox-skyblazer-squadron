import * as T from 'three';
import {paintedMesh} from '../refit/packedMesh.mjs';
import {colors,parts} from '../refit/skyworksData.mjs';

// All transforms are baked into the section's existing landscape draw.
// Store the original paint slot so local lamps never colour adjacent stone.
const source=new Map();
const palette=colors.map(c=>new T.Color('#'+c));
const tau=Math.PI*2;
function master(key){
  if(!source.has(key)){
    const geo=paintedMesh(parts[key],palette,(out,i,slot)=>out[i]=slot);
    source.set(key,geo.attributes);
  }
  return source.get(key);
}

const alloy=10,light=11,ice=12;
const stone=[0x291e24,0x4e3031,0x80503a,0xcc8755,0xffe3af,0xe59b39,0xffc361,0xc76938,0xa55936,0x733735,0x281922,0xffd98a];
const jade=[0x1d3028,0x42513e,0x6d754f,0x9a976d,0xc1c091,0x87ad4e,0xc5be6a,0x875e36,0xa1976c,0x6c6e46,0x162919,0xbdf6e6];
const basalt=[0x130916,0x30192a,0x4d2931,0x844638,0xffeca1,0x9f431d,0xffc032,0x881d0a,0x654240,0x562638,0x180e1a,0xff5e0b];
const glacier=[0x071c39,0x243652,0x394868,0x6eafda,0xe2feff,0xe79b54,0xfbd868,0xeb7d3a,0x407ab4,0xc7d9fe,0x162a42,0x82fbff];
const paint=hex=>hex.map(c=>new T.Color(c));
const finish={steel:palette,desert:paint(stone),jade:paint(jade),hot:paint(basalt),ice:paint(glacier)};
const transform=new T.Matrix4(),axis=new T.Quaternion(),scale=new T.Vector3(),at=new T.Vector3();
const rot=new T.Euler(),v=new T.Vector3();
function stamp(g,key,scheme,material,x,y,z,sx,sy=sx,sz=sx,ry=0,rz=0,rx=0,spin=0){
  const {position:p,finish:slot}=master(key);
  transform.compose(at.set(x,y,z),axis.setFromEuler(rot.set(rx,ry,rz)),scale.set(sx,sy,sz));
  const lut=finish[scheme];
  let phase=spin;
  for(let i=0;i<p.count;i++){
    const id=slot.getX(i);
    v.fromBufferAttribute(p,i).applyMatrix4(transform);
    const illuminated=id===11;
    // One azimuth per lens facet, including the facet across +/- pi.
    if(illuminated && key==='LanternHouse' && i%3===0){
      const sum=k=>p.array[i*3+k]+p.array[i*3+k+3]+p.array[i*3+k+6];
      phase=ry+Math.atan2(sum(0),sum(2));
    }
    g.index.push(g.add(v.x,v.y,v.z,lut[id],illuminated?light:material,1,phase,scheme==='hot'?2:0));
  }
}

export function beacon(g,x,y,z,phase){
  stamp(g,'LanternHouse','steel',alloy,x,y-.8,z,42,44,42,phase);
  for(const side of [-1,1])
    stamp(g,'Spires','steel',alloy,x+side*13,y-4,z-6,12,19,12,phase);
}

export function aqueduct(g,x,y,z,side){
  // Reserve space for the flared footing as well as the span. Some
  // gorge shoulders are close to the route on the inside of the bend.
  x=side*Math.max(308,x*side);
  const a=-side*.92,w=32;
  const project=(u,h,d)=>[x+u*Math.cos(a)+d*Math.sin(a),y+h,z-u*Math.sin(a)+d*Math.cos(a)];
  for(let i=-1;i<=1;i++){
    const u=i*1.87*w;
    stamp(g,'Aqueduct','jade',0,...project(u,0,0),w,w*1.12,w,a);
    // Moss catches on the coping and hangs down at a few of the joints.
    for(let j=0;j<11;j++){
      const t=u+(j-5)*4.81;
      const fall=1.9+6.9*Math.cos(i*19+j*7.9)**4;
      const p=project(t,49.74,4.05),q=project(t+1,49.74-fall,6.2);
      g.quad(p,project(t+2.85,49.74,4.05),project(t+1.91,49.74-fall,6.1),q,finish.jade[5],1,.78);
    }
  }
  // The abutments continue down into the rock, even at the broken end.
  for(const i of [-3,-1,1,3]){
    const u=i*.935*w;
    const section=(v,r)=>[[-.71,-1],[.71,-1],[1,-.65],[1,.65],[.71,1],
      [-.71,1],[-1,.65],[-1,-.65]].map(([x,z])=>project(u+x*r,v,1.21*z*r));
    let foot=section(-y-5,16);
    const steps=Math.ceil(y/14);
    for(let j=1;j<=steps;j++){
      const t=j/steps,r=13-5*t;
      const cap=section(y*(t-1),r);
      for(let k=0;k<8;k++){
        const next=(k+1)%8;
        g.quad(foot[k],cap[k],cap[next],foot[next],finish.jade[k%2?8:2],0,.82+.13*(j%2));
      }
      if(j%3===0 || j===steps)g.put('box',...project(u,y*(t-1),0),
        2*r+1.5,2.46,2.42*r+1.7,finish.jade[8],0,0,a);
      foot=cap;
    }
    stamp(g,'Obelisk','jade',0,...project(u,42,0),25,18,25,a);
  }
}

export function chimneys(g,x,y,z,side,phase){
  for(let j=-1;j<=1;j++){
    const u=x+side*(j===0?0:21),d=z+j*19;
    const h=j===0?77:37+13*Math.sin(phase+j);
    stamp(g,'Fumarole','hot',0,u,y-9,d,31,h+10,31,phase,j*.17);
    // Stack soft lobes in the terrain's existing instanced vapour pool.
    for(let i=0;i<4;i++){
      const t=i/3;
      (g.vapour??=[]).push([u+side*t*t*23,y+h-6+t*39,d+3*Math.sin(i+phase),
        11+12*t,16+9*t,2+t]);
    }
    // Small ballistic sparks detach from each throat. The whole spark
    // shares a phase, so it cannot stretch across a reset in the shader.
    for(let i=0;i<17;i++){
      const t=i*.057,seed=Math.sin(i*9+phase),X=u+seed*7,Z=d+5*Math.cos(i*23),Y=y+h;
      const start=g.kind.length;
      for(const [dx,dy] of [[-1,0],[0,4],[1,0],[0,-2]])g.add(X+dx,Y+dy,Z,finish.hot[6],4,2,t,seed*.66);
      g.index.push(start,start+1,start+2,start,start+2,start+3);
    }
  }
}

export function sunGate(g,x,y,z,side,phase){
  x=side*Math.max(336,x*side);
  const a=-side*.57;
  const here=(u,v,d)=>[x+Math.cos(a)*u+Math.sin(a)*d,y+v,z-Math.sin(a)*u+Math.cos(a)*d];
  for(let i=-2;i<=2;i++){
    if(!i)continue;
    const inner=Math.abs(i)===1;
    // A tapered foundation runs down the bluff under each plinth.
    // Keep its broken crown inside the lower sandstone course.
    if(y>0){
      const depth=inner?0:22;
      stamp(g,'Broken','desert',0,...here(i*42,-y-6,depth),66,(y+6)*1.065,66,a);
      g.put('box',...here(i*42,-y*.12-2,depth),18,y*.24,18,finish.desert[1],0,0,a);
      for(let j=0;j<3;j++){
        const width=27+j*3;
        g.put('box',...here(i*42,-3.1*j-2,depth),width,3.25,width,finish.desert[j===1?3:2],0,0,a);
      }
    }
    const size=inner?42:30;
    stamp(g,inner?'Obelisk':'Broken','desert',0,...here(i*42,-4,inner?0:22),
      size,inner?115:71+21*Math.sin(i+phase),size,a,inner?0:-i*.12);
  }
  for(let j=0;j<4;j++){
    if(j===1&&Math.sin(phase)<0)continue;
    stamp(g,'Solstice','desert',0,...here(0,78,0),38,38,38,a,j*tau/4,0,j*tau/4);
  }
}

// Orient each mast and photovoltaic wing in the same plane as the ring.
// The centre of any missing sector stays empty all the way through.
export function gantry(g,x,y,z,r,side,phase,damaged){
  const a=-side*.72,tilt=.38*Math.sin(phase);
  const scheme=damaged?'steel':'ice';
  const frame=new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,a,0));
  for(let j=0;j<16;j++){
    if(damaged && (j===3||j===4||j===11))continue;
    const t=j*tau/16;
    stamp(g,'Truss',scheme,alloy,x,y,z,r,r,r,a,t,tilt,t);
    if(j%4)continue;
    const hand=phase+(j>>2);
    at.set(Math.cos(t),Math.sin(t),0).multiplyScalar(r*1.051).applyMatrix4(frame);
    const dx=x+at.x,dy=y+at.y,dz=z+at.z;
    stamp(g,'Spires',scheme,alloy,dx,dy,dz,r*.26,r*.24,r*.26,a,t-Math.PI/2,tilt,hand);
    if(damaged){
      at.set(Math.cos(t),Math.sin(t),0).multiplyScalar(r*1.23).applyMatrix4(frame);
      stamp(g,'Collector','ice',alloy,x+at.x,y+at.y,z+at.z,r*.31,r*.23,r*.29,a,t-Math.PI/2,tilt);
    }
  }
}

export function iceSpurs(g,x,y,z,phase){
  for(let i=-1;i<=1;i++){
    const h=i===0?126:69+20*Math.sin(phase+i);
    stamp(g,'Selenite','ice',ice,x+26*i,y-4,z+47*i,h*.64,h,h*.64,phase+1.487*i);
  }
}
