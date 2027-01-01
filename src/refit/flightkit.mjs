import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FlightAlloy } from './alloy.mjs';
import { machine } from './machining.mjs';
import { paintedMesh } from './packedMesh.mjs';
import { parts as precision } from './precisionData.mjs';
import { parts as flightworks } from './flightworksData.mjs';
import { colors, parts } from './flightkitData.mjs';

const steel=0x586e84,carbon=0x132031,edge=0xb9cddd,copper=0xdaa051;
const finish=new FlightAlloy(4.3);
finish.side=T.DoubleSide;
finish.userData.shared=true;

export function flightKit(wing,body,trim){
  const palette=colors.map(hex=>new T.Color('#'+hex));
  palette[7].setHex(wing);
  palette[8].setHex(body);
  palette[9].setHex(trim);
  const meshes=new Map();
  return function mount(parent,name,x,y,z,side=1){
    if(!meshes.has(name)){
      const geo=paintedMesh(parts[name]??flightworks[name]??precision[name],palette);
      // The two articulated nozzles bypass fuseSkin. They share one
      // airframe-local buffer, released once when that aircraft retires.
      if(name==='Vector')geo.userData.shared=false;
      meshes.set(name,geo);
    }
    const m=new T.Mesh(meshes.get(name),finish);
    m.name=name;
    m.position.set(x,y,z);
    m.scale.x=side;
    parent.add(m);
    return m;
  };
}

// Blender stores the armour strip as span fraction, relief and chord
// fraction. Fit its bolts and slats to the same camber as the flying wing.
function wingSkin(p,i,u,v,height,span,sweep,chord) {
  const camber=.014*(1-4*v*v);
  const depth=.112*(1-.45*u)*(.38+.62*Math.sqrt(Math.max(0,1-4*v*v)));
  p.setXYZ(i,span*u,camber+depth+height,sweep*u+chord*(1-.54*u)*v);
}

export function leadingEdge(holder,mount,span,sweep,chord) {
  const strip=mount(holder,'Spar',0,0,0);
  const geo=strip.geometry.clone(),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    wingSkin(p,i,p.getX(i),p.getZ(i),p.getY(i),span,sweep,chord);
  }
  geo.computeVertexNormals();
  strip.geometry=geo;
  return strip;
}

const fittings={
  hero:'Lead stabiliser', hunter:'Vega probe', escort:'Nova cooler', ace:'Kit split fin'
};

export function wingHardware(holder,mount,span,sweep,chord,variant){
  const name=fittings[variant];
  if(!name)return;
  // The escort's inboard nacelle already fills the gill bay.
  if(variant!=='escort'){
    const panel=mount(holder,'Wing gill',0,0,0);
    const geo=panel.geometry.clone(),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=.568+.093*p.getX(i),v=-.028-.232*p.getY(i);
      wingSkin(p,i,u,v,p.getZ(i),span,sweep,chord);
    }
    geo.computeVertexNormals();
    panel.geometry=geo;
  }
  const u=variant==='escort'?.775:.832;
  // Align the socket with the wing. The probe axis remains parallel
  // to the fuselage on both positive and negative sweep.
  return mount(holder,name,span*u,.083,sweep*u-.014);
}

// Keep controls hinged along the actual swept trailing edge. Even with
// full differential deflection both ends of the pin stay in the wing.
export function controlSurface(span,sweep,chord,paint){
  const t=.56, slope=(sweep-.27*chord)/span;
  const pivot=new T.Group();
  pivot.name='Aileron hinge';
  pivot.position.set(span*t,0,.5*chord+t*(sweep-.27*chord));
  pivot.rotation.order='YXZ';
  pivot.rotation.y=-Math.atan(slope);
  const w=.18*span*Math.hypot(1,slope);
  const surface=machine('Aileron '+[span,sweep,chord,paint].join('/'),({slab,pipe,box})=>{
    // Modelled in XY and turned onto the wing's XZ plane.
    slab(carbon,[[-w,0],[w,0],[w-.05,.293],[w-.23,.371],[-w+.11,.467]],0,.135);
    slab(paint,[[-w+.09,.141],[w-.11,.095],[w-.15,.29],[w-.24,.38],[-w+.11,.47]],0,.148);
    for(let i=0;i<4;i++){
      const x=-w+(i+.25)*w*.5;
      pipe(i===1?copper:steel,[x,0,0],[x+.32*w,0,0],.091,8);
      box(steel,x+.14*w,.09,0,.047,.156,.165);
    }
    for(let j=0;j<2;j++)box(edge,.46*w+.106*j,.241,0,.058,.233,.157,-.4);
  });
  surface.rotation.x=Math.PI*.5;
  pivot.add(surface);
  return pivot;
}

export function upperDeck(variant,wing){
  return machine('Crown rails '+variant+wing,({box,pipe,pin,hoop,cable})=>{
    for(const s of [-1,1]){
      // Reinforced cockpit sill. The upper rail follows the glass section.
      const rail=[];
      for(let i=0;i<=12;i++){
        const a=.14+2.85*i/12;
        rail.push([s*.613*Math.sin(a),.767,-1.22+1.36*Math.cos(a)]);
      }
      cable(steel,rail,.052);
      cable(edge,[[s*.48,.51,-2.33],[s*.739,.492,-1.06],[s*.835,.507,.12]],.035);
      for(let j=0;j<5;j++){
        const a=.55+j*.51;
        const x=s*.614*Math.sin(a),z=-1.22+1.355*Math.cos(a);
        pipe(j===0?copper:carbon,[x,.774,z],[x,.852,z],.033,6);
      }
      // Cut-outs on the shoulder's cooling bank and insulated cross feed.
      box(carbon,s*.723,.32,2.81,.39,.71,.91,s*.16);
      for(let j=0;j<4;j++)box(j<3?steel:copper,s*.756,.236+j*.127,3.29,.377,.044,.084,s*.16);
      cable(copper,[[s*.47,.613,2.65],[s*.592,.73,3.13],[s*.79,.477,3.71],[s*.96,.267,3.83]],.046);
      if(variant==='hunter'||variant==='rival'){
        pipe(steel,[s*.53,.072,-3.77],[s*1.61,.04,-2.91],.093,7,.038);
        pipe(carbon,[s*1.59,.05,-2.96],[s*1.59,.04,-3.43],.052,8,.019);
      }
    }
    for(let i=0;i<6;i++){
      const y=.59+i*.061;
      box(i%3?steel:carbon,0,y,2.72,.858-i*.042,.039,.147);
    }
    if(variant==='escort'){
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        pipe(i%3?steel:copper,[.2*Math.cos(a),1.21,1.65+.2*Math.sin(a)],
          [.657*Math.cos(a),1.21,1.65+.657*Math.sin(a)],.024);
      }
      pipe(steel,[0,1.16,1.65],[0,1.31,1.65],.213,16,.138);
    }
    if(variant==='ace'){
      for(const s of [-1,1]){
        hoop(steel,s*.68,.95,3.545,.221,.087,.131,20);
        hoop(copper,s*.68,.95,3.608,.217,.034,.042,20);
        for(let i=0;i<5;i++)pin(carbon,s*.68+.22*Math.cos(1.257*i),.95+.22*Math.sin(1.257*i),3.6,.023,.04,5);
      }
    }
  });
}

// Colour the fixed structure once in its own local frame. Retain painted
// panels and UVs, never merge a hinge, a light, a glass pane or a moving rig.
export function fuseSkin(parent,panels=[]){
  const batches=new Map();
  for(const o of parent.children){
    if(!o.isMesh || o.children.length || !o.visible)continue;
    const m=o.material;
    if(!panels.includes(o) && !(m instanceof FlightAlloy) && !(m.isMeshToonMaterial && !m.transparent && m.emissive.getHex()===0))continue;
    const key=m.map;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(o);
  }
  for(const [map,list] of batches){
    if(list.length<2)continue;
    const chunks=[];
    for(const o of list){
      o.updateMatrix();
      const src=o.geometry;
      const g=src.index?src.toNonIndexed():src.clone();
      if(!map)g.deleteAttribute('uv');
      if(!g.attributes.color){
        const colors=new Float32Array(g.attributes.position.count*3);
        for(let j=0;j<colors.length;j+=3)o.material.color.toArray(colors,j);
        g.setAttribute('color',new T.BufferAttribute(colors,3));
      }
      if(o.matrix.determinant()<0){
        for(const attr of Object.values(g.attributes)){
          const a=attr.array,n=attr.itemSize;
          for(let i=0;i<a.length;i+=n*3)for(let k=i;k<i+n;k++){
            const v=a[k];a[k]=a[k+n];a[k+n]=v;
          }
        }
      }
      chunks.push(g.applyMatrix4(o.matrix));
    }
    const geo=mergeGeometries(chunks);
    const material=map?new FlightAlloy(4.3):finish;
    if(map){
      material.map=map;
      material.normalMap=list[0].material.normalMap;
      material.normalScale.copy(list[0].material.normalScale);
    }
    const panel=new T.Mesh(geo,material);
    panel.name=map?'Painted skin':'Flight hardware';
    parent.remove(...list);
    parent.add(panel);
  }
}

// Uneven gaps and small index marks make the rotation visible head-on.
export function deflector(){
  return machine('Deflector field',({hoop,box})=>{
    const segment=Math.PI/3;
    for(let i=0;i<6;i++){
      const a=i*segment;
      hoop(0xff3359,0,0,0,4.4,.194,.168,13,a+.043,segment-.103);
      hoop(0xff5b85,0,0,.073,4.68,.058,.071,9,a+.18,segment*.631);
      hoop(0x77daff,0,0,-.12,4.17,.066,.068,5,a+.063,.26);
      for(let j=0;j<3;j++){
        const b=a+.063*j;
        box(j?0xff4356:0xff9b97,4.421*Math.cos(b),4.421*Math.sin(b),0,.69-j*.171,.086,.25,b+.22);
      }
    }
  }).geometry;
}
