import * as T from 'three';
import { reliefMap } from './bedrock.mjs';

// Each emitter lives in the coordinates of its scrolling chunk. Draw the
// projected cross-sections of overlapping ellipsoids in a single pass.
const count=120;
export class Vapour {
  constructor(scene,clock){
    const g=new T.PlaneGeometry(2,2);
    const m=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.FrontSide,
      uniforms:{clock,mineral:reliefMap},
      vertexShader:`
        uniform float clock;
        varying vec2 local;
        varying vec3 sampleP;
        varying float density,kind;
        void main(){
          vec4 centre=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
          vec3 params=instanceMatrix[0].xyz;
          float seed=params.z;
          kind=instanceMatrix[1].x;
          float travel=fract(seed+clock*(kind>1.5?.128:.25));
          float radius=params.x*(.61+.62*travel);
          float h=params.y*(.57+.68*travel);
          if (kind>3.5) {
            float spin=seed*6.28318+clock*1.13+centre.y*.045;
            centre.xy+=vec2(.32*sin(spin),travel-.39)*vec2(radius,h);
          } else if (kind>1.5) {
            float wind=kind-2.;
            centre.xy+=vec2(.31*sin(seed*8.)+.45*travel*wind,travel-.17)*vec2(radius,h);
          } else centre.xy+=vec2(.83*sin(8.*seed)+travel*travel,.72*travel)*vec2(radius,h);
          density=smoothstep(.0,.21,travel)*(1.-smoothstep(.64,1.,travel));
          density*=smoothstep(27.,64.,-centre.z)*(1.-smoothstep(370.,910.,-centre.z));
          local=position.xy;
          sampleP=vec3(local,seed*8.+travel*.71);
          centre.xy+=local*vec2(radius,h);
          gl_Position=projectionMatrix*centre;
        }`,
      fragmentShader:`
        uniform sampler2D mineral;
        uniform float clock;
        varying vec2 local;
        varying vec3 sampleP;
        varying float density,kind;
        void main(){
          float rr=dot(local,local);
          if(rr>=1.) discard;
          float path=sqrt(1.-rr);
          vec2 uv=sampleP.xy*vec2(.153,.19)+sampleP.z*vec2(.21,-.36);
          uv+=clock*vec2(.018,-.043);
          vec4 core=texture2D(mineral,uv);
          vec4 front=texture2D(mineral,uv*2.7+core.r*.07+vec2(.14,-.035)*path);
          float w=.56*core.r+.32*front.r+.12*front.b;
          float alpha=smoothstep(.21,.75,w+.17*path)*path*path*density;
          float sunlight=.67+.27*front.r+.12*local.y;
          vec3 tint=mix(vec3(.38,.71,.86),vec3(.96,1.13,1.16),sunlight);
          if(kind>3.5){
            float drift=sin(uv.y*53.+clock*1.2)*.089+local.x;
            vec2 curl=vec2(uv.x+.095*front.g,uv.y-.055*clock-.058*drift);
            vec4 cloud=texture2D(mineral,curl+.085*core.rb);
            float light=.53*front.r+.32*cloud.b+.15*path-.11*local.x;
            tint=kind>4.5?mix(vec3(.27,.48,.68),vec3(.99,1.1,1.19),light):
              mix(vec3(.23,.102,.046),vec3(1.09,.79,.42),light);
            alpha=density*pow(path,3.)*smoothstep(.18,.75,light)*(.38+.34*core.r);
          } else if(kind>.5){
            tint=mix(vec3(.046,.033,.048),vec3(.51,.31,.22),sunlight*w);
            tint+=vec3(.76,.097,.009)*pow(1.-.5*(local.y+1.),3.);
          }
          if(kind>1.5 && kind<3.5){
            float height=kind-2.;
            // Vary optical depth along soft lobes. Warp two advected octaves
            // and use their gradient for light on wind-facing curls.
            vec2 coords=uv*.65+vec2(.16,-.11)*front.r;
            vec4 roil=texture2D(mineral,coords+.008*clock);
            vec4 rim=texture2D(mineral,coords+vec2(.012,.026)+.008*clock);
            float volume=.40*core.r+.24*front.r+.24*roil.r+.12*front.b;
            float mass=volume+.31*path-.20*rr;
            float edgeLight=clamp(.32+1.67*(rim.r-roil.r)+.45*local.y+.5*volume,0.,1.);
            float heat=(1.-smoothstep(.02,.46,height))*(.55-.41*local.y);
            tint=mix(vec3(.021,.017,.031),vec3(.35,.205,.175),edgeLight*.77);
            tint+=vec3(.66,.065,.007)*heat*heat;
            tint+=vec3(.38,.14,.039)*pow(edgeLight,4.)*(1.-path*.68);
            alpha=density*smoothstep(.38,.77,mass)*path*(1.38-.58*height);
          }
          gl_FragColor=vec4(tint,clamp(alpha*(kind>.5?.74:.58),0.,1.));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.sources=new Array(count/2);
    this.depths=new Float64Array(count/2);
    const mesh=this.mesh=new T.InstancedMesh(g,m,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.renderOrder=1;
    mesh.name='Spindrift and volcanic aerosol';
    scene.add(mesh);
  }
  update(chunks,quality,view=null) {
    const mesh=this.mesh, a=mesh.instanceMatrix.array;
    const layers=quality===0?4:quality===1?3:quality===2?2:0;
    const limit=layers?count/layers:0;
    const {sources,depths}=this;
    let used=0;
    // Recycled chunks are not in depth order. Reserve whole plumes, nearest
    // first, then draw back to front for transparent spray and ash.
    if(limit)for(const chunk of chunks){
      const list=chunk.userData.vapour;
      if(!chunk.visible||!list)continue;
      for(const source of list){
        // Air Duel supplies world coordinates. Sort by view-space depth
        // through rolls and loops without moving the source itself.
        const v=view?.elements;
        const depth=v?v[2]*source[0]+v[6]*source[1]+v[10]*source[2]+v[14]:chunk.position.z+source[2];
        if(depth>2||depth< -910)continue;
        if(used===limit&&depth<=depths[used-1])continue;
        let i=Math.min(used,limit-1);
        while(i>0&&depth>depths[i-1]){
          sources[i]=sources[i-1];
          depths[i]=depths[i-1];
          i--;
        }
        sources[i]=source;
        depths[i]=depth;
        if(used<limit)used++;
      }
    }
    let n=0;
    for(let k=used-1;k>=0;k--){
      const [x,y,z,width,height,kind]=sources[k];
      const depth=view?z:depths[k];
      sources[k]=null;
      for(let j=0;j<layers;j++){
        // This shader uses only translation and two custom attribute columns.
        const i=n++*16;
        a[i]=width;a[i+1]=height;a[i+2]=j/layers+Math.sin(z*3.+x);
        a[i+4]=kind;
        a[i+12]=x+.37*width*Math.cos(4*j);a[i+13]=y;a[i+14]=depth+width*.34*Math.sin(4*j);
      }
    }
    mesh.count=n;
    mesh.visible=n>0;
    if(n)mesh.instanceMatrix.needsUpdate=true;
  }
}
