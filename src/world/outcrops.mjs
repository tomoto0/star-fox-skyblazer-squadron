import * as T from 'three';
import { paintedMesh } from '../refit/packedMesh.mjs';
import { colors,parts,orbital } from '../refit/outcropsData.mjs';

const meshes={...parts};
fullGame: Object.assign(meshes,orbital);
const cache=new Map();
const palette=colors.map(c=>new T.Color('#'+c));

export function specimen(name){
  if(!cache.has(name)){
    const geo=paintedMesh(meshes[name],palette);
    geo.name=name;
    cache.set(name,geo);
  }
  return cache.get(name);
}

// Copy into the existing terrain batch. Mineral bands and the bases of
// the pillars have distinct values even on the far silhouette.
export function skyline(land,name,x,z,w,h,yaw,zone){
  const {position:p,color:c}=specimen(name).attributes;
  const bottom=new T.Color(zone.rock.base),top=new T.Color(zone.rock.top);
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const rise=name==='Horn'?h/1.8:h;
  const tint=new T.Color();
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)*w,v=p.getZ(i)*w,y=p.getY(i)*rise;
    tint.copy(bottom).lerp(top,Math.min(1,Math.max(0,y/h+.19*c.getX(i))));
    const l=.67+1.44*c.getY(i)+.23*y/h;
    land.index.push(land.add(x+u*cos+v*sin,y-3,z+v*cos-u*sin,tint,0,l));
  }
}

// The opaque facets write depth. Root inclusions remain unlit while the
// prismatic tips take the existing pulse from the wave's thermal vents.
export function geode(h,glow,yaw){
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,roughness:.22,metalness:.28,emissive:glow,emissiveIntensity:.88,
  });
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 veinP;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nveinP=position;');
    shader.fragmentShader='varying vec3 veinP;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float warm=clamp((vColor.r-vColor.b)*1.28,0.,1.);
      float band=veinP.y*146.+39.*veinP.x+21.*veinP.z;
      float lines=.5+.5*sin(band+4.*sin(band*.24))*(1.-smoothstep(.6,3.,fwidth(band)));
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      float seed=.11+.28*lines+.81*rim+.34*smoothstep(.28,1.,veinP.y);
      totalEmissiveRadiance*=warm*seed;
      totalEmissiveRadiance+=vec3(.47,.28,.13)*rim*warm;
      `);
  };
  const mesh=new T.Mesh(specimen('Geode'),mat);
  mesh.name='Solfatara crystals';
  mesh.scale.set(h*.87,h,h*.87);
  mesh.rotation.y=yaw;
  return mesh;
}
