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
  const foliage = C(pine?0x114834:0x185637).lerp(C(wave===22?0x8fbd38:0xadc251),rng()*(pine?.36:.66));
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
    foliage.lerp(C(0xcde061),.066);
  }
  if(!pine) crown(g,rng,x+lean,y+.84*h,z,h*.26,h*.22,foliage,false);
  // Silhouette break-up on large foreground trees. Keep the surrounding
  // terrain stream stable by deriving these sprays from the tree itself.
  if(h>9) {
    const tip=C(pine?0x55814c:0xb7d957);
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
  const bed=C(wave===22?0x538137:0x698e43);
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
  if(!detailed)return;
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
  for(let q=0;q<4;q++){
    const split=(q-1.5)*.235, w=width*(.115+.057*rng());
    const thrust=reach*(.91+.17*rng());
    let last;
    for(let j=0;j<=22;j++){
      const t=j/22, start=g.kind.length;
      for(let k=0;k<=5;k++){
        const v=k/5-.5;
        const scallop=.52*Math.sin(v*10+q*9+t*8)+.28*Math.sin(v*24+q*3-t*11);
        const along=thrust*(1-Math.exp(-4*t)+.32*t)+scallop;
        g.add(x-side*along,y-(y+2)*t*t,z+(split*width+v*w*2)*(1+.46*t*t)+scallop*.26,water,2,.56+.55*rng());
        if(j&&k) g.index.push(last+k-1,start+k-1,start+k,last+k-1,start+k,last+k);
      }
      last=start;
    }
  }
  const toe=x-side*reach*1.31;
  for(let i=0;i<19;i++) {
    const u=i*2.4, spread=.12+.57*rng(), swell=width*.19*(.55+.67*rng());
    g.put('bush',toe+Math.sin(u)*spread*width*.66,.18,z+Math.cos(u)*spread*width*1.33,
      swell*1.38,swell*(.55+.91*rng()),swell*1.6,water,6,.25,u);
  }
}
