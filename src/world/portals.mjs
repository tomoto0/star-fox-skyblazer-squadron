import { Color } from 'three';
import { scatter } from './ecology.mjs';

const charcoal=new Color(0x101c2d),alloy=new Color(0xa4b7bd),oxide=new Color(0x7b4931);
const amber=new Color(0xff9c42), pearl=new Color(0xfff6c9), lamp=new Color(0x62cce5);

// Each point is a fraction along a side and a depth across the structural
// rim. All ribs lie on the material side of the authored flight envelope.
function onRim(inner,outer,j) {
  const k=(j+1)%8;
  return (t,s,d)=>{
    const x=inner[j][0]+t*(inner[k][0]-inner[j][0]);
    const y=inner[j][1]+t*(inner[k][1]-inner[j][1]);
    return [x+s*(outer[j][0]+t*(outer[k][0]-outer[j][0])-x),
            y+s*(outer[j][1]+t*(outer[k][1]-outer[j][1])-y),inner[j][2]+d];
  };
}

export function revetment(p,body,lights,contour,wave) {
  const f=p.frames[0],a=contour(f),b=contour(f,f.edge);
  const warning=wave%3===1?amber:lamp;
  for(let j=0;j<8;j++){
    const P=onRim(a,b,j);
    const bays=j%2?1:j%4===0?5:3;
    for(let n=0;n<bays;n++){
      const L=(n+.054)/bays,R=(n+.946)/bays;
      const pt=(t,h,d)=>P(L+(R-L)*t,h,d);
      const tier=(lo,hi,z,q,col,brightness=1)=>body.quad(
        pt(0,lo,z),pt(1,lo,z),pt(1,hi,q),pt(0,hi,q),col,brightness);
      tier(.64,.73,.15,1.83,alloy,.75);
      tier(.73,.875,1.83,1.83,charcoal);
      tier(.875,.95,1.83,.13,alloy);
      for(const end of [0,1]) {
        const other=end===0?.07:.93;
        body.quad(pt(end,.64,.14),pt(end,.73,1.83),pt(end,.875,1.83),pt(end,.95,.12),oxide);
        body.quad(pt(end,.73,1.83),pt(other,.73,1.87),pt(other,.875,1.87),pt(end,.875,1.83),alloy);
      }
      if((n+j)%3===0){
        for(let v=0;v<3;v++){
          const x=.14+.25*v;
          lights.quad(pt(x,.765,1.87),pt(x+.19,.765,1.87),
            pt(x+.19,.847,1.87),pt(x,.847,1.87),v===1?pearl:warning,1.52);
        }
      }else for(let v=0;v<9;v++){
        const x=.11+v*.088;
        body.quad(pt(x,.736,1.85),pt(x+.042,.736,2.05),
          pt(x+.063,.866,2.05),pt(x+.021,.866,1.85),alloy,.68);
      }
    }
  }
}

// Broken beds overlap the front edge of the vault. The same profile is
// sampled on both sides of every step so no daylight leaks into a crack.
export function sill(p,body,contour,rock,wave) {
  const f=p.frames[0],a=contour(f),b=contour(f,f.edge);
  const rand=scatter(Math.floor(89*f.s+731*wave));
  const base=new Color(rock.base),cap=new Color(rock.top);
  const wet=wave<=6||wave===22, frost=wave===19;
  const low=new Color(frost?0x4777a3:wet?0x234622:0x513634);
  const high=new Color(frost?0xc3edff:wet?0x78a43c:0xad8059);
  for(let j=0;j<8;j++){
    const P=onRim(a,b,j);
    const length=Math.hypot(a[j][0]-a[(j+1)%8][0],a[j][1]-a[(j+1)%8][1]);
    const count=Math.ceil(length/4);
    for(let k=0;k<count;k++){
      const start=(k+.009)/count, end=(k+.97)/count;
      const d=1.6+1.8*rand(), split=rand()*.32+.36, tilt=(rand()-.5)*.15;
      const stone=base.clone().lerp(cap,.28+.42*rand());
      const ledge=stone.clone().lerp(j===0?high:cap,j===0?.56:.22);
      const cut=[0,-.24,.16,1.,1.14,.85,.72,.41,.02];
      const span=[.04,.11,.27,split-.04,split,split+.04,.76,.91,.97];
      const corner=(i,t)=>{
        const h=span[i];
        const u=start+(end-start)*t+.15*Math.sin(f.s+7*h+j*2)*Math.sin(h*Math.PI)/count;
        return P(u,h+tilt*(t-.5)*Math.sin(h*Math.PI),d*cut[i]*(.94+.093*t));
      };
      for(let q=1;q<span.length;q++){
        const v=corner(q-1,0),w=corner(q-1,1),x=corner(q,1),y=corner(q,0);
        body.quad(v,w,x,y,q===5||q===7?ledge:stone,q===6?.49:q===3?.76:1);
        for(const t of [0,1]){
          const c=corner(q-1,t),e=corner(q,t);
          body.quad(c,e,[e[0],e[1],-f.s-.14],[c[0],c[1],-f.s-.14],base,.67);
        }
      }
      if(j===0 && (wet||frost)){
        for(let i=0;i<10;i++){
          const u=start+(end-start)*rand();
          const size=(.38+rand()*1.57)/Math.max(1,length);
          const fall=rand()*(frost?.31:.23);
          const r=.85+.08*rand();
          const z=d+.9*rand();
          const tip=P(u+size*.44,r-fall,z+.39);
          body.quad(P(u,r,d*.11),P(u+size,r,d*.11),tip,P(u,r-fall*.52,z+.19),low,.87);
          body.quad(P(u+size,r,d*.11),P(u+size*.94,r-.09,z),tip,P(u,r-.12,z),high,1.1);
        }
      }
    }
  }
}
