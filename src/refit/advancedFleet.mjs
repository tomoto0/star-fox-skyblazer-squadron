import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildArwing } from '../entities/shipFactory.js';
import { shipById } from '../game/career.mjs';

// Build the display model and the playable ship from the same rig. Keep all
// articulated surfaces, the muzzle and both contact probes on that rig.
export function buildFighter(id, extras=[]) {
  const ship=shipById(id);
  const paint=extras.includes('solar') ? 0xffbc38 : parseInt(ship.color.slice(1),16);
  const engine=extras.includes('ion') ? 0x2e86ff : ship.engine;
  const base=id==='skyblazer' && !extras.includes('solar');
  const model=buildArwing({
    variant:id==='phantom'?'hunter':'hero',
    wing:base?undefined:paint, darkWing:base?undefined:new T.Color(paint).multiplyScalar(.22).getHex(),
    body:({phantom:0xa9bed5,titan:0x53637c,viper:0xb9cee2,aurora:0xe2f7ff,eclipse:0x423f5e})[id],
    engine,
  });
  model.name=ship.name;
  const d=model.userData;
  d.engineTint=new T.Color(engine);
  if (id==='skyblazer') return model;
  const alloy=0x9fb1c7, carbon=0x202c42, steel=0x586881;
  const metal=[], lights=[];
  // Two draw calls cover the fixed hardpoints on both sides.
  function part(geometry,color,x,y,z,rx=0,ry=0,rz=0,lit=false) {
    const g=geometry.index?geometry.toNonIndexed():geometry;
    g.deleteAttribute('uv');
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x,y,z);
    const c=new T.Color(color), colors=new Float32Array(g.attributes.position.count*3);
    for(let j=0;j<colors.length;j+=3) c.toArray(colors,j);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    (lit?lights:metal).push(g);
    if (g!==geometry) geometry.dispose();
  }
  for (const s of [-1,1]) {
    const wing=s>0?d.wingL:d.wingR;
    const panel=(points,y,depth,col,tilt=0)=>{
      const path=new T.Shape(points.map(([x,z])=>new T.Vector2(s*x,z)));
      part(new T.ExtrudeGeometry(path,{depth,bevelSegments:2,bevelSize:.028,bevelThickness:.025}),
        col,0,y,0,Math.PI/2,0,tilt*s);
    };
    const tube=(x,y,z,r1,r2,len,color,lit=false)=>part(new T.CylinderGeometry(r2,r1,len,20),color,x*s,y,z,Math.PI/2,0,0,lit);
    const strip=(x,y,z,w,h,l,color,lit=false)=>part(new T.BoxGeometry(w,h,l),color,s*x,y,z,0,0,0,lit);
    const ring=(x,y,z,r,width,col,lit=false)=>part(new T.TorusGeometry(r,width,8,32),col,s*x,y,z,0,0,0,lit);
    // Tapered nacelle frame. Successive cross sections form a continuous shell.
    const nacelle=(x,y,sections,col)=>{
      const p=[];
      const vertex=([z,w,h],i)=>[s*(x+w*Math.cos(i*Math.PI/4)),y+h*Math.sin(i*Math.PI/4),z];
      for (let j=1;j<sections.length;j++) for (let i=0;i<8;i++) {
        const a=vertex(sections[j-1],i),b=vertex(sections[j-1],i+1);
        const c=vertex(sections[j],i),e=vertex(sections[j],i+1);
        if (s>0) p.push(...a,...b,...c,...c,...b,...e);
        else p.push(...a,...c,...b,...b,...c,...e);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.computeVertexNormals();
      part(g,col,0,0,0);
    };
    const nozzle=(x,y,z,r)=>{
      tube(x,y,z,r,r*.84,.55,carbon);
      ring(x,y,z+.28,r*.78,.055,alloy);
      ring(x,y,z+.31,r*.56,.04,engine,true);
      tube(x,y,z+.3,r*.32,r*.32,.08,engine,true);
    };
    if (id==='phantom') {
      // A cranked foreplane nests below the reversed wing at high bank.
      wing.rotation.y=s*.16;
      panel([[.48,-3.95],[1.05,-3.55],[3.15,-1.64],[1.41,-1.93],[.64,-2.42]],.1,.16,carbon);
      panel([[.74,-3.6],[1.06,-3.44],[2.86,-1.81],[1.24,-2.32]],.16,.07,paint);
      panel([[.84,1.28],[3.38,3.7],[1.8,3.3],[.7,2.63]],.23,.12,paint,.18);
      for(let j=0;j<4;j++) strip(1.25,.57,1.32+j*.19,.33,.05,.07,engine,true);
      nozzle(1.48,.17,3,.36);
    } else if (id==='titan') {
      wing.scale.z=1.18;
      wing.scale.x*=.87;
      wing.rotation.y=-s*.09;
      nacelle(3.05,.21,[[-.91,.34,.25],[-.53,.53,.48],[.22,.62,.6],[2.91,.68,.63],[3.81,.5,.49]],carbon);
      nacelle(3.05,.21,[[-.49,.54,.49],[.22,.635,.615],[2.64,.685,.645]],paint);
      tube(3.05,.21,-.87,.28,.32,.13,steel);
      ring(3.05,.21,-.94,.186,.036,engine,true);
      for (let i=0;i<5;i++) strip(3.05,.811+i*.005,.43+i*.32,.43,.07,.18,steel);
      strip(3.05,.865,2.4,.36,.028,.06,engine,true);
      nozzle(3.05,.21,3.94,.47);
      panel([[.84,-2.16],[2.2,-.45],[5.25,2.8],[4.52,3.78],[1.05,3.42]],.13,.46,steel);
      panel([[1.14,-1.7],[2.26,-.05],[3.76,1.55],[2.25,2.94],[1,2.38]],.28,.12,carbon);
      panel([[1.44,-1.02],[2.12,-.02],[2.98,1.07],[1.63,.43]],.36,.1,paint);
      tube(2,.27,1.76,.5,.64,3.44,alloy);
      tube(2,.27,.02,.38,.51,.35,carbon);
      for(let j=0;j<6;j++) strip(2,.86,1.22+j*.28,.48,.11,.16,j%3?steel:paint);
      nozzle(2,.27,3.53,.62);
    } else if (id==='viper') {
      panel([[.8,-1.95],[3.2,.15],[4.56,2.92],[1,2.07]],.03,.22,carbon);
      for(let j=0;j<3;j++){
        const x=1.86+j*.44,z=.67+j*.53;
        tube(x,.32,z,.24,.23,2.76,steel);
        tube(x,.32,z-1.57,.05,.215,.49,paint);
        ring(x,.32,z-1.34,.205,.04,alloy);
        nozzle(x,.32,z+1.34,.235);
        strip(x,.545,z,.093,.052,2.24,paint);
      }
      wing.rotation.y=-s*.11;
    } else if (id==='aurora') {
      wing.rotation.y=s*.21;
      wing.userData.baseRotZ=wing.rotation.z=s*.16;
      panel([[.94,-2.73],[2.62,-.64],[3.34,2.66],[1.44,3.65],[1.02,1.42]],.14,.17,alloy);
      panel([[1.15,-2.11],[2.24,-.54],[2.39,1.2],[1.41,.14]],.2,.1,paint);
      for(const [z,r] of [[1.7,.72],[2.14,.87],[2.58,.73]]){
        ring(2.28,.32,z,r,.115,steel);
        ring(2.28,.32,z+.085,r-.047,.05,engine,true);
      }
      // Each turbine is batched into a single moving rotor.
      const blades=[];
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        const blade=new T.BoxGeometry(.105,.48,.08);
        blade.rotateY(.64); blade.translate(0,.49,0); blade.rotateZ(a);
        blades.push(blade);
      }
      const rotor=new T.Mesh(mergeGeometries(blades),new T.MeshStandardMaterial({
        color:0x9fe3ff,emissive:engine,emissiveIntensity:.36,metalness:.52,roughness:.32,
      }));
      blades.forEach(g=>g.dispose());
      rotor.position.set(s*2.28,.32,2.14);
      d.hull.add(rotor);
      (d.rotors??=[]).push(rotor);
      ring(2.28,.32,1.55,.7,.047,engine,true);
      tube(2.28,.32,1.4,.2,.32,2.3,carbon);
      nozzle(2.28,.32,2.59,.38);
    } else if (id==='eclipse') {
      wing.rotation.y=-s*.26;
      wing.userData.baseRotZ=wing.rotation.z=-s*.10;
      panel([[.8,-3.26],[1.36,-2.2],[3.88,1.6],[4.92,4.32],[1.36,2.32]],.07,.24,carbon);
      panel([[1.46,-1.76],[3.21,.99],[4.72,4.02],[2.97,2.29]],.17,.09,paint);
      for(const x of [1.56,1.94]){
        tube(x,.27,-.4,.13,.205,6.2,steel);
        tube(x,.27,-3.75,.087,.136,.62,carbon);
        strip(x,.463,-.5,.086,.061,5.8,engine,true);
        for(let j=0;j<5;j++) ring(x,.27,.4+j*.31,.215,.049,j===2?paint:alloy);
      }
      panel([[1.04,1.05],[2.47,4.45],[1.15,3.76]],-.21,.145,paint,.7);
    }
  }
  for (const [chunks,material] of [
    [metal,new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.36})],
    [lights,new T.MeshBasicMaterial({vertexColors:true})],
  ]) {
    const geometry=mergeGeometries(chunks);
    for(const g of chunks) g.dispose();
    const part=new T.Mesh(geometry,material);
    part.name=ship.code+(chunks===metal?' airframe':' emitters');
    d.hull.add(part);
  }
  return model;
}

export function spinRotors(data,time) {
  if (!data.rotors) return;
  data.rotors[0].rotation.z=time;
  data.rotors[1].rotation.z=-time;
}
