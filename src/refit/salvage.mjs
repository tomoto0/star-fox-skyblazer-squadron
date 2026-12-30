import { paintedMesh } from './packedMesh.mjs';
import * as T from 'three';
import { colors, parts } from './salvageData.mjs';
import { reliefMap } from '../world/bedrock.mjs';

const palette=colors.map(c=>new T.Color('#'+c));
const cache={};
function decode(data){
  return paintedMesh(data,palette,(zones,offset,m)=>{
    zones[offset]=m===7?1:0;
    zones[offset+1]=m===5?1:m===0?.42:m===4?.24:m===9?.19:.015;
  }).center();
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
