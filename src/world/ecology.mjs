import { flower, frond, ivyLeaf, soilPoint, sward } from './botany.mjs';
import { breakers, trailingPlants } from './flow.mjs';
import { Color } from 'three';
import { deposit } from './landforms.mjs';

const TAU = Math.PI * 2;
const C = hex => new Color(hex);
const bark = C(0x513427), stem = C(0x396337);
const grass = [0x829f43, 0x537c3b, 0x336243, 0xc2b666].map(C);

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
  const trunk=dy>r*12, n=trunk?9:5, rows=trunk?5:2;
  const norm=Math.hypot(dx,dy,dz);
  const phase=.38*x-.67*z;
  for(let j=0;j<=rows;j++) {
    const t=j/rows, bow=Math.sin(t*Math.PI);
    const u=x+t*dx+bow*(trunk?.82*r*Math.sin(phase):dx*.16);
    const v=y+t*dy-bow*(trunk?0:dy*.18);
    const w=z+t*dz+bow*r*Math.cos(phase);
    for(let k=0;k<n;k++){
      const a=k*TAU/n+.24*t+phase, flare=1+.44*(1-t)**5;
      const size=r*(1-t*.69)*flare*(.94+.13*Math.cos(k*2.1+z));
      const ax=size*Math.cos(a),az=size*Math.sin(a);
      g.add(u+ax,v-(dx*ax+dz*az)/norm,w+az,colour,1,
        .58+.35*t+.21*Math.sin(5*a)+.12*Math.sin(a),-9,t);
    }
    if(j)join(g,start+(j-1)*n,start+j*n,n);
  }
}

// A broken crown with dark leaf undersides and a rough sunlit outer envelope.
// The two rings share vertices so moving the leaves cannot split the crown.
function crown(g,rng,x,y,z,w,h,colour,conifer) {
  const lobe=Math.sin(.32*x+.27*z);
  colour=colour.clone().lerp(C(conifer?0x0f3437:0x114838),.19+.16*lobe);
  w*=conifer?.76:.77;h*=conifer?.88:.96;
  // Rotate each whorl independently. The tree seed still consumes
  // exactly the original number of samples, even on the distant LOD.
  const turn=x*.94+y*1.71-z*.73;
  const count=conifer?11:8, species=conifer?1:0;
  const stem=g.add(x,y-h*.78,z,colour,1,.34,-11,species);
  const first=stem+1;
  for (let j=0;j<2;j++) for(let k=0;k<count;k++) {
    const a=turn+(k+.42*j)*TAU/count;
    const ruffle=1+.16*Math.sin(3*a+y)+.094*Math.cos(5*a+x);
    const dr=w*ruffle*(.72+.5*rng())*(j ? conifer?.43:.78 : 1);
    const drop=conifer && k%2 ? .46:.09*Math.sin(a*3+turn);
    g.add(x+dr*Math.cos(a),y+h*(j*.88-.43+rng()*.4-drop),z+dr*Math.sin(a),
      colour,1,(.52+j*.52)*(.67+.48*rng()),-11,species);
  }
  join(g,first,first+count,count);
  const peak=g.add(x+.16*w*lobe,y+h*(conifer?1.55:1),z,colour,1,1.3,-11,species);
  for(let k=0;k<count;k++) {
    const j=(k+1)%count;
    g.index.push(stem,first+k,first+j,peak,first+count+j,first+count+k);
    if(k%2===0) {
      // A thin shell of lit branch fans reaches beyond the darker heart.
      // Keep one random draw per fork to preserve the terrain sequence.
      const a=turn+(k+.41)*TAU/count, dx=Math.cos(a),dz=Math.sin(a);
      const span=w*(.87+.35*rng())*(conifer?1.61:1.41);
      const width=w*(conifer?.53:.71);
      const layer=conifer?3:0;
      const lift=h*(conifer?-.61:.44+.47*Math.sin(a));
      const start=g.kind.length;
      for(let t=0;t<=2;t++){
        const f=t*.5;
        const run=span*(.29+.84*f), sideways=.29*w*f*Math.sin(a*3);
        const rise=h*(.06+.41*Math.sin(2.95*f))+lift*f;
        for(const side of [-1,1]){
          const cross=side*width*(1-.24*f)+sideways;
          g.add(x+dx*run-dz*cross,y+rise+cross*.48*Math.sin(a+turn),z+dz*run+dx*cross,
            colour,1,.51+.76*f+.13*Math.sin(3.7*a+side),layer+side,f);
        }
        if(t){
          const i=start+2*t;
          g.index.push(i-2,i-1,i,i,i-1,i+1);
        }
      }
    }
  }
}

// Small, forked terminal branches. Rings are perpendicular to the twig,
// including shallow branches where horizontal slices would flatten it.
function twig(g,x,y,z,dx,dy,dz,r,paint) {
  const horizontal=Math.hypot(dx,dz),length=Math.hypot(horizontal,dy);
  if(!length)return;
  const ax=horizontal?-dz/horizontal:1,az=horizontal?dx/horizontal:0;
  const bx=-az*dy/length,by=horizontal/length,bz=ax*dy/length;
  const n=g.kind.length;
  for(let i=0;i<3;i++) {
    const u=TAU*i/3, a=Math.cos(u),b=Math.sin(u);
    for(let j=0;j<2;j++) {
      const w=r*(1-j*.71);
      g.add(x+dx*j+w*(ax*a+bx*b),y+dy*j+w*by*b,z+dz*j+w*(az*a+bz*b),paint,1,.61+.41*j,-9,j);
    }
  }
  for(let i=0;i<3;i++){
    const a=n+i*2,b=n+((i+1)%3)*2;
    g.index.push(a,b,b+1,a,b+1,a+1);
  }
}

function leafSprays(g,x,y,z,lean,h,pine,colour,rand) {
  const tip=C(pine?0x6aa872:0x88b64b), twigPaint=C(0x684a2d);
  const levels=pine?8:7;
  for(let j=0;j<levels;j++){
    const t=j/levels,a=z+j*2.4, dx=Math.cos(a),dz=Math.sin(a);
    const cy=pine?.34+.65*t:.44+.192*t;
    const px=x+lean*Math.min(1,cy/(pine?.94:.62)),py=y+h*cy;
    const span=h*(pine?.265-.21*t:.32+.063*rand());
    const lift=h*(pine?-.083:.23+.089*rand());
    twig(g,px,py,z,span*dx,lift,span*dz,h*.015,twigPaint);
    for(const sign of [-1,1]) {
      const start=sign>0?.7:.87;
      const bx=px+start*dx*span, by=py+start*lift, bz=z+start*dz*span;
      const angle=a+sign*(.38+.69*rand()),u=Math.cos(angle),v=Math.sin(angle);
      const length=pine?span*.55:h*(.13+.08*rand());
      const rise=length*(pine?-.18:.19+.45*rand());
      twig(g,bx,by,bz,u*length,rise,v*length,h*.0079,twigPaint);
      const spray=g.kind.length;
      for(const [cross,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
        const d=length*1.4*t,w=cross*length*.71;
        g.add(bx+u*d-v*w,by+rise*t*1.2+w*.44,bz+v*d+u*w,colour,1,
          .65+.31*t,cross+(pine?3:0),t);
      }
      g.index.push(spray,spray+1,spray+2,spray,spray+2,spray+3);
      for(let k=1;k<=6;k++){
        // Alternate leaf pairs around the branch. The crease down each
        // blade splits its specular highlight as the viewing angle changes.
        const q=k/6,f=k%2?-1:1;
        const cx=bx+length*q*u,cy=by+rise*q,cz=bz+length*q*v;
        const d=a+f*(.58+rand())+.44*sign,c=Math.cos(d),s=Math.sin(d);
        const l=h*(pine?.048:.066)*(.56+.74*rand()),w=l*(pine?.16:.29);
        const drop=l*(pine?-.62:rand()-.38),first=g.kind.length;
        const col=k===6?tip:colour;
        g.add(cx,cy,cz,colour,1,.72,-4,0);
        g.add(cx+.53*l*c-w*s,cy+.51*drop,cz+.53*l*s+w*c,col,1,.89,-3,.5);
        g.add(cx+l*c,cy+drop,cz+l*s,col,1,1.34,-4,1);
        g.add(cx+.53*l*c+w*s,cy+.51*drop,cz+.53*l*s-w*c,col,1,1.02,-5,.5);
        g.add(cx+.53*l*c,cy+.51*drop+.48*w,cz+.53*l*s,col,1,1.21,-4,.5);
        for(let m=0;m<4;m++)g.index.push(first+m,first+4,first+(m+1)%4);
      }
    }
  }
}

// Root the small plants on the sampled triangles of the meadow, following
// the actual irregular profile even where an overhang folds down a cliff.
function undergrowth(g,start,count,pole,r,rand) {
  const cushion=C(0x4f7a26), velvet=C(0x98b538), reed=C(0xb19645), seed=C(0xe5c573);
  const xyz=g.xyz;
  for(let j=0;j<64;j++){
    const k=Math.floor(rand()*count);
    const p=start+2*count+k,b=start+2*count+(k+1)%count;
    const outer=j%3===0;
    const c=outer?p-count:pole;
    const u=rand(),v=(1-u)*rand();
    const sample=d=>xyz[3*p+d]*u+xyz[3*b+d]*v+xyz[3*c+d]*(1-u-v);
    const x=sample(0),y=sample(1)-.08,z=sample(2);
    // Each rooted fan has a different tangent. Its base stays inside the sod.
    for(let pair=0;pair<2;pair++){
      const n=g.kind.length, a=j*2.4+pair*1.57;
      const w=r*.115,ht=.46+w*(.44+.21*rand());
      for(const [f,t] of [[-1,0],[1,0],[1,1],[-1,1]])
        g.add(x+Math.cos(a)*w*f+.23*t,y-.32+ht*t,z+Math.sin(a)*w*f,
          grass[(j+pair)%4],1,.42+.71*t,6+f,t);
      g.index.push(n,n+1,n+2,n,n+2,n+3);
    }
    if(j>=32)continue;
    if(outer){
      const w=r*(.042+.092*rand());
      const n=g.add(x,y+.42*w,z,velvet,1,1.18,-7);
      for(let i=0;i<9;i++){
        const a=TAU*i/9, radial=w*(.65+.69*rand());
        g.add(x+radial*Math.cos(a),y+w*(.43*rand()-.31),z+radial*Math.sin(a),
          cushion,1,.56+.48*rand(),-7,1);
        g.index.push(n,n+1+i,n+1+(i+1)%9);
      }
      continue;
    }
    const h=(1.05+2.14*rand())*Math.min(1,r/12);
    const dx=.34*h,dz=h*(rand()-.5)*.42;
    twig(g,x,y,z,dx,h,dz,.061*h,reed);
    const first=g.kind.length;
    for(let k=0;k<9;k++){
      const a=k*2.4+j, len=h*(k<4?.52:.19)*(1-.4*k/9);
      const c=Math.cos(a),s=Math.sin(a),t=k<4?.14+.103*k:.68+.065*(k-4);
      const px=x+dx*t,py=y+h*t,pz=z+dz*t;
      const w=len*(k<4?.17:.31),col=k<4?grass[j%4]:seed;
      g.add(px,py,pz,col,1,.63);
      g.add(px+c*len*.55-s*w,py+len*.66,pz+s*len*.55+c*w,col,1,.95);
      g.add(px+c*len,py+len*(k<4?.4:1.33),pz+s*len,col,1,1.32);
      g.add(px+c*len*.55+s*w,py+len*.69,pz+s*len*.55-c*w,col,1,1.2);
      const f=first+k*4;
      g.index.push(f,f+1,f+2,f,f+2,f+3);
    }
  }
}

export function tree(g, rng, x,y,z, h, wave) {
  const first=g.kind.length;
  const pine = wave===6 || (wave!==22 && rng() < (wave===4?.43:.21));
  const coast=wave<=3, wet=wave===22;
  const lean=(rng()-.5)*h*(pine?.086:.23)+(coast?h*(pine?.055:.153):0);
  const exposure=.5+.5*Math.sin(x*.77+z*.43);
  const foliage=C(pine?0x133b39:wet?0x095137:0x205130)
    .lerp(C(pine?0x4e8b68:wet?0x7ca940:coast?0x95aa53:0x7c993e),rng()*(pine?.47:.57));
  const stemH=h*(pine?.94:.62);
  branch(g,x,y-1.8,z,lean,stemH+1.8,0,h*.044);
  const count=pine ? 5:4;
  for(let j=0;j<count;j++) {
    const t=j/count, a=j*2.4+z;
    if(pine) {
      crown(g,rng,x+lean*(.35+t*.67),y+h*(.33+.72*t),z,h*(.245-.18*t),h*.146,foliage,true);
    } else {
      const extent=h*(.182+.09*rng())*(wet?1.17:1);
      const dx=Math.cos(a)*extent+(coast?h*.094:0), dz=Math.sin(a)*extent;
      const fork=h*(.34+.18*t);
      const cx=x+lean*fork/stemH;
      branch(g,cx,y+fork,z,dx,h*.28,dz,h*.027);
      crown(g,rng,cx+dx,y+fork+.28*h,z+dz,h*(.22+.059*exposure),
        h*(.14+.12*rng())*(coast?.73:1),foliage,false);
    }
    foliage.lerp(C(0x8fb34e),.043);
  }
  if(!pine)crown(g,rng,x+lean+(coast?.071*h:0),y+(.79+.12*exposure)*h,z,h*.265,h*(coast?.157:.22),foliage,false);
  // Silhouette break-up on large foreground trees. Keep the surrounding
  // terrain stream stable by deriving these sprays from the tree itself.
  if(h>9) {
    // Sprays grow out from the canopy. The two local coordinates give
    // each cluster a feathery edge without a separate draw or billboard.
    const detail=g.index.length;
    woodland(g,x,y,z,h,lean,pine,foliage);
    const cluster=scatter((x*3093+z*79+h*39)|0);
    const count=pine?41:55;
    const fresh=C(pine?0x6ba67d:wet?0x99bd58:0xb0bc56), sprayTone=foliage.clone();
    for(let i=0;i<count;i++){
      const u=i*2.39996+z, t=i/count;
      const r=pine?.25*(1-.77*t):.28*(1-.47*t*t);
      const a=Math.cos(u),b=Math.sin(u);
      const y0=pine?.36+.69*t:.48+.43*t+.09*cluster();
      const mid=x+lean*Math.min(1,y0*h/stemH)+(coast&&!pine?h*.067:0);
      const w=(pine?.36*(1-.64*t):.28)*(.57+.62*cluster());
      const y1=y0+(pine?-.119-.023*Math.sin(u):.21*t-.099)+.106*cluster();
      sprayTone.copy(foliage).lerp(fresh,.035+.26*t*t+.12*Math.sin(u*1.4)**2);
      for(const [across,v] of [[-1,0],[1,0],[.69,1],[-.69,1]]) {
        const dist=h*r*(.49+1.28*v);
        const delta=h*w*across*.54;
        g.add(mid+a*dist-b*delta,y+h*(y1*v+(1-v)*y0+.08*across*Math.sin(i)),
          z+b*dist+a*delta,sprayTone,1,.43+.58*v+.35*t,across+(pine?3:0),v);
      }
      const f=g.kind.length-4;
      g.index.push(f,f+1,f+2,f,f+2,f+3);
    }
    for(let j=0;j<4;j++){
      const a=j*2.39;
      twig(g,x+lean*.23,y+h*.19,z,h*.118*Math.cos(a),-.246*h,h*.118*Math.sin(a),.029*h,bark);
    }
    leafSprays(g,x,y,z,lean,h,pine,foliage,cluster);
    // A second fork at the edge of each crown breaks the radial silhouette.
    // Light falls on the ends of living branches, with darker deadwood below.
    for(let j=0;j<(pine?7:9);j++){
      const t=j/9, angle=2.4*j+x*.27;
      const dx=Math.cos(angle), dz=Math.sin(angle);
      const start=h*(pine?.31+.57*t:.37+.21*t);
      const length=h*(pine?.26-.12*t:.21+.119*cluster());
      const px=x+lean*start/stemH;
      const lift=h*(pine?-.061:.14+.19*t);
      twig(g,px,y+start,z,length*dx,lift,length*dz,h*.011,bark);
      for(const side of [-1,1]){
        const a=angle+side*(.39+cluster()*.68),u=Math.cos(a),v=Math.sin(a);
        const bx=px+length*dx,by=y+start+lift,bz=z+length*dz;
        const w=h*(.052+.044*cluster());
        twig(g,bx,by,bz,w*u,w*.37,w*v,h*.0048,bark);
        const bud=foliage.clone().lerp(C(pine?0x60896d:0xa2b445),.07+t*.24);
        for(let q=0;q<2;q++) {
          const f=g.kind.length;
          for(const [s,k] of [[-1,0],[1,0],[.53,1],[-.53,1]]){
            const d=(k*1.79+.03)*w, r=w*s*.88;
            g.add(bx+d*u-r*v,by+d*(q?.77:-.27)+s*.29*w,bz+d*v+r*u,bud,1,
              .61+.47*k,s+(pine?3:0),k);
          }
          g.index.push(f,f+1,f+2,f+2,f+3,f);
        }
      }
    }
    // Fans tilt in the vertical plane as well, hiding the seam between the
    // solid inner crown and translucent gaps along its sunlit silhouette.
    for(let i=0;i<28;i++){
      const a=i*2.4+x,t=i/33,dx=Math.cos(a),dz=Math.sin(a);
      const r=h*(pine?.18*(1-.71*t):.26-.11*t*t);
      const y0=y+h*(pine?.34+.57*t:.49+.34*t);
      const size=h*(pine?.23-.11*t:.19+.06*cluster());
      const n=g.kind.length;
      for(const [s,v] of [[-1,0],[1,0],[1,1],[-1,1]]) {
        const d=r+size*v*.72,side=s*size*.67;
        g.add(x+lean*(.55+t*.45)+d*dx-dz*side,y0+v*size*(pine?-.53:t<.44?-.46:.81),
          z+d*dz+dx*side,foliage,1,.65+.57*v+.11*t,s+(pine?3:0),v);
      }
      g.index.push(n,n+1,n+2,n,n+2,n+3);
    }
    g.nearOnly(detail);
  }
  // All branch tips share the trunk's wind phase, including the separate
  // close-up triangles. Ground cover and roots have zero bend.
  (g.trees??=[]).push({first,last:g.kind.length,x,y,z,h,pine});
}

// Root on a solid hummock rather than the tangent plane of the sloping cliff.
// The grass positions use the same radial footprint and dome height.
export function meadow(g,rng,x,y,z,r,wave,trees,detailed=true) {
  const bed=C(wave===22?0x335b29:0x516e30);
  const h=Math.min(4.5,r*.26);
  const start=g.kind.length, n=20;
  for(const [level,width] of [[-1.9,.81],[-.12,1],[.77,.69]]) {
    for(let j=0;j<n;j++){
      const a=j*TAU/n, d=r*width*(.91+.17*rng());
      g.add(x+d*Math.cos(a),y+level*h+rng()*.7,z+d*Math.sin(a),bed,0,.81+.37*level+.22*rng(),-13,level<-1?1:level<0?.19:0);
    }
  }
  join(g,start,start+n,n);
  join(g,start+n,start+2*n,n);
  const pole=g.add(x,y+h,z,bed,0,1.17,-13);
  for(let j=0;j<n;j++)g.index.push(start+2*n+j,pole,start+2*n+(j+1)%n);
  const offset=TAU*rng();
  const wet=wave===22;
  const sun=scatter((x*923+y*51+z*711)|0);
  for(let j=0;j<trees;j++){
    const a=j*2.4+offset, d=j===0?.06:.29+.27*rng();
    const [tx,ty,tz]=soilPoint(g,start,n,a,d/.69);
    const height=Math.min(r*1.72,28)*(.57+.59*rng());
    tree(g,rng,tx,ty-.38,tz,height,wave);
    // Contact shade baked into the ground follows the individual stems,
    // and is retained even when the meadow switches to distant detail.
    for(let k=start+n;k<=pole;k++){
      const dx=g.xyz[k*3]-tx,dz=g.xyz[k*3+2]-tz;
      const falloff=Math.max(0,1-(dx*dx+dz*dz)/(.34*height*height));
      const dark=1-.48*falloff;
      for(let c=0;c<3;c++)g.rgb[k*3+c]*=dark;
    }
  }
  sward(g,start,n,r,offset,sun,wet,detailed);
  const bladesAt=g.index.length;
  if (detailed && trees && r>=9 && y>5)
    trailingPlants(g,x,y,z,r,scatter((x*319+y*53+z*47)|0));
  if(detailed)meadowEdge(g,start,n,x,y,z,r,wave);
  // Grow fiddleheads from barycentric coordinates on the grass roof.
  // These add no collision volumes and do not alter placement of later trees.
  const fern=scatter((x*771+z*32-y*134)|0);
  for(let j=0;j<(detailed?14:6);j++){
    const i=(j*7)%n,p=start+2*n+i,q=start+2*n+(i+1)%n;
    const u=.23+.74*fern(),v=fern();
    const at=k=>(1-u)*g.xyz[pole*3+k]+u*((1-v)*g.xyz[p*3+k]+v*g.xyz[q*3+k]);
    const a=j*2.4+z,px=at(0),py=at(1)-.08,pz=at(2);
    for(let k=0;k<6;k++){
      const axis=a+k*2.399,dx=Math.cos(axis),dz=Math.sin(axis);
      const f=g.kind.length, len=Math.min(r*.28,1.54+fern()*2.51);
      if(k%3!==0){
        frond(g,px,py,pz,axis,len*(wet?1.26:1),1.03-.136*k,grass[(j+k)%3]);
        continue;
      }
      for(let m=0;m<=4;m++) {
        const t=m/4, l=len*t*.82;
        const rise=len*t*(1.91-(.69+.84*k/6)*t);
        for(const s of [-1,0,1]){
          const w=s*len*(.003+.114*Math.sin(t*Math.PI));
          g.add(px+l*dx-w*dz,py+rise-.49*Math.abs(w),pz+l*dz+w*dx,
            grass[(j+k)%4],1,(.41+.59*t)*(s===0?1.24:.92),s-4,t);
        }
        if(m)for(let c=0;c<2;c++){
          const b=f+(m-1)*3+c;
          g.index.push(b,b+1,b+4,b,b+4,b+3);
        }
      }
    }
  }
  for(let i=0;i<(detailed?32:7);i++){
    const a=i*2.4, d=Math.sqrt(rng())*.88;
    const [px,ground,pz]=soilPoint(g,start,n,a,d<.69?d/.69:1+(d-.69)/.31);
    const py=ground-.08;
    const blade=(.9+2.4*rng())*(wave===22?1.54:1);
    for(let k=0;k<5;k++){
      const u=a+k*2.4, dx=Math.cos(u), dz=Math.sin(u);
      const base=g.add(px-dz*.103,py,pz+dx*.103,stem,1,.6,-2,0);
      g.add(px+dz*.103,py,pz-dx*.103,stem,1,.6,-2,0);
      g.add(px+dx*blade*.6,py+blade*(.81+.6*rng()),pz+dz*blade*.6,grass[i%4],1,1.17,-2,1);
      g.index.push(base,base+1,base+2);
    }
  }
  if(!detailed){g.nearOnly(bladesAt);return;}
  // Wind-bent tufts and flowering seed heads share one rooted fan.
  const blades=scatter(Math.trunc(379*x+317*y+71*z));
  for(let j=0;j<Math.min(64,12+2*r);j++) {
    const a=j*2.39996+offset,t=.13+.78*Math.sqrt(blades());
    const [bx,grade,bz]=soilPoint(g,start,n,a,t<.69?t/.69:1+(t-.69)/.31);
    const by=grade-.06;
    const len=.98+1.92*blades();
    for(let k=0;k<3;k++) {
      const u=a+k*2.1,w=.17+.23*blades();
      const c=Math.cos(u),s=Math.sin(u);
      const first=g.kind.length;
      for(let m=0;m<=2;m++){
        const v=m*.5,reach=len*v*(.19+.38*v);
        for(const sign of [-1,1]) {
          const width=sign*w*(1-.94*v);
          g.add(bx+c*reach-s*width+.32*v*v,by+len*v*(1.35-.51*v),bz+s*reach+c*width,
            m?grass[j%4]:stem,1,.48+.61*v,-2,v);
        }
      }
      for(let f=first;f<first+4;f+=2)g.index.push(f,f+1,f+2,f+2,f+1,f+3);
    }
    if(j%5===0){
      const tone=(j+wave)%4;
      for(let k=0;k<3;k++){
        const [fx,fy,fz]=soilPoint(g,start,n,a+.062*k,Math.min(1.91,t*1.92+.071*k));
        flower(g,fx,fy-.07,fz,len*(.91+.47*sun()),a+k*2.4,tone);
      }
    }
  }
  undergrowth(g,start,n,pole,r,blades);
  // The narrow roots and ivy tips fall below a pixel before the outer
  // fringe of the sward. Keep them in the same close-up run as the herbs.
  for(let j=0;j<11;j++) {
    const a=j*2.4+offset, c=Math.cos(a),s=Math.sin(a);
    const length=Math.min((.31+rng()**2)*r,Math.max(2,y+1));
    let [px,py,pz]=soilPoint(g,start,n,a,1.77);
    const rootX=px,rootZ=pz,rootY=py;
    let previous;
    for(let k=0;k<=6;k++){
      const t=k/6, reach=r*.145*Math.sin(t*2.19),curl=.52*Math.sin(9*t+j)*t;
      px=rootX+c*reach-s*curl;
      py=rootY-t*length;
      pz=rootZ+s*reach+c*curl;
      const w=.14*(1-.67*t);
      const node=g.add(px-s*w,py,pz+c*w,stem,1,.56,-2,t);
      g.add(px+s*w,py,pz-c*w,stem,1,.68,-2,t);
      if(k){
        g.index.push(previous,previous+1,node,node,previous+1,node+1);
        const sign=k%2?1:-1,span=Math.min(1.28,.09*r)*(1.25-.67*t);
        const u=a+sign*.93,dx=span*Math.cos(u),dz=span*Math.sin(u);
        ivyLeaf(g,px,py,pz,dx,dz,t,grass[j%3]);
      }
      previous=node;
    }
  }
  g.nearOnly(bladesAt);
}

// Streamlines accelerate from the lip, widening and separating into tongues.
// The first row is buried in the rock and the last penetrates the river.
export function cataract(g,rng,x,y,z,side,width,reach) {
  const water=C(0xb6faff);
  const spray=scatter(Math.floor(z*281+y*11+x*251));
  // Alternate free-falling veils with a second drop over a projecting
  // ledge. Both flights use elapsed fall time, so the water accelerates
  // again after it spreads across the pool. Keep the original footprint.
  const tier=y>37 && reach>10 && Math.sin(x*.083+z*.17+y*.131)>.0;
  const lip=.56+.046*Math.sin(.75*x);
  const height=y-(y+2)*lip*lip;
  const contact=reach*1.02;
  // Keep the main jet and its foam apron inside the bank's original
  // footprint. Both paths must land at the same range, even with a ledge.
  const mainJet=1.21, landing=1.475/mainJet;
  const driftAtLip=landing-(1-Math.exp(-4.6));
  const ledgeEase=1/(1-Math.exp(-4));
  const drop=t=>!tier||t<lip?t*t:lip*lip+(1-lip*lip)*((t-lip)/(1-lip))**2;
  function course(t,run){
    if(!tier)return run*(1-Math.exp(-4.6*t)+driftAtLip*t);
    if(t<lip){
      const u=t/lip;
      return contact*(1-Math.exp(-4*u))*ledgeEase+.4*(run-reach*1.2)*Math.sin(u*Math.PI);
    }
    const u=(t-lip)/(1-lip);
    return contact+(run*landing-contact)*(1-Math.exp(-4*u))*ledgeEase;
  }
  if(tier){
    deposit(g,'MossShelf','river',x-side*reach*.47,height-width*.088,z,
      width*.96,width*.68,reach*.71,-side*Math.PI/2);
    (g.vapour??=[]).push([x-side*contact,height+1,z,width*.64,width*.33,0]);
  }
  for(let q=0;q<7;q++){
    const centre=q<4, split=centre?(q-1.5)*.235:(q%2?1:-1)*(.41+.19*spray());
    const w=width*(centre?.14+.121*rng():.014+.061*spray());
    const thrust=reach*(centre?1.16+.12*rng():1.18+.16*spray());
    const fan=split*width*(.27+.6*spray()),drift=.38+.64*spray();
    let last;
    for(let j=0;j<=22;j++){
      // Put a complete row at the intermediate shelf on a two-stage
      // fall so its surface never bridges the corner in mid-air.
      const t=tier?(j<=12?lip*j/12:lip+(1-lip)*(j-12)/10):j/22;
      const start=g.kind.length;
      for(let k=0;k<=5;k++){
        const v=k/5-.5;
        const scallop=.52*Math.sin(v*10+q*9+t*8)+.28*Math.sin(v*24+q*3-t*11);
        const billow=Math.sin(16*t+q*.83+v*3.2)*.42+Math.sin(29*t+q)*.15;
        const along=course(t,thrust)+scallop*(.69+t)+billow*t;
        const apron=tier?Math.exp(-(((t-lip)/.085)**2)):0;
        const finger=.81+.17*Math.cos(6.4*v+t*2.1+q);
        const fork=fan*t*t*(1.13-.4*t)+.82*drift*Math.sin(t*5.1+q)*t;
        const bow=width*.072*Math.sin(q+7*t)*t+width*.036*t*t*Math.sin(q*3.+v*13.);
        const braid=Math.sin(t*7+v*6.2+q)*1.3*t*t;
        g.add(x-side*(along+braid),y-(y+2)*drop(t),z+split*width*(1+.34*apron)+v*w*(1.91+.94*t*t+.48*apron)*finger+fork+scallop*.26+bow,water,2,.71+.45*(centre?rng():spray()),v*2,t);
        if(j&&k) g.index.push(last+k-1,start+k-1,start+k,last+k-1,start+k,last+k);
      }
      last=start;
    }
  }
  // Faster ribbons draw apart at the lip and bend away from the bank.
  // Their origins and the whitewater below use the same fall footprint.
  const toe=x-side*course(1,reach*mainJet);
  (g.vapour??=[]).push([toe,2,z,width*.98,Math.min(23,width*.73),0]);
  // Ballistic spray. A shared phase across each droplet keeps the thin
  // streak together, then resets below the foam at the foot of the fall.
  const sprayAt=g.index.length;
  breakers(g,toe,z,side,width,Math.abs(Math.sin(x+z))*.99);
  if(tier){
    for(let j=0;j<53;j++){
      const first=g.kind.length,X=x-side*(contact+width*.076*Math.sin(j*4.7));
      const Z=z+width*.65*Math.sin(j*1.3);
      const phase=j/53;
      for(const [u,v] of [[-.12,0],[.17,0],[.09,.56]])
        g.add(X+u,height+.16+v,Z+u,water,6,1,phase,-side*.21);
      g.index.push(first,first+1,first+2);
    }
  }
  // Secondary streams separate below the lip, widening into visible fans.
  for(let q=0;q<6;q++){
    const lane=(q-2.5)*.137, at=.14+.055*(q%3),push=reach*(1.12+.078*Math.sin(q*3.61));
    const f=g.kind.length;
    for(let k=0;k<=16;k++){
      const t=at+(1-at)*k/16, fall=(t-at)/(1-at);
      const d=course(t,push)+reach*.21*fall;
      const spread=lane*width*(1.+1.17*fall);
      for(const s of [-1,1])g.add(x-d*side,y-(y+1)*drop(t),
        z+spread+width*s*(.019+.074*fall*fall)+fall*Math.sin(q+t*6.5),water,2,1.17,s,t);
      const b=f+k*2;
      if(k)g.index.push(b-2,b-1,b,b,b-1,b+1);
    }
  }
  // Narrow offshoots peel away from the water sheet and break up at
  // different heights. Half-width decreases as the falling water accelerates.
  for(let j=0;j<13;j++) {
    const push=reach*(1.29+.13*spray()), lane=width*(spray()-.5);
    const end=.71+.29*spray(),phase=TAU*spray(), start=g.kind.length;
    for(let i=0;i<=14;i++) {
      const t=i*end/14;
      const run=course(t,push)+.91*t*Math.cos(13*t+phase);
      const cross=lane*(1+.82*t*t)+t*1.84*Math.sin(11*t+phase);
      for(const f of [-1,1])
        g.add(x-side*run,y-(y+2)*drop(t),z+cross+f*width*(.026-.02*t),
          water,2,1.19,f,t);
      if(i) {
        const b=start+2*i;
        g.index.push(b-2,b-1,b,b,b-1,b+1);
      }
    }
  }
  // Foam curls back on itself along the bank. Crossing veils rise from
  // the same toe as the water sheet, and dissolve towards the top.
  for(let i=0;i<14;i++) {
    const h=Math.min(16,width*(.24+.45*spray()));
    const pz=z+width*(i/13-.5)*1.53,px=toe-side*width*(.04+.15*spray());
    const w=width*(.087+.092*spray()),first=g.kind.length;
    for(let j=0;j<=5;j++){
      const t=j/5,lip=.52*h*Math.sin(t*2.4);
      for(const sign of [-1,1]){
        g.add(px-side*(lip+t*2)+.3*sign*w*Math.sin(i),.16+h*t,
          pz+w*sign*(1+.35*t),water,6,1,-4+.88*sign,t);
      }
      if(j) {
        const b=first+2*j;
        g.index.push(b-2,b-1,b+1,b-2,b+1,b);
      }
    }
  }
  // Fan spray out over the same arc as the breaking jet. Suppress
  // large isolated white flecks on the water between the rock toes.
  for(let i=0;i<107;i++) {
    const a=spray()*TAU, r=width*(.24+.42*spray());
    const px=toe+.6*r*Math.cos(a),pz=z+r*Math.sin(a);
    const phase=spray(),e=.051+spray()*.093;
    const vx=.19*Math.cos(a)-side*.46;
    const b=g.add(px-e,-.17,pz,water,6,1,phase,vx);
    g.add(px+e,-.14,pz+e,water,6,1,phase,vx);
    g.add(px,.087+e,pz,water,6,1,phase,vx);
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
  // Ragged breakers rise and curl outwards at the toe. Join every run
  // to the water, keeping the top porous instead of closing a solid dome.
  for(let i=0;i<19;i++) {
    const u=i*2.4, spread=.12+.57*rng(), swell=width*.19*(.55+.67*rng());
    // The flow spreads parallel to the bank, with shorter cross-stream crests.
    const X=toe+Math.sin(u)*spread*width*.48,Z=z+Math.cos(u)*spread*width*1.33;
    const h=swell*(.38+.47*rng());
    const a=Math.cos(u),b=Math.sin(u);
    for(let j=0;j<=8;j++){
      const v=j/4-1,arc=1-v*v,jerk=.75+.23*Math.cos(v*9+i)+.15*Math.cos(v*17);
      const first=g.kind.length;
      for(let k=0;k<=4;k++){
        const t=k/4,angle=t*2.21-.37;
        const r=swell*(.86+.73*arc+.51*Math.sin(angle));
        const along=v*swell*1.6;
        const y=-.34+1.1*h*arc*jerk*(1-Math.cos(angle+.37))*.64;
        g.add(X+.62*(a*r-b*along),y,Z+b*r+a*along,water,6,.99,-2,t);
        if(j&&k){
          const n=first+k;
          g.index.push(n-6,n-5,n,n-6,n,n-1);
        }
      }
    }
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
            (.5+.58*t+.29*m)*(1+.18*q),q-4,t);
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

// Foreground roots and sun-facing sprays grow out of the tree's own frame.
// The aerial roots on broadleafs and needles on firs have different habits.
function woodland(g,x,y,z,h,lean,pine,foliage){
  const rand=scatter(Math.trunc(x*137+z*71+h*901)), leaf=foliage.clone();
  const rootPaint=C(0x644127);
  for(let i=0;i<5;i++){
    const a=i*2.4+z,dx=Math.cos(a),dz=Math.sin(a);
    const d=h*(.11+.09*rand()), butt=h*(.23+.08*rand());
    const x0=x+lean*.35;
    for(const s of [-1,1]){
      const h0=.038*h*s;
      g.quad([x0-dz*h0,y+butt,z+dx*h0],[x0,y+butt,z],
        [x+dx*d,y+.04*h,z+dz*d],[x+dx*d-dz*h0*.7,y-.91,z+dz*d+dx*h0*.7],
        rootPaint,0,s===1?.76:.51);
    }
    twig(g,x+dx*d*.65,y+.097*h,z+dz*d*.65,dx*d,-.18*h,dz*d,h*.014,bark);
  }
  // Thin illuminated sprays on separate forks, with dark lower leaflets
  // and a lighter blade along the fold. No sheet faces the camera.
  for(let i=0;i<12;i++){
    const u=i*2.4+h,dx=Math.cos(u),dz=Math.sin(u),t=(i+.5)/12;
    const height=pine?.31+.63*t:.46+.34*t;
    const reach=h*(pine?.29-.20*t:.24+.14*rand());
    const bx=x+lean*height,by=y+h*height,lift=h*(pine?-.057:.1+.08*rand());
    twig(g,bx,by,z,dx*reach,lift,dz*reach,.007*h,bark);
    leaf.copy(foliage).lerp(C(pine?0x9fc381:0xb9ca59),.13+.22*t+.1*rand());
    for(let j=0;j<4;j++){
      const k=.61+j*.127,s=j%2?-1:1;
      const px=bx+dx*reach*k,py=by+lift*k,pz=z+dz*reach*k;
      const v=u+s*(.5+.41*rand()),l=h*(.05+.045*rand()),w=l*(pine?.27:.41);
      const ax=Math.cos(v),az=Math.sin(v),tip=py+(pine?-.37:rand()*.6-.25)*l;
      const f=g.add(px,py,pz,leaf,1,.43,-4,0);
      g.add(px+.47*ax*l-az*w,py+.12*l,pz+.47*az*l+ax*w,leaf,1,.81,-5,.5);
      g.add(px+.49*ax*l,py+.26*l,pz+.49*az*l,leaf,1,1.29,-4,.5);
      g.add(px+.47*ax*l+az*w,py+.1*l,pz+.47*az*l-ax*w,leaf,1,.62,-3,.5);
      g.add(px+ax*l,tip,pz+az*l,leaf,1,1.28,-4,1);
      g.index.push(f,f+1,f+2,f,f+2,f+3,f+1,f+4,f+2,f+2,f+4,f+3);
    }
  }
}

function meadowEdge(g,start,n,x,y,z,r,wave){
  const rand=scatter((x*521+z*777+y*3)|0);
  const drape=wave===22||wave>=4&&wave<=6;
  const moss=C(0x457622),tip=C(drape?0x96bd41:0xb4b942);
  // Take the true outer rim as a starting point for hanging runners.
  for(let j=0;j<n;j++){
    const root=(start+n+j)*3,px=g.xyz[root],py=g.xyz[root+1],pz=g.xyz[root+2];
    const dx=(px-x)/r,dz=(pz-z)/r;
    const len=Math.min(12,r*(drape?.32:.17))*(.3+.81*rand());
    if(j%3===1)continue;
    let last;
    for(let k=0;k<6;k++){
      const t=k/5,d=Math.sin(t*2.21)*len*.28;
      const tx=px+d*dx,ty=py-len*t,tz=pz+d*dz+.11*t*Math.sin(k+j);
      const w=(1.15-t)*Math.min(1.23,r*.053);
      const stroke=.033+w*.13;
      const node=g.add(tx-dz*stroke,ty,tz+dx*stroke,moss,1,.64,-2,t);
      g.add(tx+dz*stroke,ty,tz-dx*stroke,moss,1,.77,-2,t);
      if(k){
        g.index.push(last,last+1,node,node,last+1,node+1);
        const s=k%2?1:-1;
        ivyLeaf(g,tx,ty,tz,w*(1.28*dx-s*dz),w*(1.28*dz+s*dx),t,k===1?tip:moss,.79+.37*rand());
      }
      last=node;
    }
  }
  // Fine seeded grasses on the sloping outer band, rooted by interpolation.
  for(let j=0;j<47;j++){
    const k=j%n, a=(start+n+k)*3,b=a+n*3;
    const t=.26+rand()*.72;
    const u=k*TAU/n,v=u+rand()*.79;
    const px=g.xyz[a]*(1-t)+g.xyz[b]*t,py=g.xyz[a+1]*(1-t)+g.xyz[b+1]*t-.08,pz=g.xyz[a+2]*(1-t)+g.xyz[b+2]*t;
    for(let s=-1;s<=1;s++){
      const angle=v+.94*s,dx=Math.cos(angle),dz=Math.sin(angle);
      const size=Math.min(r*.25,(1.12+1.8*rand())*(s===0?1.42:1)),w=.052*size;
      const f=g.kind.length;
      for(const [l,p] of [[0,0],[.54,.16],[1,.52]]){
        const width=w*(1.03-l);
        for(const k of [-1,1])g.add(px+dx*size*p+dz*k*width,py+l*size,pz+dz*size*p-dx*k*width,
          s===0?tip:grass[j%3],1,.48+.68*l,-4+k,l);
      }
      g.index.push(f,f+1,f+2,f+1,f+3,f+2,f+2,f+3,f+4,f+3,f+5,f+4);
    }
  }
}

// Shallow surf skirts follow the battered rock toes, never the screen.
// Their channel across the ribbon lets the shader tear the outer edge.
export function skerries(g,x,z,r,side,river){
  const start=g.index.length;
  const rand=scatter(Math.trunc(x*349+z*17)),stone=C(0x475054),foam=C(0x9be3ec);
  const tilt=rand()*5, width=Math.min(r*.21,river?3.3:5.2);
  if(!river)breakers(g,x,z,side,r,.17*tilt,true);
  for(let i=0;i<=35;i++){
    const a=(i/35-.5)*3.65, dx=-side*Math.cos(a),dz=Math.sin(a);
    const rock=1+.075*Math.sin(7*a+tilt)+.045*Math.cos(12*a-tilt)+.058*Math.sin(3*a);
    if(i%4===0){
      const size=width*(.43+.9*rand());
      if(i===8||i===24){
        const bed=river?'river':'foreshore';
        deposit(g,river?'Shingle':'Littoral',bed,x+dx*r*rock,.04,z+dz*r*rock,
          size*1.91,Math.min(3.4,size*1.19),size*1.36,a+tilt);
      }else g.put('boulder',x+dx*r*rock,.14,z+dz*r*rock,size*1.8,size*.72,size,stone,0,.36,a+tilt);
    }
  }
  for(let i=0;i<=45;i++){
    const t=i/45,a=(t-.5)*3.67,dx=-side*Math.cos(a),dz=Math.sin(a);
    const rock=1+.075*Math.sin(7*a+tilt)+.045*Math.cos(12*a-tilt)+.058*Math.sin(3*a);
    for(const v of [0,.5,1]){
      const d=r*rock+width*(-.71+v*(2.65+.57*Math.cos(8*a)));
      g.add(x+dx*d,.33+.26*Math.sin(a*7.9)-v*.19,z+dz*d,foam,9,1,t,v);
    }
    if(i)for(let j=0;j<2;j++){
      const f=g.kind.length-6+j;
      g.index.push(f,f+1,f+4,f,f+4,f+3);
    }
  }
  g.nearOnly(start);
}
