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

// Entrance structures use the moving section's own reference frame.
// The radial coordinate stays on the solid side of the collision loft.
export function thresholds(p,body,lights,contour,rock,wave){
  const rand=scatter(7723*wave+Math.floor(p.a*58)),f=p.frames[0];
  const inner=contour(f),outer=contour(f,f.edge);
  const tint=wave%3===0?amber:lamp;
  const wet=wave<7 || wave===22;
  const cap=new Color(rock.rim),cliff=new Color(rock.top),stone=new Color(rock.base);
  const patina=new Color(wet?0x648244:0x91755e);
  for(let j=0;j<8;j++){
    const P=onRim(inner,outer,j);
    if(!p.metal){
      // Weather horizontal sediment beds in world height. The joints
      // follow the stone instead of radiating from the centre of the arch.
      const count=j%4===0?31:j%2?11:23;
      const levels=12, phase=f.s*.44;
      const rows=[];
      for(let i=0;i<=count;i++){
        const t=i/count;
        let prev;
        for(let l=0;l<=levels;l++){
          const u=l/levels;
          const [x,y,z]=P(t,.04+.96*u,0);
          const bed=y*.97+1.28*Math.sin(.18*x+phase)+.24*Math.cos(.44*x-.13*y);
          const dip=Math.sin(bed+.41*Math.sin(.8*bed));
          const fault=Math.sin(.36*x+.22*y+phase)+.56*Math.sin(.84*x-.27*y);
          const fissure=Math.exp(-18*fault*fault);
          const depth=2.41+1.24*Math.tanh(2*dip)+.54*fault-.72*fissure;
          const next=[x,y,z+depth*Math.sin(Math.PI*u)**.56];
          const above=rows[l];
          if(i && l){
            const ledge=j<2||j>6;
            const colour=stone.clone().lerp(cliff,.49+.28*dip+.09*Math.cos(bed*2));
            if(dip>.41)colour.lerp(cap,.16);
            if(wet && ledge && (l>9||l>5 && dip>.52))colour.lerp(patina,l>9?.64:.31);
            body.quad(prev,above,next,rows[l-1],colour,.91+.22*dip-.21*fissure);
          }
          rows[l]=next;
          prev=above;
        }
      }
      if(wet && (j===0||j===1||j===7)){
        // Fine curtains of ivy emerge from cracks on the outer shoulder.
        for(let k=0;k<(j===0?22:6);k++){
          const t=rand(), len=.11+.44*rand()**2;
          const w=(.35+rand()*.48)/Math.max(1,Math.hypot(
            inner[j][0]-inner[(j+1)%8][0],inner[j][1]-inner[(j+1)%8][1]));
          let last=P(t,.96,.15);
          for(let h=1;h<=6;h++){
            const u=h/6, a=t+w*Math.sin(6*u+t*14);
            const q=P(Math.min(1,Math.max(0,a)),.96-len*u,4.54*Math.sin(u*1.96));
            const r=(1.06-u)*.41;
            const s=h%2?1:-1;
            body.quad(last,[last[0]+r,last[1],last[2]],[q[0]+r,q[1],q[2]],q,patina,.76);
            body.quad(q,[q[0]+s*r,q[1]+.68,q[2]+.44],
              [q[0]+s*2.74*r,q[1]-.55,q[2]+.54],[q[0],q[1]-.32,q[2]],patina,1.09+.41*rand());
            last=q;
          }
        }
      }
      continue;
    }
    const bays=j%4===0?6:j%2?1:4;
    for(let i=0;i<bays;i++){
      const x=(u,v,d)=>P((i+.03+.94*u)/bays,.74*v,d);
      const section=(a,b,z,d,c,l)=>body.quad(x(0,a,z),x(1,a,z),x(1,b,d),x(0,b,d),c,l);
      section(.91,1.02,.18,2.39,alloy,.71);
      section(1.02,1.24,2.39,2.39,charcoal,.85);
      section(1.24,1.33,2.39,-.57,alloy,1);
      for(const t of [.04,.91]){
        body.quad(x(t,.94,1.42),x(t+.05,.94,1.42),x(t+.05,1.22,2.67),x(t,1.22,2.67),oxide,1.4);
      }
      for(let k=0;k<4;k++){
        const u=.08+.21*k;
        const v0=k%2?1.18:1.01, v1=k%2?1.01:1.18;
        body.quad(x(u,v0,2.48),x(u+.21,v1,2.48),x(u+.21,v1+.043,2.64),x(u,v0+.043,2.64),alloy,.92);
      }
      if((i+j)%2===0)lights.quad(x(.16,.96,1.41),x(.84,.96,1.41),x(.84,.99,1.97),x(.16,.99,1.97),tint,.84);
    }
  }

  if(!p.metal)return;
  // Paired overhead cable trays, perforated grating and diagonal stand-offs.
  for(let i=0;i<p.n;i++){
    const a=p.frames[i],b=p.frames[i+1];
    for(const s of [-1,1]){
      function pt(t,w,d){
        const at=k=>a[k]+t*(b[k]-a[k]);
        return [at('x')+s*at('w')*w,at('y')+at('h')-d,-at('s')];
      }
      for(const w of [.312,.437]){
        body.quad(pt(0,w,0),pt(1,w,0),pt(1,w,.66),pt(0,w,.66),charcoal,.83,1);
        body.quad(pt(0,w-.009,.66),pt(1,w-.009,.66),pt(1,w+.009,.66),pt(0,w+.009,.66),alloy,1,2);
      }
      for(let k=0;k<6;k++){
        const u=k/6;
        body.quad(pt(u,.31,.69),pt(u+.046,.31,.69),pt(u+.046,.44,.69),pt(u,.44,.69),k%3?alloy:oxide,1,2);
      }
      if(i%3===0){
        lights.quad(pt(.16,.348,.7),pt(.86,.348,.7),pt(.86,.399,.7),pt(.16,.399,.7),pearl,.91,2);
        for(const u of [.04,.86])body.quad(pt(u,.51,0),pt(u+.086,.51,0),pt(u+.086,.42,.73),pt(u,.42,.73),alloy,.94,2);
      }
    }
  }
}
