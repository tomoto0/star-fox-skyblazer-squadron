import * as T from 'three';
import { colors, parts } from './salvageData.mjs';
import { reliefMap } from '../world/bedrock.mjs';

const palette=colors.map(c=>new T.Color('#'+c));
const cache={};
function decode(data){
  const bytes=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
  const buffer=new DataView(bytes.buffer);
  const base=2+buffer.getUint16(0,true)*6;
  const count=(bytes.length-base)*3/7;
  const xyz=new Float32Array(3*count),rgb=new Float32Array(3*count),finish=new Float32Array(2*count);
  for(let p=base,i=0;p<bytes.length;p+=7){
    const m=bytes[p+6],c=palette[m];
    for(let k=0;k<3;k++,i++){
      const v=2+6*buffer.getUint16(p+k*2,true);
      for(let a=0;a<3;a++)xyz[3*i+a]=buffer.getInt16(v+2*a,true)*.0001;
      c.toArray(rgb,i*3);
      finish[i*2]=m===7?1:0;
      finish[i*2+1]=m===5?1:m===0?.42:m===4?.24:m===9?.19:.015;
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,a,d] of [['position',xyz,3],['color',rgb,3],['finish',finish,2]])
    g.setAttribute(name,new T.BufferAttribute(a,d));
  g.computeVertexNormals();
  g.center();
  g.userData.shared=true;
  return g;
}

export function airframeParts(){
  for(const name of Object.keys(parts))cache[name]??=decode(parts[name]);
  return cache;
}

const kits={
  armor:['armor','pipe','spar','board','cowling','armor'],
  ship:['spar','armor','pipe','board','cowling','glass'],
  turbine:['wing','rotor','pipe','glass','cowling','spar','armor','board'],
  capacitor:['board','cowling','rotor','glass','pipe','spar'],
  mine:['cowling','pipe','board','armor'],
  magazine:['wing','pipe','armor','spar','board','cowling'],
  carrier:['spar','rotor','wing','cowling','pipe','board','armor','glass'],
  scout:['wing','glass','board','rotor','pipe'],
};
export function selectPart(family,ground,i){
  const list=ground && family!=='ship' ? kits.armor : kits[family]??kits.armor;
  return list[i%list.length];
}

// One draw per tumbling fragment. Material zones are baked into the vertices,
// so the heat of a fracture never tints the entire wing or the insulation.
export class TornAlloy extends T.MeshStandardMaterial {
  constructor(){
    super({vertexColors:true,metalness:.43,roughness:.44,side:T.DoubleSide});
  }
  onBeforeCompile(shader){
    shader.uniforms.ashMap=reliefMap;
    shader.vertexShader='attribute vec2 finish; varying vec2 wear; varying vec3 hullP;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nwear=finish;hullP=position;');
    shader.fragmentShader='uniform sampler2D ashMap; varying vec2 wear; varying vec3 hullP;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec2 uvMetal=hullP.xy+vec2(.68,.52)*hullP.z;
        vec4 stain=texture2D(ashMap,uvMetal*.61);
        vec4 scar=texture2D(ashMap,uvMetal*vec2(.83,5.6)+stain.r*.07);
        float exposed=smoothstep(.59,.84,scar.b*.69+stain.r*.42);
        float charred=smoothstep(.39,.76,stain.b+.12*scar.r);
        vec3 skin=mix(vColor.rgb,diffuseColor.rgb,wear.x);
        skin=mix(skin,vec3(.5,.49,.45),exposed*.78);
        diffuseColor.rgb=skin*(.65+stain.r*.66)*(1.-.56*charred);
        totalEmissiveRadiance*=wear.y*(.18+stain.r*2.2)+.06*charred;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.31*charred-.23*exposed,.19,.86);`);
  }
}
