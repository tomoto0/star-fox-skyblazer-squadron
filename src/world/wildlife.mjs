import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { parts, frontier, tendrils, skins as coastalSkins, polarSkins } from '../refit/wildlifeData.mjs';
import { paintedMesh } from '../refit/packedMesh.mjs';
import { crossesSphere } from './migration.mjs';
import { reliefMap } from './bedrock.mjs';

const forms={...parts};
fullGame: Object.assign(forms,frontier);
const skins={...coastalSkins};
fullGame: Object.assign(skins,polarSkins);
const geoCache=new Map();
const bodies={
  Marlin:[[0,0,.9,.31],[0,0,.45,.422],[0,0,0,.45],[0,0,-.44,.36],[0,.04,-.84,.24],[0,.06,-1.23,.135],[0,.054,-1.48,.126]],
  Caldera:Array.from({length:14},(_,i)=>[0,-.1*Math.cos(i*.44),1.27-.253*i,.13+.343*Math.sin((i+4)*.167)]),
  Crestwing:[[0,.404,1.13,.218],[0,.23,.66,.199],[0,.07,.32,.319],[0,0,0,.35],[0,0,-.39,.247],[0,0,-.72,.134]],
};
fullGame: Object.assign(bodies,{
  Frostveil:[[0,0,.76,.393],[0,0,.21,.426],[0,0,-.34,.304],[0,0,-.7,.152]],
  Umbra:[[0,0,.71,.59],[0,0,.1,.81],[0,0,-.51,.62],...tendrils],
});
function isWinged(kind){
  fullGame: if(kind==='Frostveil')return true;
  return kind==='Crestwing';
}
const span=12;
function probes(kind) {
  const samples=[...bodies[kind]];
  for(const side of [-1,1]){
    if(isWinged(kind)){
      const wing=kind==='Crestwing';
      for(let i=0;i<10;i++){
        const u=.382+i*.235;
        samples.push([side*u,wing?.18*Math.sin(u*1.26):u*.11,wing?-.115+.17*Math.sin(u*2.1):.12-.135*u*u,.217-.049*u]);
      }
    }else if(kind==='Marlin'){
      samples.push([side*.637,-.14,-.02,.132],[0,side*.38,-1.64,.118]);
    }
  }
  if(kind==='Marlin')samples.push([0,.645,.01,.176]);
  return samples;
}

// Two quadrature modes make a travelling wave rather than a rigid flap.
// The same displacement field drives the GPU morphs and the swept volumes.
const clamp=t=>Math.max(0,Math.min(1,t));
function mode(kind,x,y,z,j,v){
  const wing=isWinged(kind);
  const phase=j*Math.PI/2;
  if(wing){
    const t=clamp((Math.abs(x)-.27)/2.46);
    const beat=t*1.11*Math.sin(phase-1.47*t+.57*z);
    const flex=clamp((-z-.61)*.69)*(1-t);
    return v.set(-x*t*.048*Math.cos(phase-1.47*t),beat+.109*flex*Math.cos(phase),t*.136*Math.cos(phase-1.75*t));
  }
  fullGame: if(kind==='Umbra'){
    const t=clamp((.12-z)/2.43);
    const theta=phase+t*5.4;
    return v.set(.067*x*Math.sin(theta)+t*.37*Math.sin(theta+y),.058*y*Math.sin(theta)+t*.329*Math.cos(theta+x),-.17*t*Math.sin(theta));
  }
  const t=clamp((.55-z)/2.74);
  return v.set(t*t*.97*Math.sin(phase-5.36*t),.119*t*Math.sin(phase-3.27*t),.109*t*Math.cos(phase-5*t));
}

export function animalGeometry(kind){
  if(geoCache.has(kind))return geoCache.get(kind);
  const palette=skins[kind].split(' ').map(c=>new T.Color('#'+c));
  const raw=paintedMesh(forms[kind],palette,(array,k,m)=>{
    array[k]=m===11?1:m===6?.61:m===10?.2:0;
    array[k+1]=m===4?.25:m===7?.68:1;
  });
  raw.deleteAttribute('normal');
  const g=mergeVertices(raw,.00002);
  raw.dispose();
  g.computeVertexNormals();
  if(kind!=='Tern'){
    const p=g.attributes.position,v=new T.Vector3();
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[];g.morphAttributes.normal=[];
    for(let j=0;j<2;j++){
      const delta=p.clone(),pose=p.clone();
      for(let i=0;i<p.count;i++){
        mode(kind,p.getX(i),p.getY(i),p.getZ(i),j,v);
        delta.setXYZ(i,v.x,v.y,v.z);
        pose.setXYZ(i,p.getX(i)+v.x,p.getY(i)+v.y,p.getZ(i)+v.z);
      }
      const tmp=new T.BufferGeometry().setIndex(g.index).setAttribute('position',pose);
      tmp.computeVertexNormals();
      const n=tmp.attributes.normal,origin=g.attributes.normal;
      for(let i=0;i<n.array.length;i++)n.array[i]-=origin.array[i];
      g.morphAttributes.position.push(delta);
      g.morphAttributes.normal.push(n);
    }
  }
  g.userData.shared=true;
  geoCache.set(kind,g);
  return g;
}

function aquatic(kind) {
  fullGame: if(kind==='Frostveil')return true;
  return false;
}

function skin(kind) {
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.46,metalness:.08});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.skinMap=reliefMap;
    shader.uniforms.hideType={value:kind==='Marlin'?1:kind==='Caldera'?2:kind==='Crestwing'?3:aquatic(kind)?4:5};
    shader.vertexShader='attribute vec2 finish; varying vec2 tissue; varying vec3 localSkin;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n localSkin=position;tissue=finish;');
    shader.fragmentShader='varying vec2 tissue; varying vec3 localSkin; uniform sampler2D skinMap; uniform float hideType;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 uvSkin=vec2(localSkin.z+.34*localSkin.x,localSkin.y+.53*localSkin.x);
        vec3 grain=texture2D(skinMap,uvSkin*vec2(1.9,2.7)).rgb;
        float nearField=1.-smoothstep(.012,.064,length(fwidth(uvSkin)));
        float ridge=nearField*sin(73.*uvSkin.x+3.1*sin(87.*uvSkin.y)+grain.r);
        float pattern=1.+(.39*(grain.g-.5)+.1*ridge)*tissue.y;
        diffuseColor.rgb*=pattern;
        float edge=pow(clamp(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.),3.);
        float glaze=pow(max(0.,1.-abs(dot(normalize(vNormal),normalize(vViewPosition)))),1.25);
        if(hideType<1.5){
          vec2 cell=uvSkin*vec2(21.,32.);
          cell.y+=.5*mod(floor(cell.x),2.);
          vec2 h=fract(cell)-.5;
          float scale=1.-smoothstep(.016,.14,abs(length(h+vec2(.13,0.))-.41));
          diffuseColor.rgb*=1.+nearField*tissue.y*(.25*scale-.063);
          diffuseColor.rgb+=vec3(.022,.16,.19)*glaze*(.47+.51*scale*nearField);
        }else if(hideType<2.5){
          float crust=1.-smoothstep(.018,.082,grain.g);
          diffuseColor.rgb*=.83+.31*grain.b;
          diffuseColor.rgb+=vec3(.47,.056,.006)*crust*nearField*(.32+glaze);
        }else if(hideType<3.5){
          float thin=smoothstep(.57,1.81,abs(localSkin.x));
          diffuseColor.rgb+=vec3(.24,.083,.04)*thin*(.34+glaze);
        }else if(hideType<4.5){
          diffuseColor.rgb+=vec3(.05,.25,.33)*glaze*(.24+.69*grain.b);
        }else{
          diffuseColor.rgb+=vec3(.14,.034,.22)*glaze;
        }
        diffuseColor.rgb+=edge*vec3(.066,.141,.162);
      `)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*(.085+1.18*tissue.x*tissue.x);
      `);
  };
  mat.customProgramCacheKey=()=> 'wildlife-35';
  return mat;
}

export function animalMesh(kind){
  const mesh=new T.Mesh(animalGeometry(kind),skin(kind));
  mesh.name=kind;
  mesh.rotation.order='YXZ';
  mesh.frustumCulled=false;
  return mesh;
}

export function animalProbes(kind){
  return probes(kind).map(([x,y,z,r])=>({
    p:new T.Vector3(x,y,z),r,old:new T.Vector3(),now:new T.Vector3(),
    a:mode(kind,x,y,z,0,new T.Vector3()),b:mode(kind,x,y,z,1,new T.Vector3())
  }));
}

export function poseProbes(samples,matrix,s,c,fresh){
  for(const v of samples){
    v.old.copy(v.now);
    v.now.copy(v.p).addScaledVector(v.a,s).addScaledVector(v.b,c).applyMatrix4(matrix);
    if(fresh)v.old.copy(v.now);
  }
}

// Only one crossing occurs in a section. Each warning slot caches its
// rig, and resets its sweep when reassigned even to the same species.
export class Visitor {
  constructor(parent) {
    this.parent=parent;
    this.cache=new Map();
    this.local=new T.Matrix4();
    this.offset=new T.Vector3();
  }
  hide() {
    this.active?.mesh.removeFromParent();
    this.active=null;
  }
  show(a){
    this.hide();
    if(!this.cache.has(a.kind))this.cache.set(a.kind,{mesh:animalMesh(a.kind),samples:animalProbes(a.kind)});
    this.active=this.cache.get(a.kind);
    this.parent.add(this.active.mesh);
    this.scale=span*a.scale;
    this.active.mesh.scale.setScalar(this.scale);
    this.fresh=true;
  }
  animate(a,p,t){
    const {mesh,samples}=this.active;
    const phase=t*(a.motion==='dive'?3.79:a.motion==='drift'?2.18:a.motion==='glide'?2.57:5.78)+a.side;
    const amplitude=a.motion==='dive'?.72+.28*Math.sin(t*1.83):1;
    const s=Math.sin(phase)*amplitude,c=Math.cos(phase)*amplitude;
    mesh.morphTargetInfluences[0]=s;mesh.morphTargetInfluences[1]=c;
    mesh.position.set(p.x,p.y,0);
    mesh.rotation.set(p.pitch,p.yaw,p.bank,'YXZ');
    this.offset.set(p.x,p.y,p.z);
    this.local.compose(this.offset,mesh.quaternion,mesh.scale);
    poseProbes(samples,this.local,s,c,this.fresh);
    this.fresh=false;
  }
  contact(x0,y0,z0,x1,y1,z1,pad=2.3){
    if(this.fresh||!this.active)return false;
    for(const v of this.active.samples){
      if(crossesSphere(v.old,v.now,x0,y0,z0,x1,y1,z1,pad+this.scale*v.r))return true;
    }
    return false;
  }
}
