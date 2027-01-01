import { skin } from './stone.mjs';
import { Box3, Triangle, Vector3 } from 'three';
import { formation, weathering } from '../world/bedrock.mjs';

const {sin,cos,abs,pow,PI}=Math;
const tau=PI*2;
const cache=new WeakMap();

// A ring always winds up from +lateral. Connect the inner wall first,
// cross the lip, then return over the summit to close the two portals.
// Each position belongs to both the collision surface and the visible mesh.
function shell(spec,base) {
  const vertices=[],index=[],bands=[];
  const {seed,x,z}=spec;
  const space=base==='space',lava=base==='ember';
  const stone=formation(base,seed);
  const n=spec.kind==='dock'?96:spec.axis?56:40;
  const add=(p,light,cover,hot=0)=>vertices.push({p,light,cover,hot});
  function join(a,b){
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      index.push(a+i,a+j,b+i,a+j,b+j,b+i);
    }
  }
  function ring(part,t,make){
    const start=vertices.length;
    bands.push({part,t,start});
    for(let i=0;i<n;i++)make(tau*i/n);
    if(start)join(start-n,start);
  }

  if(spec.kind==='dock'){
    // Use the same 96 facets as the visible navigation rails.
    for(const [radius,z] of spec.section){
      ring('dock',z,a=>add(new Vector3(radius*cos(a),radius*sin(a),z),.68+.21*cos(a*24),0));
    }
    join(vertices.length-n,0);
  }else if(spec.axis){
    const {halfLength:L,width,rise,y,height,shoulder}=spec;
    const point=(u,v,h)=>spec.axis==='x'?new Vector3(x+u,h,z+v):new Vector3(x+v,h,z-u);
    // Erosion near either entrance opens the throat slightly. Keep a
    // broad core straight so a fast return along the same line is safe.
    function station(a,t,f){
      const c=cos(a),s=sin(a),end=abs(t);
      const ribs=cos(7*a+seed+1.6*t)*sin(3*a-t)+.32*cos(16*a+t*3);
      const seams=sin(t*19+seed+2*c)+.61*cos(t*31+1.6*s+seed);
      const lip=1+.13*end**5+.043*ribs+.023*seams;
      const bend=(1-t*t)*sin(3.8*t+seed)*width*.123;
      const boreV=bend+c*width*lip;
      const boreY=y+s*rise*lip+4*sin(t*3+seed);
      const wear=weathering(stone,seed,a,(t+1)*.5);
      const spur=abs(sin(a*4+1.16*t+seed))**2;
      const crown=.53+.46*pow(1-abs(t),.6)+.133*sin(6*t+seed)+.068*seams;
      const spread=(space?.95:.91)+.37*wear+.079*ribs-.19*end**4;
      // Below the shoulders, talus flares towards the waterline. Keep the
      // inner arch clear and give its feet enough mass even from the air.
      const apron=space?1:1+.52*Math.max(0,-s+.13);
      const slope=c*shoulder*spread*apron+(.12*sin(t*4+seed)+.11*sin(3*a))*s*shoulder;
      const scale=space?spread:Math.max(.58,crown+.115*spur+.27*wear);
      const summit=y+s*(s<0?(space?158*scale:y*2+125):(height-y)*scale);
      const lipDepth=9*sin(a*3+seed)+4*ribs;
      const longitudinal=t*(L+lipDepth+sin(PI*f)*(13+4*ribs)-f*(19+12*s+5*spur));
      const ledge=sin(PI*f)*(3.7*seams+2*sin(a*8+29*f));
      const v=boreV+(slope-boreV)*f+c*ledge;
      const h=boreY+(summit-boreY)*f+s*ledge;
      const light=.65+.23*end+.19*f+.13*seams+.12*ribs+.13*wear;
      const cover=f*(.64*s+.25*ribs+.18*cos(t*8+seed)+.24*spur);
      add(point(longitudinal,v,h),light*(.51+.49*Math.max(f,end**3)),cover,
        lava?sin(a*5+seed+2*t+.36*seams):0);
    }
    for(let i=0;i<=28;i++){
      const t=i/14-1;
      ring('wall',t,a=>station(a,t,0));
    }
    for(let i=1;i<10;i++)ring('mouth',i/10,a=>station(a,1,i/10));
    for(let i=0;i<=36;i++){
      const t=1-i/18;
      ring('ridge',t,a=>station(a,t,1));
    }
    for(let i=9;i>0;i--)ring('mouth',-i/10,a=>station(a,-1,i/10));
    join(vertices.length-n,0);
  }else{
    const {w,d,h}=spec;
    // Broken, leaning ridgelines alternate with scree fans. Offset the
    // beds vertically at the flanks to keep the skyline asymmetric.
    for(let j=0;j<27;j++){
      const t=j/27,r=pow(1-t,.74);
      ring('peak',t,a=>{
        const wear=weathering(stone,seed,a,t);
        const tooth=abs(sin(3*a+seed+t*1.47+.32*sin(5*a)));
        const vein=sin(a*9+seed+2.5*t+.64*sin(t*14));
        const ledge=cos(31*t+2.43*sin(a+seed)+.66*vein);
        const relief=r*(1+.64*wear+.13*tooth+.056*vein+.055*ledge);
        const px=x+w*(relief*cos(a)+t*.25*cos(seed));
        const pz=z+d*(relief*sin(a)+t*.23*sin(seed));
        const py=-12+(h+12)*t+(h*.121*tooth+9*vein+4*ledge)*t*(1-t)*3;
        add(new Vector3(px,py,pz),.68+.21*t+.18*tooth+.22*wear+.09*ledge,
          .67-.39*t+.23*ledge+.18*vein+.23*cos(a*2+seed),lava?vein:0);
      });
    }
    const top=vertices.length;
    add(new Vector3(x+.25*w*cos(seed),h,z+.23*d*sin(seed)),1.23,.05);
    for(let i=0;i<n;i++)index.push(top-n+i,top-n+(i+1)%n,top);
    // Seal the submerged base as well as the summit.
    const baseCenter=vertices.length;
    add(new Vector3(x,-12,z),.48,0);
    for(let i=0;i<n;i++)index.push((i+1)%n,i,baseCenter);
    // Summit rings run bottom to top, opposite the outer tunnel skin.
    for(let i=0;i<index.length;i+=3){
      const a=index[i];index[i]=index[i+1];index[i+1]=a;
    }
  }
  return {vertices,index,bands,n,spec};
}

// Split once per layout, not per aircraft or rematch. A node bounds a
// contiguous set of faces. Small queries only visit the nearest leaves.
function partition(faces) {
  const bounds=new Box3();
  for(const f of faces)bounds.expandByPoint(f.a).expandByPoint(f.b).expandByPoint(f.c);
  const {min,max}=bounds;
  if(faces.length<=10)return {min,max,faces};
  const size=bounds.getSize(new Vector3());
  const axis=size.x>size.z?(size.x>size.y?'x':'y'):(size.z>size.y?'z':'y');
  const middle=(max[axis]+min[axis])*.5;
  let cut=0;
  for(let i=0;i<faces.length;i++){
    const f=faces[i];
    if(f.a[axis]+f.b[axis]+f.c[axis]<3*middle){
      faces[i]=faces[cut];faces[cut++]=f;
    }
  }
  if(cut===0||cut===faces.length)cut=faces.length>>1;
  return {min,max,l:partition(faces.slice(0,cut)),r:partition(faces.slice(cut))};
}
function buildTree(shape){
  const faces=[],{vertices:v,index}=shape;
  for(let i=0;i<index.length;i+=3){
    const tri=new Triangle(v[index[i]].p,v[index[i+1]].p,v[index[i+2]].p);
    tri.normal=tri.getNormal(new Vector3());
    faces.push(tri);
  }
  return partition(faces);
}
export function landforms(map){
  if(!cache.has(map)){
    const shapes=map.ridges.map(spec=>{
      const shape=shell(spec,map.base);
      shape.tree=buildTree(shape);
      return shape;
    });
    cache.set(map,shapes);
  }
  return cache.get(map);
}

const dir=new Vector3(),sample=new Vector3(),nearest=new Vector3(),normal=new Vector3();
const low=new Vector3(),high=new Vector3(),bary=new Vector3();
const epsilon=1e-5;
// Intersect a moving sphere with both sides of a triangle. Outside the
// face, advance by the separation from its closest edge or vertex divided
// by the approach speed. This also catches grazing wing tips at high speed.
function sweep(tri,from,radius,best){
  const n=tri.normal;
  const gap=normal.subVectors(from,tri.a).dot(n);
  const speed=dir.dot(n);
  const side=gap<0?-1:1;
  let t=0;
  if(abs(gap)>radius){
    if(side*speed>=0)return Infinity;
    t=(side*radius-gap)/speed;
    if(t>1||t>=best)return Infinity;
  }
  sample.copy(from).addScaledVector(dir,t);
  // A sight ray exactly on a common edge can round to a tiny negative
  // barycentric coordinate on both triangles. Keep that seam closed.
  if(tri.getBarycoord(sample,bary)&&Math.min(bary.x,bary.y,bary.z)>=-1e-9){
    normal.copy(n).multiplyScalar(side);
    return t;
  }
  if(!radius)return Infinity;
  for(let i=0;i<12;i++){
    tri.closestPointToPoint(sample,nearest);
    const distance=normal.subVectors(sample,nearest).length();
    if(distance<epsilon)normal.copy(n).multiplyScalar(side);
    else normal.multiplyScalar(1/distance);
    if(distance<=radius+epsilon)return t;
    const closing=-dir.dot(normal);
    if(closing<=epsilon)return Infinity;
    t+=(distance-radius)/closing;
    if(t>1||t>=best)return Infinity;
    sample.copy(from).addScaledVector(dir,t);
  }
  return Infinity;
}
function visit(node,from,pad,hit,best){
  const {min,max,faces}=node;
  if(low.x>max.x||high.x<min.x||low.y>max.y||high.y<min.y||low.z>max.z||high.z<min.z)return best;
  if(!faces){
    best=visit(node.l,from,pad,hit,best);
    return visit(node.r,from,pad,hit,best);
  }
  for(const tri of faces){
    const t=sweep(tri,from,pad,best);
    if(t<best){
      best=t;
      if(hit){
        hit.point.copy(from).addScaledVector(dir,t);
        hit.normal.copy(normal);
      }
    }
  }
  return best;
}

export function traceRelief(map,from,to,pad,hit,best){
  if(!map.ridges?.length&&!map.rocks.length)return best;
  dir.subVectors(to,from);
  low.copy(from).min(to).addScalar(-pad-epsilon);
  high.copy(from).max(to).addScalar(pad+epsilon);
  if(map.ridges?.length)for(const shape of landforms(map))best=visit(shape.tree,from,pad,hit,best);
  // Reject distant rocks before building their spatial index. The envelope
  // includes the carved ledges and lean, even at the most eroded summit.
  for(const r of map.rocks){
    if(r.seed===undefined||low.x>r.x+1.36*r.w||high.x<r.x-1.36*r.w||
        low.z>r.z+1.36*r.d||high.z<r.z-1.36*r.d||
        low.y>r.y+1.32*r.h||high.y<r.y-1.32*r.h)continue;
    const shape=skin(r);
    shape.tree??=buildTree(shape);
    best=visit(shape.tree,from,pad,hit,best);
  }
  return best;
}
