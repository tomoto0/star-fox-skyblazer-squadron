import { Color } from 'three';

const TAU = Math.PI * 2;
const C = hex => new Color(hex);
const bark = C(0x513427), stem = C(0x396337);
const grass = [0x92b54a, 0x779d38, 0x426d37, 0xbacb60].map(C);

// All points in this file are local to a single scrolling section. The
// vegetation stream is independent of the RNG that places solid obstacles.
export function scatter(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function join(g, lo, hi, count) {
  for (let k=0;k<count;k++) {
    const j=(k+1)%count;
    g.index.push(lo+k,hi+k,hi+j,lo+k,hi+j,lo+j);
  }
}

function branch(g, x,y,z, dx,dy,dz, r, colour=bark) {
  const start = g.kind.length;
  for (let j=0;j<2;j++) for (let k=0;k<5;k++) {
    const a=k*TAU/5, size=r*(1-j*.61);
    g.add(x+dx*j+size*Math.cos(a),y+dy*j,z+dz*j+size*Math.sin(a),colour,0,.65+.4*j);
  }
  join(g,start,start+5,5);
}

// A broken crown with dark leaf undersides and a rough sunlit outer envelope.
// The two rings share vertices so moving the leaves cannot split the crown.
function crown(g,rng,x,y,z,w,h,colour,conifer) {
  const count=conifer?11:8;
  const stem=g.add(x,y-h*.78,z,colour,1,.34);
  const first=stem+1;
  for (let j=0;j<2;j++) for(let k=0;k<count;k++) {
    const a=(k+.42*j)*TAU/count, dr=w*(.78+.4*rng())*(j ? conifer?.54:.78 : 1);
    const drop=conifer && k%2 ? .46:0;
    g.add(x+dr*Math.cos(a),y+h*(j*.88-.43+rng()*.4-drop),z+dr*Math.sin(a),
      colour,1,(.54+j*.44)*(.67+.48*rng()));
  }
  join(g,first,first+count,count);
  const peak=g.add(x+.12*w,y+h*(conifer?1.55:1),z,colour,1,1.3);
  for(let k=0;k<count;k++) {
    const j=(k+1)%count;
    g.index.push(stem,first+k,first+j,peak,first+count+j,first+count+k);
    if(k%2===0) {
      // Pinnae at the outer edge, larger by the shaded lower branches.
      const a=k*TAU/count;
      const edge=g.add(x+w*1.32*Math.cos(a),y-h*(.24+.63*rng()),z+w*1.32*Math.sin(a),colour,1,.89);
      g.index.push(first+k,first+count+k,edge,edge,first+count+k,first+j);
    }
  }
}

export function tree(g, rng, x,y,z, h, wave) {
  const pine = wave===6 || (wave!==22 && rng() < (wave===4?.43:.21));
  const lean = (rng()-.33)*h*(pine?.09:.28);
  const foliage = C(pine?0x114834:0x185637).lerp(C(wave===22?0x77af36:0x96ae3b),rng()*(pine?.36:.66));
  const stemH=h*(pine?.94:.62);
  branch(g,x,y-1.8,z,lean,stemH+1.8,0,h*.052);
  const count=pine ? 5:4;
  for(let j=0;j<count;j++) {
    const t=j/count, a=j*2.4+z;
    if(pine) {
      crown(g,rng,x+lean*(.35+t*.67),y+h*(.33+.72*t),z,h*(.245-.18*t),h*.146,foliage,true);
    } else {
      const extent=h*(.19+.058*rng());
      const dx=Math.cos(a)*extent, dz=Math.sin(a)*extent;
      const fork=h*(.34+.18*t);
      const cx=x+lean*fork/stemH;
      branch(g,cx,y+fork,z,dx,h*.28,dz,h*.027);
      crown(g,rng,cx+dx,y+fork+.28*h,z+dz,h*.244,h*(.16+.09*rng()),foliage,false);
    }
    foliage.lerp(C(0x99c74e),.051);
  }
  if(!pine) crown(g,rng,x+lean,y+.84*h,z,h*.26,h*.22,foliage,false);
  // Silhouette break-up on large foreground trees. Keep the surrounding
  // terrain stream stable by deriving these sprays from the tree itself.
  if(h>9) {
    // Sprays grow out from the canopy. The two local coordinates give
    // each cluster a feathery edge without a separate draw or billboard.
    const detail=g.index.length;
    const cluster=scatter((x*3093+z*79+h*39)|0);
    const count=pine?22:28;
    for(let i=0;i<count;i++){
      const u=i*2.39996+z, t=i/count;
      const r=pine?.26*(1-.82*t):.30*(1-.56*t*t);
      const a=Math.cos(u),b=Math.sin(u);
      const y0=pine?.36+.69*t:.53+.37*t+.11*cluster();
      const mid=x+lean*Math.min(1,y0*h/stemH);
      const w=(pine?.41*(1-.64*t):.34)*(.68+.54*cluster());
      const y1=y0+(pine?-.08:.08)+.044*cluster();
      for(const [across,v] of [[-1,0],[1,0],[.69,1],[-.69,1]]) {
        const dist=h*r*(.49+1.28*v);
        const delta=h*w*across*.54;
        g.add(mid+a*dist-b*delta,y+h*(y1*v+(1-v)*y0+.08*across*Math.sin(i)),
          z+b*dist+a*delta,foliage,1,.57+.52*v+.34*t,across,v);
      }
      const f=g.kind.length-4;
      g.index.push(f,f+1,f+2,f,f+2,f+3);
    }
    for(let j=0;j<4;j++){
      const a=j*2.39;
      branch(g,x+lean*.19,y+h*.17,z,h*.145*Math.cos(a),-.23*h,h*.145*Math.sin(a),.048*h);
    }
    const tip=C(pine?0x55814c:0x96c64b);
    g.nearOnly(detail);
    for(let i=0;i<16;i++) {
      const a=i*2.4+x, t=(i+.5)/16, dx=Math.cos(a),dz=Math.sin(a);
      const r=h*(pine?.18*(1-.77*t):.31-.08*t);
      const cx=x+lean*(.41+t*.6),cy=y+h*(pine?.34+.55*t:.59+.27*t);
      const start=g.kind.length;
      for(const [s,d,v] of [[.16,0,0],[1,-.28,.051],[1.53,0,pine?-.083:.118],[1,.28,.051],[1.05,0,.087]])
        g.add(cx+r*(s*dx-d*dz),cy+h*v,z+r*(s*dz+d*dx),i%3?foliage:tip,1,1.11+v);
      for(let k=0;k<4;k++)g.index.push(start+k,start+4,start+(k+1)%4);
    }
  }
}

// Root on a solid hummock rather than the tangent plane of the sloping cliff.
// The grass positions use the same radial footprint and dome height.
export function meadow(g,rng,x,y,z,r,wave,trees,detailed=true) {
  const bed=C(wave===22?0x42712d:0x618339);
  const h=Math.min(4.5,r*.26);
  const start=g.kind.length, n=20;
  for(const [level,width] of [[-1.9,.81],[-.12,1],[.77,.69]]) {
    for(let j=0;j<n;j++){
      const a=j*TAU/n, d=r*width*(.91+.17*rng());
      g.add(x+d*Math.cos(a),y+level*h+rng()*.7,z+d*Math.sin(a),bed,0,.81+.37*level+.22*rng());
    }
  }
  join(g,start,start+n,n);
  join(g,start+n,start+2*n,n);
  const pole=g.add(x,y+h,z,bed,0,1.38);
  for(let j=0;j<n;j++)g.index.push(start+2*n+j,pole,start+2*n+(j+1)%n);
  const offset=TAU*rng();
  for(let j=0;j<trees;j++){
    const a=j*2.4+offset, d=r*(j===0?.06:.29+.27*rng());
    tree(g,rng,x+d*Math.cos(a),y+.47*h,z+d*Math.sin(a),
      Math.min(r*1.72,28)*(.57+.59*rng()),wave);
  }
  const bladesAt=g.index.length;
  for(let i=0;i<(detailed?32:7);i++){
    const a=i*2.4, d=Math.sqrt(rng())*.88;
    const px=x+r*d*Math.cos(a), pz=z+r*d*Math.sin(a);
    const py=y+h*(d<.68?.64:1.98-2.24*d)-.45;
    const blade=(.9+2.4*rng())*(wave===22?1.54:1);
    for(let k=0;k<5;k++){
      const u=a+k*2.4, dx=Math.cos(u), dz=Math.sin(u);
      const base=g.add(px-dz*.44,py,pz+dx*.44,stem,1);
      g.add(px+dz*.44,py,pz-dx*.44,stem,1);
      g.add(px+dx*blade*.6,py+blade*(.81+.6*rng()),pz+dz*blade*.6,grass[i%4],1,1.2);
      g.index.push(base,base+1,base+2);
    }
  }
  if(!detailed){g.nearOnly(bladesAt);return;}
  // Wind-bent tufts and flowering seed heads share one rooted fan.
  const blades=scatter(Math.trunc(379*x+317*y+71*z));
  const flowers=[0xffc265,0xffedab,0xf39a84].map(C);
  for(let j=0;j<Math.min(64,12+2*r);j++) {
    const a=j*2.39996+offset,t=.13+.78*Math.sqrt(blades());
    const dx=Math.cos(a),dz=Math.sin(a);
    const bx=x+r*t*dx,bz=z+r*t*dz;
    const by=y+h*(t<.67?.96-.3*t:2.62-2.79*t)-.58;
    const len=.98+1.92*blades();
    for(let k=0;k<3;k++) {
      const u=a+k*2.1,w=.42+.53*blades();
      const c=Math.cos(u),s=Math.sin(u);
      const first=g.kind.length;
      for(let m=0;m<=2;m++){
        const v=m*.5,reach=len*v*(.19+.38*v);
        for(const sign of [-1,1]) {
          const width=sign*w*(1-.94*v);
          g.add(bx+c*reach-s*width+.32*v*v,by+len*v*(1.35-.51*v),bz+s*reach+c*width,
            m?grass[j%4]:stem,1,.56+.61*v);
        }
      }
      for(let f=first;f<first+4;f+=2)g.index.push(f,f+1,f+2,f+2,f+1,f+3);
    }
    if(j%4===0){
      const col=flowers[j%3],ty=by+len*1.12;
      for(let i=0;i<4;i++) {
        const u=i*1.57;
        const b=g.add(bx,ty-.32,bz,col,1);
        g.add(bx+.51*Math.cos(u),ty,bz+.51*Math.sin(u),col,1,1.45);
        g.add(bx+.3*Math.cos(u+1.42),ty+.23,bz+.3*Math.sin(u+1.42),col,1,1.18);
        g.index.push(b,b+1,b+2);
      }
    }
  }
  g.nearOnly(bladesAt);
  for(let j=0;j<11;j++) {
    const a=j*2.4+offset, c=Math.cos(a),s=Math.sin(a);
    const l=(.31+rng()**2)*r;
    let px=x+r*.86*c, py=y+h*.27, pz=z+r*.86*s;
    for(let k=1;k<=6;k++){
      const t=k/6, reach=r*(.86+.15*Math.sin(t*2.36))+.75*Math.sin(k+j);
      const bx=x+reach*c, by=y-t*l, bz=z+reach*s;
      const w=1.3*(1-.84*t);
      g.quad([px-s*w,py,pz+c*w],[px+s*w,py,pz-c*w],[bx+s*w,by,bz-c*w],[bx-s*w,by,bz+c*w],stem,1);
      const tip=g.add(bx+s*w*2.4,by-1,bz-c*w*2.4,grass[j%3],1);
      g.index.push(tip-2,tip,tip-3);
      px=bx;py=by;pz=bz;
    }
  }
}

// Streamlines accelerate from the lip, widening and separating into tongues.
// The first row is buried in the rock and the last penetrates the river.
export function cataract(g,rng,x,y,z,side,width,reach) {
  const water=C(0xb6faff);
  const spray=scatter(Math.floor(z*281+y*11+x*251));
  for(let q=0;q<7;q++){
    const centre=q<4, split=centre?(q-1.5)*.235:(q%2?1:-1)*(.41+.19*spray());
    const w=width*(centre?.134+.077*rng():.016+.053*spray());
    const thrust=reach*(centre?1.16+.12*rng():1.18+.16*spray());
    let last;
    for(let j=0;j<=22;j++){
      const t=j/22, start=g.kind.length;
      for(let k=0;k<=5;k++){
        const v=k/5-.5;
        const scallop=.52*Math.sin(v*10+q*9+t*8)+.28*Math.sin(v*24+q*3-t*11);
        const along=thrust*(1-Math.exp(-4.6*t)+.29*t)+scallop*(.69+t);
        const bow=width*.048*Math.sin(q+7*t)*t;
        g.add(x-side*along,y-(y+2)*t*t,z+(split*width+v*w*2)*(1+.62*t*t)+scallop*.26+bow,water,2,.71+.45*(centre?rng():spray()),v*2,t);
        if(j&&k) g.index.push(last+k-1,start+k-1,start+k,last+k-1,start+k,last+k);
      }
      last=start;
    }
  }
  const toe=x-side*reach*1.475;
  // Ballistic spray. A shared phase across each droplet keeps the thin
  // streak together, then resets below the foam at the foot of the fall.
  const sprayAt=g.index.length;
  for(let i=0;i<107;i++) {
    const a=spray()*TAU, r=width*(.24+.42*spray());
    const px=toe+.6*r*Math.cos(a),pz=z+r*Math.sin(a);
    const phase=spray(),e=.064+spray()*.17;
    const vx=.19*Math.cos(a)-side*.46;
    const b=g.add(px-e,-.17,pz,water,6,1,phase,vx);
    g.add(px+e,-.14,pz+e,water,6,1,phase,vx);
    g.add(px,.17+e,pz,water,6,1,phase,vx);
    g.index.push(b,b+1,b+2);
  }
  for(let j=0;j<3;j++){
    for(let k=0;k<32;k++) {
      const pt=(n,d)=>{
        const a=TAU*n/32, r=width*(.68+j*.22+.093*Math.sin(a*5+j)+.072*Math.sin(a*9)+d);
        return [toe-.43*side*r*Math.cos(a),.36+.28*Math.cos(7*a+j),z+r*Math.sin(a)];
      };
      if(Math.cos(k*.72+j)>.61)continue;
      g.quad(pt(k,0),pt(k+1,0),pt(k+1,.077),pt(k,.12),water,6);
    }
  }
  g.nearOnly(sprayAt);
  for(let i=0;i<19;i++) {
    const u=i*2.4, spread=.12+.57*rng(), swell=width*.19*(.55+.67*rng());
    g.put('bush',toe+Math.sin(u)*spread*width*.66,.18,z+Math.cos(u)*spread*width*1.33,
      swell*1.66,swell*(.58+.92*rng()),swell*1.94,water,6,.25,u);
  }
}

// Partly drowned shelves. Each terrace grows into the bank and stops just
// at the waterline. Never advance the generator used to place colliders.
export function riverShelf(g,x,z,r,side,seed) {
  const rng=scatter(seed), px=x-side*r*.79, pz=z+r*(seed%2?.56:-.56);
  const bed=C(0x3b453a), basalt=C(0x283238), moss=C(0x547630);
  const w=r*.28;
  g.put('boulder',px,.48,pz,w*1.22,5.6,w*1.51,bed,0,.09,0,-side*.19);
  meadow(g,rng,px,4.58,pz,w,22,1,false);
  // Debris sorted along the wet edge, with bright moss on the upper faces.
  for(let i=0;i<13;i++) {
    const a=-1.42+i*.237, c=Math.cos(a),s=Math.sin(a);
    const width=(.1+.28*rng())*w;
    const bx=px-side*c*w*(.75+.38*rng()), bz=pz+1.32*s*w;
    const height=width*(.34+.73*rng());
    g.put('boulder',bx,.24,bz,width*1.3,height,width,basalt,0,.21,a,.13);
    if(i%3)g.put('bush',bx,height*.66,bz,width,.39*height,width,moss,1,.16,a);
  }
  const base=g.index.length;
  for(let i=0;i<6;i++){
    const a=i*1.047, tx=px-.7*side*w*Math.cos(a),tz=pz+.79*w*Math.sin(a);
    const length=1.87+3.7*rng();
    // A pleated fan of banana leaves. The outer ribs bend down past
    // their highest point while the central leaves remain upright.
    const frond=C(0x185339).lerp(C(0x9ec532),rng()*.71);
    for(let j=0;j<8;j++) {
      const u=j*2.4,dx=Math.cos(u),dz=Math.sin(u);
      const n=g.kind.length, spread=length*(.44+.72*rng());
      for(let k=0;k<=5;k++){
        const t=k/5,m=Math.sin(t*Math.PI);
        for(const q of [-1,0,1]){
          const h=length*t*(2.2-t*(.75+1.15*j/8));
          const reach=t*spread;
          const rib=q*(.12*length*m+.01);
          g.add(tx+dx*reach-dz*rib,4+h+.18*m*(1-Math.abs(q)),tz+dz*reach+dx*rib,frond,1,
            (.5+.58*t+.29*m)*(1+.18*q));
        }
        if(k)for(let d=0;d<2;d++){
          const b=n+(k-1)*3+d;
          g.index.push(b,b+1,b+4,b,b+4,b+3);
        }
      }
    }
  }
  g.nearOnly(base);
}
