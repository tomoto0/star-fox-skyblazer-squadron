import { Vector3 } from 'three';
import { formation,weathering } from '../world/bedrock.mjs';

// Store vertices in world coordinates. Both the flight solver and terrain
// pass consume the same indexed skin. Low islands remain smooth at the shore.
const cache=new WeakMap();
const {sin,cos,PI,pow,abs}=Math;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

export function skin(r){
  if(cache.has(r))return cache.get(r);
  const {kind,x,y,z,w,h,d,seed}=r;
  const ice=kind==='meteor',basalt=kind==='basalt'||kind==='span';
  const island=kind==='island',coast=r.zone==='sea';
  const slices=ice?26:island?32:42,rows=ice?18:island?18:32;
  const bed=formation(r.zone,seed);
  const vertices=[],index=[];
  // Impact bowls vary in size, with raised ejecta rims and a dark floor.
  const pits=[];
  if(ice)for(let j=0;j<6;j++){
    const a=seed*1.91+j*2.4,lat=.91*cos(j*4.2+seed);
    pits.push([cos(a)*cos(lat),sin(lat),sin(a)*cos(lat),.18+.29*(.5+.5*sin(j*2.71+seed))]);
  }
  for(let i=0;i<=rows;i++){
    const lat=(i/rows-.5)*PI,alt=sin(lat),radius=cos(lat);
    const start=vertices.length;
    const pole=i===0||i===rows;
    for(let j=0;j<(pole?1:slices);j++){
      const a=j*2*PI/slices,dx=cos(a),dz=sin(a);
      const stratum=alt*32+2*sin(a*3+seed)+1.2*sin(a*7-alt*6);
      const cleft=sin(a*11+cos(alt*4))*sin(a*5+seed);
      const grit=sin(stratum)*.49+.24*sin(2.9*stratum)+cleft*.57;
      const split=weathering(bed,seed,a,alt*.5+.5);
      let erosion=split*.72+grit*.065;
      let pit=0;
      if(ice){
        for(const [u,v,k,size] of pits){
          const delta=(1-dx*radius*u-alt*v-dz*radius*k)*2/(size*size);
          if(delta<1.75)pit+=.092*Math.exp(-22*(delta-.86)**2)-.17*Math.max(0,1-delta);
        }
        erosion+=.078*sin(3*a+seed+2*alt)+.059*cos(a*4-alt*3);
      }else if(basalt){
        // Cooling joints and broken terraces lift the silhouette above
        // the molten shore. Avoid rounding every column into a dome.
        const rib=cos(11*a+seed+.74*alt);
        erosion+=.072*Math.tanh(rib*3)+.063*sin(a*5+seed);
      }else if(!island){
        erosion+=.083*sin(3*a+alt*4+seed)+.035*cos(6*a+alt);
        if(coast)erosion-=.14*Math.exp(-((y+h*alt-9)**2)/89);
      }
      const breadth=pow(Math.max(0,radius),basalt?.58:ice?.84:island?1:.8);
      const worn=breadth*(1+clamp(erosion*(island?.34:1)+pit,-.29,.24));
      const lean=island||ice?0:alt*.108;
      const py=h*alt*(1+pit)+radius*(grit*Math.min(3.8,h*.044)+
        (basalt?Math.min(h*.085,22)*alt*sin(5*a+seed):0));
      const p=new Vector3(x+w*(dx*worn+lean*cos(seed)),y+py,z+d*(dz*worn+lean*sin(seed)));
      vertices.push({p,a,alt,grit,split,stratum,pit});
    }
    if(!i)continue;
    for(let j=0;j<slices;j++){
      const m=start+j,n=start+(j+1)%slices;
      if(i===1)index.push(0,m,n);
      else if(i===rows)index.push(start,n-slices,m-slices);
      else index.push(m-slices,m,n,n,n-slices,m-slices);
    }
  }
  const data={vertices,index,slices,rows};
  cache.set(r,data);
  return data;
}
