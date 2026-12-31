import { Color } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintedMesh } from '../refit/packedMesh.mjs';
import { colors, parts, late } from '../refit/landformsData.mjs';
import { parts as escarpments } from '../refit/escarpmentsData.mjs';

const masters={...parts,...escarpments};
fullGame: Object.assign(masters,late);
const cached=new Map();
const bed=colors.map(c=>new Color('#'+c));
function tint(...slots){
  return bed.map((v,i)=>slots[i]===undefined?v:new Color(slots[i]));
}
const palettes={
  sandstone:tint(0x774936,0x97603a,0xb17952,0xc48751,0xd3985b,0xe8af70),
  ochre:tint(0x612438,0x883343,0xa4403e,0xb75945,0xd67c50,0xf1b774),
  ice:bed,
  frost:tint(0x143250,0x175480,0x2386aa,0x5cbad8,0x9dddef,0xd5f4fb),
  caldera:tint(0x170f22,0x251c2b,0x59313a,0x984739,0xbf6040,0xf69856),
  foreshore:tint(0x17282e,0x293739,0x45564f,0x727962,0xa0a66f,0xbaad8e),
  river:tint(0x172b21,0x3a453b,0x645d49,0x878967,0x919853,0xbabc70),
  nickel:tint(0x1c2d42,0x405970,0x46657e,0x50708c,0x949791),
};

// Index once per source. Share normals within a bed and split across slots
// at chiselled edges. The game draws only the parent terrain section.
export function landform(name){
  if(!cached.has(name)){
    const raw=paintedMesh(masters[name],bed,(out,k,id)=>out[k]=id);
    raw.deleteAttribute('normal');
    raw.deleteAttribute('color');
    const geometry=mergeVertices(raw,.00001);
    geometry.computeVertexNormals();
    geometry.userData.shared=true;
    cached.set(name,geometry);
  }
  return cached.get(name);
}

// Three terrain builders use the same position, colour and triangle arrays.
// Cliff UVs and landscape shader channels are populated only where present.
export function deposit(g,name,scheme,x,y,z,w,h,d,yaw,kind=0,tilt=0){
  const src=landform(name),{position:p,finish}=src.attributes;
  const lut=palettes[scheme],first=g.xyz.length/3;
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(tilt),b=Math.sin(tilt);
  for(let i=0;i<p.count;i++){
    const id=finish.getX(i),colour=lut[id];
    const u=p.getX(i)*w, v=p.getY(i)*h, r=p.getZ(i)*d;
    const f=r*a+v*b;
    const X=x+c*u+s*f,Y=y+v*a-r*b,Z=z-s*u+c*f;
    g.xyz.push(X,Y,Z);
    g.rgb.push(colour.r,colour.g,colour.b);
    if(g.uv)g.uv.push((X+.61*Z)/53,(Y-.37*Z)/58);
    if(g.kind){
      const moss=id>=6&&id<=8;
      g.kind.push(moss?1:kind);
      g.local.push(moss?-7:-2,0);
    }
  }
  for(const i of src.index.array)g.index.push(first+i);
}

// Bend a carved relief over the actual triangles of a pinnacle. The +X
// tangent runs opposite the cylinder angle so the +Z face points out.
// Back faces sink into the cliff. The front stays inside the existing
// seam projection, even on a short or sharply tapering shoulder.
export function wrapScarp(g,name,scheme,first,slices,levels,radius,height,seed,right) {
  const src=landform(name), {position:p,finish}=src.attributes;
  const base=g.xyz.length/3, palette=palettes[scheme];
  const theta=(right?Math.PI:0)+.63*Math.sin(seed*2.7);
  const mid=.43+.148*Math.sin(3.43*seed);
  const span=Math.min(.19,radius*.71/height);
  const reach=Math.min(3.58,radius*.099);
  const stride=slices+1;
  for(let i=0;i<p.count;i++){
    const angle=theta-p.getX(i)*.69;
    const u=(angle/(2*Math.PI)+1)*slices, v=(mid+p.getY(i)*span)*levels;
    const row=Math.floor(v), col=Math.floor(u);
    const a=first+row*stride+col%slices;
    const fx=u-col, fy=v-row;
    // Match the diagonal a -> a + stride + 1 used by carvePass().
    const b=a+(fx>fy?1:stride), d=a+stride+1;
    const wa=1-Math.max(fx,fy), wb=Math.abs(fx-fy), wd=Math.min(fx,fy);
    const z=reach*p.getZ(i);
    const id=finish.getX(i), color=palette[id];
    const ax=3*a,bx=3*b,dx=3*d;
    g.xyz.push(wa*g.xyz[ax]+wb*g.xyz[bx]+wd*g.xyz[dx]+z*Math.cos(angle),
      wa*g.xyz[ax+1]+wb*g.xyz[bx+1]+wd*g.xyz[dx+1],
      wa*g.xyz[ax+2]+wb*g.xyz[bx+2]+wd*g.xyz[dx+2]+z*Math.sin(angle));
    const rock=id>=6?0:.24+.102*id, mineral=id>=6?1:.47;
    g.rgb.push(color.r*mineral+g.rgb[ax]*rock, color.g*mineral+g.rgb[ax+1]*rock,
      color.b*mineral+g.rgb[ax+2]*rock);
    g.uv.push(u*radius/(slices*11)+seed*.05,g.xyz[g.xyz.length-2]/58);
  }
  for(const idx of src.index.array)g.index.push(base+idx);
}
