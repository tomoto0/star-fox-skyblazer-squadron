import { MeshStandardMaterial } from 'three';
import { reliefMap } from '../world/bedrock.mjs';

// In mesh space so fan ribs, access hatches and paint remain fixed through
// banking and skidding. A material subclass also survives the hit-flash clone.
export class FlightAlloy extends MeshStandardMaterial {
  constructor(scale=1) {
    super({vertexColors:true,roughness:.39,metalness:.36,emissive:0x080d18});
    this.userData.skinScale=scale;
  }
  onBeforeCompile(shader) {
    shader.uniforms.grainMap=reliefMap;
    shader.uniforms.skinScale={value:this.userData.skinScale};
    shader.vertexShader='varying vec3 skinP; uniform float skinScale;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n skinP=position*skinScale;');
    shader.fragmentShader='uniform sampler2D grainMap; varying vec3 skinP;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 plate=vec2(skinP.x+.68*skinP.y,skinP.z+.31*skinP.y);
        vec4 wash=texture2D(grainMap,plate*vec2(.19,.073));
        vec4 brush=texture2D(grainMap,plate*vec2(1.7,.21)+.021*wash.r);
        vec2 p=plate*vec2(.43,.62);
        vec2 footprint=max(fwidth(p),vec2(.0001));
        vec2 rim=abs(fract(p+.5)-.5);
        vec2 gap=(1.-smoothstep(vec2(0.),footprint+.008,rim))
                 *(1.-smoothstep(.034,.33,footprint));
        float panel=max(gap.x,gap.y);
        float dirt=smoothstep(.29,.75,wash.r+.19*(brush.b-.5));
        diffuseColor.rgb*=.79+.25*wash.b+.19*brush.r-.41*panel;
        diffuseColor.rgb+=vec3(.055,.048,.031)*smoothstep(.67,.96,brush.b)*dirt;
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.25*(dirt-.48)+.17*panel,.2,.84);
      `);
  }
}

// A single simulation clock freezes all roof equipment on pause.
// Rotate local normals with the blade. Keep skinP in the unrotated
// material frame so paint and weathering stay attached to the metal.
export const plantClock={value:0};
export class PoweredAlloy extends FlightAlloy {
  onBeforeCompile(shader) {
    super.onBeforeCompile(shader);
    shader.uniforms.plantClock=plantClock;
    shader.vertexShader='attribute vec3 drive; uniform float plantClock;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float turn=drive.z*plantClock;
        mat2 rotor=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
        if(drive.z!=0.) objectNormal.xz=rotor*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if(drive.z!=0.) transformed.xz=drive.xy+rotor*(position.xz-drive.xy);
        else if(drive.x>0.) transformed.y+=drive.x*(.5-.5*cos(plantClock*.94));`);
  }
}
