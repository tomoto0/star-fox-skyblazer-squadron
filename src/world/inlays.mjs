import {Color} from 'three';
import {scatter} from './ecology.mjs';

// Relief follows the actual loft, including tight turns and rising floors.
// Everything is appended to the existing section buffers. No individual
// meshes, collider changes or additional draws per arch.
const C=x=>new Color(x);
const shadow=C(0x192532), iron=C(0x334360), titanium=C(0xa1abb6), copper=C(0xdc8531);
const cold=C(0x69eaff),gold=C(0xffc460), pearl=C(0xe0faff);
const moss=C(0x3c712e),leaf=C(0x96bd47),stem=C(0x355d25);
const mul=(a,b,t)=>a+(b-a)*t;

export function bulkheads(p,body,lights,contour,wave) {
  const light=wave===8||wave===11||wave===13 ? gold : cold;
  for(let i=1;i<p.n;i+=8) {
    const a=p.frames[i-1],b=p.frames[i];
    const back=contour(a),front=contour(b),inA=contour(a,-.92),inB=contour(b,-.92);
    for (let j=0;j<8;j++) {
      const k=(j+1)%8;
      // u goes around the octagon, v along the guide, d into the liner.
      const pt=(u,v,d)=>back[j].map((_,n)=>{
        const end=(o,r)=>mul(mul(o[j][n],o[k][n],u),mul(r[j][n],r[k][n],u),d);
        return mul(end(back,inA),end(front,inB),v);
      });
      const strip=(buf,l,r,v,w,d,e,col,brightness=1)=>buf.quad(
        pt(l,v,d),pt(r,v,d),pt(r,w,e),pt(l,w,e),col,brightness,j%4===0?2:1);
      // Rolled I-section with shadowed reveal, end caps and joint covers.
      strip(body,0,1,.04,.12,.03,.88,titanium);
      strip(body,0,1,.12,.23,.88,.88,iron);
      strip(body,0,1,.23,.27,.88,.59,shadow);
      strip(body,0,1,.27,.66,.59,.59,shadow);
      strip(body,0,1,.66,.75,.59,.88,titanium,.84);
      strip(body,0,1,.75,.87,.88,.88,iron,1.5);
      strip(body,0,1,.87,.98,.88,.04,shadow);
      if(j%2) {
        strip(body,.04,.96,.22,.68,.93,.93,copper);
        for(let n=0;n<4;n++){
          const u=.06+.22*n;
          body.quad(pt(u,.22,.96),pt(u+.105,.22,.96),pt(u+.19,.68,.96),pt(u+.085,.68,.96),shadow);
        }
      } else {
        const count=j%4===0?10:7;
        for (let n=0;n<count;n++) {
          const u=n/count, v=(n+1)/count;
          const s=n%2 ? .22:.72,t=.94-s;
          const color=n===0||n===count-1?copper:titanium;
          body.quad(pt(u,s,.9),pt(v,t,.9),pt(v,t+.07,.9),pt(u,s+.07,.9),color,.78);
          if (n===1||n===count-2) {
            strip(body,u,v,.14,.80,.97,.97,iron);
            strip(lights,u+.02,v-.02,.34,.61,1,1,light,1.18);
          }
        }
      }
    }
  }
}

function hangingGarden(body,point,rng,strength) {
  const n=4+Math.floor(rng()*5);
  // Fold a rosette over the upper lip. Keep the innermost tip within
  // the original vine envelope, including on the narrow vault sections.
  const centre=.27+.046*n;
  for(let j=0;j<7;j++){
    const az=j*2.4+n,du=.21*Math.cos(az),reach=.16+.51*(.5+.5*Math.sin(az));
    const lift=strength*(.68+.73*Math.sin(az*2)**2);
    const node=(t,edge)=>{
      const w=.041*edge*(.09+Math.sin(Math.PI*t));
      return point(centre+t*du+w,t*lift*(1.96-1.43*t)-Math.abs(w)*3.4,
        .08+t*reach-2.25*w*Math.cos(az));
    };
    for(const edge of [-1,1])for(let k=0;k<3;k++){
      const a=k/3,b=(k+1)/3;
      body.quad(node(a,0),node(b,0),node(b,edge),node(a,edge),
        k===0?stem:j%3?moss:leaf,.8+.19*edge+.29*k,1);
    }
  }
  for(let j=0;j<n;j++){
    const a=(j+.25)/n, len=(1.1+rng()*5)*strength;
    const dx=.04*Math.cos(j), tint=j%2 ? moss:leaf;
    let left=point(a,0,.12),right=point(a+.012,0,.12);
    for(let k=1;k<=5;k++){
      const u=k/5, s=a+dx*Math.sin(u*5)+.014*u;
      const y=-u*len,d=.1+.52*Math.sin(u*2.2);
      const p=point(s,y,d),q=point(s+.012,y,d);
      body.quad(left,right,q,p,stem,.96,1);
      const side=(k+j)%2?-1:1;
      const span=side*(.115-.048*u), height=.48+.22*Math.cos(j+3*k);
      const mid=point(s+span*.51,y-height*.31,d+.23);
      const tip=point(s+span,y-height,d+.19);
      body.quad(p,point(s+.14*span,y-.67*height,d+.053),tip,mid,tint,1.02-u*.37,1);
      body.quad(p,mid,tip,point(s+.74*span,y-.12*height,d+.05),tint,1.47-u*.31,1);
      left=p;right=q;
    }
  }
}

// Broken overlapping shelves with fluted faces and a narrow undercut.
// The maximum relief is less than the clearance of the guide rail.
export function outcrops(course,p,body,lights,rock) {
  const w=course.wave;
  const polar=w===17||w===19, wet=w<7||w===22, hot=w===7||w===9||w===24;
  const base=C(rock.base),tint=C(rock.top), top=polar?pearl:wet?moss:tint;
  const rng=scatter(6731*w+109*p.n+course.sequence*17+Math.round(p.a*28));
  for(const side of [-1,1]) {
    for(let i=0;i<p.n;i++) {
      const a=p.frames[i],b=p.frames[i+1];
      const bands=p.open?6:3;
      for(let j=0;j<bands;j++){
        const phase=i+side*5+j*13;
        if(Math.cos(phase*.69+w)+.37*Math.sin(phase*.28)<-.28)continue;
        const ledge=f=>{
          const v=(j+.57+.18*Math.sin(f.s*.088+side+j*3)+.048*Math.cos(f.s*.41+j))/bands;
          return p.open ? mul(f.floor,f.rim,v) : f.y+f.h*(v-.5)*1.31;
        };
        const y0=ledge(a),y1=ledge(b);
        const pt=(u,y,d)=>[mul(a.x,b.x,u)+side*(mul(a.w,b.w,u)-d),mul(y0,y1,u)+y,-mul(a.s,b.s,u)];
        const r=rng(),l=.07*r,next=.97-.04*r, skirt=(p.open?2.4:1.1)*(.74+1.25*r);
        const dark=base.clone().lerp(tint,.06+.27*rng());
        const ridge=tint.clone().lerp(top,rng()*.72);
        const depth=.14+.38*r;
        const layers=[[-skirt,-2.8],[-.72*skirt,-.6],[-.44*skirt,depth-.1],[-.19*skirt,depth*.69],
          [-.11*skirt,depth+.19],[0,depth],[.46,-2.6]];
        for(let k=1;k<layers.length;k++){
          const at=(u,n)=>{
            const [y,d]=layers[n];
            const cut=(u===l?1:-1)*(.02+.19*r*Math.abs(Math.cos(phase+n*.39)));
            return pt(u+cut,y*(1+.18*Math.sin(phase+u*2+n*.32)),d-.14*Math.cos(u*5+phase));
          };
          const col=k<3?dark:k===3?base:k===5?ridge:tint;
          body.quad(at(l,k-1),at(next,k-1),at(next,k),at(l,k),col,.74+.35*r+.14*(k%2),1);
          for(const u of [l,next])body.quad(at(u,k-1),at(u,k),pt(u,layers[k][0],-3.1),pt(u,layers[k-1][0],-3.1),dark,.79,1);
        }
        if(wet && rng()<.27) hangingGarden(body,pt,rng,p.open?1.15:.59);
        if(hot && rng()<.21) {
          const q=(u,h)=>pt(u,-.57*skirt+h+.11*Math.sin(phase+u*4),depth);
          lights.quad(q(.09,0),q(.74,0),q(.77,.19),q(.23,.08),gold,1.32,1);
        }
        if(polar && rng()<.56) {
          // Ridge-bound transparent-blue facets taper into asymmetric tips.
          for(let h=0;h<4;h++){
            const u=.10+.23*h, len=(.4+rng()*2.6)*(p.open?1.5:1);
            const rim=pt(u,-.16,depth+.32),tip=pt(u+.019,-len,.43);
            const a=pt(u-.093,0,-.33), b=pt(u+.08,0,-.31);
            body.quad(a,rim,tip,pt(u-.05,-len*.78,.27),cold,1.13,1);
            body.quad(rim,b,pt(u+.04,-len*.52,.14),tip,pearl,.9,1);
          }
        }
      }
    }
  }
}
