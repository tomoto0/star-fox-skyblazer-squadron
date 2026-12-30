import { Color } from 'three';
import { deposit } from './landforms.mjs';

const tau=Math.PI*2;
const C=value=>new Color(value);

// Loft one continuous load-bearing arch. Narrow grooves and offsets where
// the beds meet are carved into that surface rather than placed on it.
export function rockBridge(g,z,rock){
  const shadow=C(rock.base),sun=C(rock.rim);
  // One longitudinal station per old span module. Retain the section
  // generator's original stride for terrain built after this crossing.
  const spans=Array.from({length:25},()=>Array.from({length:8},()=>g.rand()));
  const levels=[
    [-.55,-.82,.52],[-.81,-.69,.65],[-.91,-.43,.79],[-.82,-.39,.43],
    [-.93,-.32,.75],[-1,-.12,.91],[-.95,.01,1.04],[-.88,.05,.52],
    [-.98,.13,.81],[-1,.32,1.02],[-.89,.53,1.12],[-.62,.72,1.16],
    [-.28,.81,1.24],[.25,.85,1.24],[.74,.74,1.16],[1,.38,1],
    [.93,-.29,.74],[.83,-.6,.6],[.41,-.81,.56],[0,-.88,.49]
  ];
  let prev=-1;
  const n=levels.length;
  for(let i=0;i<=24*5;i++){
    const j=Math.min(23,Math.floor(i/5)),t=i/5-j,u=i/60-1;
    const mix=k=>spans[j][k]*(1-t)+spans[j+1][k]*t;
    const x=u*239;
    const back=z-7*Math.cos(5*u+mix(6))+.84*Math.sin(21*u);
    const arch=Math.sqrt(1-.99*u*u);
    const crown=148+73*arch+5.7*Math.cos(4*u+mix(0)*.5)+3.4*mix(3);
    const half=11+16*(1-arch)+5*mix(1);
    const depth=14+9*mix(2);
    const first=g.kind.length;
    for(let k=0;k<n;k++){
      const [front,h,shade]=levels[k];
      const fault=Math.abs(t-.38-.17*h-.16*mix(6));
      const split=Math.max(0,1-fault*6.9)**2;
      const wall=1-.26*split+.067*Math.sin(.54*i+k*.69+mix(1));
      const fold=1.84*Math.sin(9*u+mix(4)*2+h)+.44*Math.sin(i*.73+front*2);
      const y=Math.max(139,crown+half*h*wall+fold);
      const c=shadow.clone().lerp(sun,.16+.13*mix(7)+.16*h+.09*mix(5));
      g.add(x+1.53*Math.sin(h*3+u*17),y,back-front*depth*wall,c,0,shade*(1-.56*split));
      if(i){
        const b=(k+1)%n;
        g.index.push(prev+k,first+k,first+b,prev+k,first+b,prev+b);
      }
    }
    if(i===0||i===120){
      const hub=g.add(x,crown,back,shadow,0);
      for(let k=0;k<n;k++){
        const a=first+k,b=first+(k+1)%n;
        g.index.push(hub,i?a:b,i?b:a);
      }
    }
    prev=first;
  }
  // Anchor both ends even in a section without an adjacent cliff. The
  // foot is farther out than the navigable shoulder. Only the top bends
  // inward, over the ceiling, to bury the spring of the arch.
  for(const side of [-1,1]){
    const seed=spans[side<0?0:24][6]*6.28;
    const count=27;
    let last=-1;
    for(let j=0;j<=20;j++){
      const t=j/20,first=g.kind.length;
      const root=233+48*(1-t)-34*Math.max(0,(t-.76)/.24);
      const width=35+23*(1-t)+4*Math.sin(21*t+seed);
      for(let l=0;l<count;l++){
        const a=tau*l/count;
        const r=width*(1+.077*Math.sin(4*a+seed+t*5)+.06*Math.cos(7*a+seed)+.043*Math.sin(a*11+j*.63));
        const x=root+r*Math.cos(a);
        const y=-7+t*188+2.84*Math.sin(3*a+t*5+seed)+2*Math.cos(7*a-t);
        const colour=shadow.clone().lerp(sun,.11+.19*t+.105*Math.sin(24*t+seed));
        g.add(side*(width+x),y,z-4+r*Math.sin(a)*1.11,colour,0,.82+.31*Math.sin(a+seed+j*.5));
        if(j){
          const b=(l+1)%count;
          g.index.push(last+l,first+l,first+b,last+l,first+b,last+b);
        }
      }
      last=first;
    }
    const top=g.add(side*239,186,z-4,sun,0,.77);
    for(let k=0;k<count;k++)g.index.push(last+k,top,last+(k+1)%count);
  }
}

// Tilted contraction joints and staggered broken edges, including the
// side facing away from the light. Each column has its own oblique cap.
export function columns(g,x,z,height,zone){
  const hot=zone.id==='ember'||zone.id==='rift';
  const base=C(zone.rock.base),upper=C(zone.rock.top),glow=C(zone.rock.rim);
  const sides=7;
  for(let j=0;j<13;j++){
    const u=j*2.4, r=7+g.rand()*6, spread=12*Math.sqrt(j);
    const px=x+spread*Math.cos(u),pz=z+spread*Math.sin(u);
    const h=height*(1.15-j*.044+g.rand()*.33);
    const phase=g.rand()*tau;
    const strata=[[-4/h,1.37],[.27,1.06],[.52,1],[.56,.93],[.57,1.035],
      [.83,1],[.85,.94],[.873,1.02],[.964,.93],[1,.75]];
    const luminous=hot && j%4===0;
    let last=-1;
    for(let k=0;k<strata.length;k++){
      const [t,radius]=strata[k],start=g.kind.length;
      const tint=base.clone().lerp(upper,.47+.46*t);
      const dark=k===3||k===6;
      for(let l=0;l<sides;l++){
        const a=tau*l/sides+phase+.08*Math.sin(l*3.1+phase);
        const d=r*radius*(.97+.095*Math.cos(3*a)+.056*Math.sin(a*4+phase+t*4));
        const tilt=2.73*Math.cos(a+phase)+.93*Math.sin(3*a);
        const y=h*t+tilt*(.39+t*t)+2.35*Math.sin(phase+k*.3);
        g.add(px+t*r*.75*Math.cos(phase)+Math.cos(a)*d,y,pz+t*r*.54*Math.sin(phase)+Math.sin(a)*d,
          tint,0,(dark?.48:k===9?1.53:1)*(.87+.22*Math.cos(a+.31)));
        if(k){
          const next=(l+1)%sides;
          g.index.push(last+l,start+l,start+next,last+l,start+next,last+next);
        }
      }
      last=start;
    }
    const head=g.add(px+r*.71*Math.cos(phase),h-1.5,pz+r*.52*Math.sin(phase),upper,0,1.24);
    for(let l=0;l<sides;l++)g.index.push(last+l,head,last+(l+1)%sides);
    if(luminous){
      // Use complete triangles for the hot seam. Interpolating the material
      // id across a molten edge would create a stripe of water and leaves.
      for(let l=0;l<sides;l++){
        const a=last-3*sides,b=last-2*sides,first=g.kind.length;
        for(const id of [a+l,b+l,b+(l+1)%sides,a+(l+1)%sides]){
          const i=id*3;
          g.add(px+(g.xyz[i]-px)*1.035,g.xyz[i+1],pz+(g.xyz[i+2]-pz)*1.035,glow,3);
        }
        g.index.push(first,first+1,first+2,first,first+2,first+3);
      }
    }
  }
}

// Wind cuts the lee side into a steep slip face. The crest curves through
// adjacent sections using world distance. The playable floor stays low.
export function drift(x,z){
  const u=Math.min(1,Math.max(0,(Math.abs(x)-213)/139));
  const a=z*.053+.021*x+.73*Math.sin(.022*x+.017*z)+.34*Math.cos(.048*x);
  const b=z*.024-.019*x+.53*Math.sin(.026*x);
  const slip=Math.max(0,.5+.5*Math.sin(a-.64*Math.cos(a)))**2;
  return u*u*(3-2*u)*(slip*(16+9*Math.sin(b))+8*Math.max(0,Math.sin(b))**2);
}

export function desertShelf(g,x,z,r,h,seed,near){
  const side=Math.sign(x);
  const scale=.59+.09*Math.sin(seed*5.3);
  deposit(g,'Caprock','ochre',x,h-1.2,z,r*scale,Math.min(31,h*.22),r*.61,seed,0,.17*Math.sin(seed));
  if(!near && Math.sin(seed*3)>.13)
    deposit(g,'Pedestal','ochre',x+side*r*.45,h*.43,z+r*.39,
      r*.62,h*.61,r*.71,seed+1.3);
  if(near){
    const start=g.index.length;
    for(let i=0;i<3;i++){
      const theta=seed+i*2.4,scale=.24+.15*Math.sin(4*theta);
      deposit(g,'Talus','ochre',x-side*r*(.71+.16*Math.cos(theta)),-1.5,z+r*(i-1)*.51,
        scale*r,8+6*Math.cos(theta)**2,.57*r,theta,0,.08*Math.sin(theta));
    }
    g.nearOnly(start);
  }
}

// Sample the actual angular profile of the cliff instead of guessing
// its slope from the undisplaced radius. The flow separates at the ledge.
export function lavaChute(g,x,z,r,rows,seed){
  const face=Math.sign(x);
  const sample=(j,da)=>{
    const {start,sides,spin}=rows[j];
    const turn=(face>0?Math.PI:tau)-spin+da;
    const f=(turn+tau)*sides/tau,l=Math.floor(f),t=f-l;
    const i=3*(start+l%sides),k=3*(start+(l+1)%sides);
    return [0,1,2].map(n=>g.xyz[i+n]+t*(g.xyz[k+n]-g.xyz[i+n]));
  };
  const lava=C(0xff6021),char=C(0x351b24);
  const mix=(a,b,v)=>a+(b-a)*v;
  const count=7*(rows.length-1);
  const offset=.17*Math.sin(seed*2);
  for(let ch=0;ch<3;ch++){
    const first=ch===0?0:ch===1?13:26;
    let prev;
    for(let k=first;k<=count;k++){
      const t=k/count,u=t*(rows.length-1),j=Math.min(rows.length-2,Math.floor(u)),f=u-j;
      const out=Math.min(1,(k-first)/9);
      const s=ch===1?1:-1;
      const fan=ch?s*(.093+.25*t)*out:0;
      const w=(ch?.056:.141)*(.73+.29*Math.cos(seed+k*.66)+.13*Math.sin(12*t));
      const mid=offset+fan+.089*Math.sin(t*8+seed)+.03*Math.sin(t*19);
      const start=g.kind.length;
      for(let a=-3;a<=3;a++){
        const q=a/3,alpha=mid+w*q;
        const high=sample(rows.length-1-j,alpha),low=sample(rows.length-2-j,alpha);
        const lip=.84+.53*(1-q*q)+.27*Math.cos(k*.52+a*.44)+.86*Math.cos(t*6.7)**4;
        const X=mix(high[0],low[0],f)-face*lip,Y=mix(high[1],low[1],f)+.34,Z=mix(high[2],low[2],f);
        g.add(X,Y,Z,lava,3,1,q,t);
        if(k>first&&a>-3){
          const p=start+a+3,b=prev+a+3;
          g.index.push(b-1,p-1,p,b-1,p,b);
        }
      }
      // Black clinker ridges contain the flow and separate its forks.
      for(const a of [0,6]){
        const i=(start+a)*3;
        const X=g.xyz[i],Y=g.xyz[i+1],Z=g.xyz[i+2];
        const dir=(a===0?1:-1)*face;
        g.add(X,Y,Z,char,0,.87);
        g.add(X-face*.6,Y+.31,Z+dir*.55,char,0,1.5);
        g.add(X+face*3,Y-.28,Z+dir*1.35,char,0,.62);
        if(k>first){
          const b=start+7+(a?3:0);
          for(let v=b;v<b+2;v++)g.index.push(v-13,v,v+1,v-13,v+1,v-12);
        }
      }
      prev=start;
    }
  }
  deposit(g,'BasaltLip','caldera',x-face*r*.81,.16,z,r*.48,6,r*.45,seed);
  // Detached cinders take the existing ballistic spark path. Keep
  // the phase constant across all three vertices of a moving ember.
  const hot=C(0xffac29);
  for(let i=0;i<16;i++){
    const t=i/16, X=x-face*r*(.92+.14*Math.sin(7*i)),Z=z+.23*r*Math.cos(i*4.15+seed);
    const first=g.kind.length;
    for(const [u,v] of [[-.29,0],[0,1.62],[.29,0]])
      g.add(X+u,2.2+v,Z+u*.61,hot,4,1.6,t,-.36*face+.11*Math.sin(i));
    g.index.push(first,first+1,first+2);
  }
  (g.vapour??=[]).push([x-face*r,.5,z,r*.24,9,1]);
}
