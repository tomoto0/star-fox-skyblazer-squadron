import * as T from 'three';
import { FlightAlloy, PoweredAlloy } from './alloy.mjs';

const V=T.Vector3, tau=2*Math.PI,metal=new FlightAlloy(.62);
metal.side=T.DoubleSide;
metal.userData.shared=true;
const powered=new PoweredAlloy(.62);
powered.side=T.DoubleSide;
powered.userData.shared=true;
const prototype=new Map();
const colors=new Map();
function color(hex){
  if(!colors.has(hex))colors.set(hex,new T.Color(hex));
  return colors.get(hex);
}

// Local, positive Z faces the pilot. Each rigid fabrication becomes one
// vertex-coloured draw, including cut edges and the walls of recesses.
export function machine(name,design){
  if(prototype.has(name))return prototype.get(name).clone();
  const xyz=[],rgb=[];
  function face(a,b,c,d,paint,k=1){
    const col=color(paint);
    for(const p of [a,b,c,a,c,d]){
      xyz.push(...p);rgb.push(k*col.r,k*col.g,k*col.b);
    }
  }
  function skin(a,b,c,shade=1){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(a[i],a[j],b[j],b[i],c,shade);
    }
  }
  function cover(path,c,shade=1){
    const col=color(c);
    for(let j=1;j<path.length-1;j++)for(const v of [path[0],path[j],path[j+1]]){
      xyz.push(...v);rgb.push(shade*col.r,shade*col.g,shade*col.b);
    }
  }
  function slab(c,points,z,d,bevel=.09){
    let x=0,y=0;
    for(const p of points){x+=p[0]/points.length;y+=p[1]/points.length}
    const back=points.map(([x,y])=>[x,y,z-d*.5]);
    const rim=points.map(([x,y])=>[x,y,z+d*(.5-bevel)]);
    const top=points.map(([u,v])=>[u+(x-u)*bevel,v+(y-v)*bevel,z+d*.5]);
    skin(back,rim,c,.57);skin(rim,top,c,1.29);
    if(points.length<=4){
      cover(top,c);cover(back.reverse(),c,.43);
      return;
    }
    // An inward notch in a shoulder plate cannot be closed with a fan.
    const contour=points.map(([u,v])=>new T.Vector2(u,v));
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(contour,[])){
      cover([top[i],top[j],top[k]],c);
      cover([back[k],back[j],back[i]],c,.43);
    }
  }
  function box(c,x,y,z,w,h,d,a=0,b=.1){
    const cs=Math.cos(a),sn=Math.sin(a);
    slab(c,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      [x+(w*u*cs-h*v*sn)*.5,y+(h*v*cs+w*u*sn)*.5]),z,d,b);
  }
  function pipe(c,p,q,r,n=7,r2=r,capped=true){
    const start=new V(...p), end=new V(...q);
    const axis=end.clone().sub(start).normalize();
    const x=new V(0,1,0);
    if(Math.abs(axis.y)>.89)x.set(1,0,0);
    x.cross(axis).normalize();
    const y=new V().crossVectors(axis,x);
    function ring(origin,r){
      const pts=[];
      for(let i=0;i<n;i++)pts.push(origin.clone().addScaledVector(x,Math.cos(tau*i/n)*r)
        .addScaledVector(y,Math.sin(tau*i/n)*r).toArray());
      return pts;
    }
    const lo=ring(start,r),hi=ring(end,r2);
    skin(lo,hi,c);
    if(capped){cover(lo,c,.7);cover(hi,c,1.09);}
  }
  function cable(c,path,r,n=6){
    for(let i=1;i<path.length;i++)pipe(c,path[i-1],path[i],r,n);
  }
  function hoop(c,x,y,z,r,w,d,n=32,lo=0,span=tau){
    let prior;
    for(let i=0;i<=n;i++){
      const a=lo+i*span/n;
      const row=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([k,l])=>
        [x+Math.cos(a)*(r+w*.5*k),y+Math.sin(a)*(r+w*.5*k),z+l*d*.5]);
      if(prior)skin(prior,row,c);
      if(span<tau && (i===0||i===n))cover(row,c,.67);
      prior=row;
    }
  }
  function pin(c,x,y,z,r,h=.27,n=8){
    pipe(c,[x,y,z],[x,y,z+h],r,n,r*.89);
  }
  // Stamp an unindexed, vertex-painted Blender part into this rigid draw.
  // Reverse reflected triangles before deriving the assembly normals.
  function stamp(geometry,x,y,z,sx=1,sy=sx,sz=sx,rx=0,ry=0,rz=0){
    const rot=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));
    const mat=new T.Matrix4().compose(new V(x,y,z),rot,new V(sx,sy,sz));
    const {position:p,color:c}=geometry.attributes,pt=new V();
    const reverse=sx*sy*sz<0;
    for(let i=0;i<p.count;i++){
      const j=reverse ? i+2-2*(i%3) : i;
      pt.fromBufferAttribute(p,j).applyMatrix4(mat);
      xyz.push(pt.x,pt.y,pt.z);
      rgb.push(c.getX(j),c.getY(j),c.getZ(j));
    }
  }
  // Store a local pivot only for assemblies with moving parts. All
  // repeated buildings retain their original shared hull and lamp draws.
  const drives=[];
  function drive(x,z,speed,build) {
    const first=xyz.length/3;
    build();
    drives.push({first,end:xyz.length/3,x,z,speed});
  }
  // A zero rotation rate with positive travel marks a vertical lift.
  function driveY(travel,build) { drive(travel,0,0,build); }
  design({slab,box,pipe,cable,hoop,pin,skin,cover,stamp,drive,driveY});
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  geo.userData.shared=true;
  if (drives.length) {
    const pivots=new T.BufferAttribute(new Float32Array(xyz.length),3);
    for (const {first,end,x,z,speed} of drives) {
      for (let i=first;i<end;i++) pivots.setXYZ(i,x,z,speed);
    }
    geo.setAttribute('drive',pivots);
  }
  const part=new T.Mesh(geo,drives.length?powered:metal);
  part.name=name;
  prototype.set(name,part);
  return part.clone();
}
