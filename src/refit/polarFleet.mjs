import * as THREE from 'three';
import { FlightAlloy } from './alloy.mjs';
import parts from './polarParts.mjs';

const ink=0x132136, gun=0x36506c, pearl=0xe2f1ed, alloy=0x84afc2;
const rose=0xcd244d, wine=0x701f49, amber=0xff952b, heat=0xff542e, mint=0x36ffee;
const both=[-1,1], tau=Math.PI*2;
const prototypes=new Map(), hardware=new Map();
const paint=new FlightAlloy();
const lamp=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
paint.userData.shared=lamp.userData.shared=true;

// Bake local transforms, including mirrored winding, once per moving part.
// One lit and one emissive draw at most, independent hit flash per aircraft.
export function shell(name,design) {
  if (!prototypes.has(name)) {
    const root=new THREE.Group();
    root.name=name;
    const batches=[[],[]];
    const matrix=new THREE.Matrix4(), quat=new THREE.Quaternion(), v=new THREE.Vector3();
    function stamp(shape,c,x,y,z,w=1,h=1,d=1,roll=0,pitch=0,yaw=0,lit=false) {
      if(!hardware.has(shape)) {
        let g;
        if (shape==='box') g=new THREE.BoxGeometry();
        else if(shape==='barrel') g=new THREE.CylinderGeometry(1,1,1,24).rotateX(Math.PI/2);
        else if(shape==='collar') g=new THREE.TorusGeometry(1,.105,7,36);
        else {
          const [pos,indices]=parts[shape];
          g=new THREE.BufferGeometry();
          g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
          g.setIndex(indices);
        }
        hardware.set(shape,g);
      }
      const g=hardware.get(shape), attr=g.attributes.position, idx=g.index.array;
      const dst=batches[lit?1:0];
      const color=new THREE.Color(c);
      matrix.compose(new THREE.Vector3(x,y,z),quat.setFromEuler(new THREE.Euler(pitch,yaw,roll,'ZYX')),v.set(w,h,d));
      const flip=w*h*d<0;
      for(let i=0;i<idx.length;i++) {
        const j=flip && i%3 ? i+(i%3===1?1:-1):i;
        v.fromBufferAttribute(attr,idx[j]).applyMatrix4(matrix);
        dst.push(v.x,v.y,v.z,color.r,color.g,color.b);
      }
    }
    const panel=(...args)=>stamp('box',...args);
    const neon=(c,x,y,z,w,h,d,roll=0,pitch=0,yaw=0)=>stamp('box',c,x,y,z,w,h,d,roll,pitch,yaw,true);
    const port=(c,x,y,z,r,d,lit=false)=>stamp('barrel',c,x,y,z,r,r,d,0,0,0,lit);
    const trim=(c,x,y,z,r,w=1,lit=false)=>stamp('collar',c,x,y,z,r,r,w,0,0,0,lit);
    design({stamp,panel,neon,port,trim});
    for (const [i,src] of batches.entries()) {
      if(!src.length) continue;
      const pos=[],rgb=[];
      for(let j=0;j<src.length;j+=6) {
        pos.push(src[j],src[j+1],src[j+2]);
        rgb.push(src[j+3],src[j+4],src[j+5]);
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      g.computeVertexNormals();
      g.userData.shared=true;
      const piece=new THREE.Mesh(g,i?lamp:paint);
      piece.name=name+(i?' • lights':' • armour');
      root.add(piece);
    }
    prototypes.set(name,root);
  }
  return prototypes.get(name).clone();
}

export function mount(parent,child,x,y,z,sign=1) {
  parent.add(child);
  child.position.set(x,y,z);
  child.scale.x=sign;
  return child;
}

function flightRig(body,parts,weaver) {
  body.userData.articulate=(time,warning)=>{
    for (const [i,part] of parts.entries()) {
      const s=i===0?-1:1;
      part.rotation.z=s*(weaver ? time*5.7+warning*1.8 : .13+.21*Math.sin(time*4.6)-.57*warning);
    }
  };
  return body;
}

// Split, forward-hooked foils. Their folded silhouette opens just before a burst.
export function buildSkate() {
  const body=shell('Skate • dart',({stamp,port,trim,panel,neon})=>{
    stamp('keel',ink,0,0,0,.29,.32,.29);
    stamp('keel',rose,0,.43,-.28,.255,.29,.265);
    stamp('hood',0x177696,0,1.71,.54,.47,.38,.52,0,.16);
    for(const s of both) {
      stamp('talon',wine,s*.65,-.11,-1.1,s*.39,.59,.65,s*.66);
      panel(alloy,s*1.39,0,1.1,.57,.91,4.7,0,0,-s*.2);
      neon(heat,s*1.46,.22,2.54,.64,.32,2.19,0,0,-s*.2);
    }
    port(ink,0,0,3.7,.98,1.69);
    trim(pearl,0,0,4.5,.91);
    port(heat,0,0,4.59,.76,.14,true);
    trim(mint,0,0,-4.54,.98,1,true);
  });
  const wings=both.map(s=>mount(body,shell('Skate • foil',({stamp,panel,neon})=>{
    stamp('talon',rose,0,0,0,.58,.87,.75);
    stamp('talon',pearl,.15,.26,.09,.53,.78,.72);
    stamp('talon',ink,.27,-.31,-.47,.51,.59,.62);
    for(let i=0;i<3;i++) panel(wine,1.8+i*.54,1.14,-1.16,.22,.17,2.5,0,0,-.26);
    neon(heat,5.36,.53,.77,2.62,.26,.35,0,0,-.37);
  }),s*1.45,.16,.3,s));
  return flightRig(body,wings,false);
}

// Ducted rotors counter-rotate inside stationary annular armour.
export function buildWeaver() {
  const body=shell('Weaver • twin duct',({stamp,port,trim,panel,neon})=>{
    stamp('keel',gun,0,0,0,.39,.55,.23);
    stamp('keel',amber,0,.62,-.28,.36,.48,.225);
    stamp('hood',ink,0,2.56,0,.64,.43,.53);
    panel(ink,0,0,0,14,1.34,2.8);
    for(const s of both) {
      trim(gun,5.9*s,0,0,3.82,14);
      trim(amber,5.9*s,0,1.18,3.7,5);
      trim(mint,5.9*s,0,1.47,3.21,2,true);
      for(let i=0;i<7;i++) {
        const a=(i-3)*.75;
        panel(pearl,s*(5.9+3.79*Math.cos(a)),3.79*Math.sin(a),.2,1,1.48,2.85,s*a);
      }
      port(ink,2*s,-1.3,2.47,.72,3.86);
      port(heat,2*s,-1.3,4.41,.51,.19,true);
    }
    neon(mint,0,.28,3.79,3.1,.44,.7);
  });
  const wheels=both.map(s=>mount(body,shell('Weaver • vanes',({panel,port})=>{
    for(let j=0;j<10;j++) {
      const a=tau*j/10;
      panel(j%2?alloy:pearl,1.76*Math.cos(a),1.76*Math.sin(a),0,2.42,.65,.26,a-.32,.3);
    }
    port(ink,0,0,0,1.1,2.1);
    port(heat,0,0,1.09,.72,.22,true);
  }),s*5.9,0,.22));
  return flightRig(body,wheels,true);
}

export function nightjar() {
  const body=shell('Nightjar • fuselage',({stamp,port,trim,panel,neon})=>{
    // The painted layers terminate at the intake, behind the live lens.
    stamp('keel',ink,0,0,0,1,1,.60);
    stamp('keel',wine,0,.94,-1,.97,1,.64);
    stamp('keel',rose,0,1.95,-1,.88,.87,.61);
    stamp('hood',pearl,0,5.34,2,1.35,1.4,1.35,0,.19);
    stamp('hood',0x133457,0,5.83,2,1.29,1.38,1.29,0,.19);
    stamp('hood',0x257fa3,0,6.21,2.4,1.11,1.28,1.13,0,.19);
    for (const s of both) {
      stamp('scythe',wine,3.6*s,.34,2,s*1.19,1,1,s*.058);
      stamp('scythe',rose,4*s,1.11,2.7,s*1.15,.91,.97,s*.067);
      stamp('scythe',pearl,5*s,1.43,4.11,s*.96,.84,.89,s*.074);
      stamp('scythe',gun,3.7*s,-1.8,-2,s*1.11,.79,1,s*.053);
      stamp('talon',amber,19*s,2.3,-6.3,s*1.43,.82,1,s*.29);
      stamp('talon',rose,7*s,2,-9,s*1.15,1,-1,s*1.04);
      stamp('talon',pearl,7*s,2,-10,s*1.06,1,-.91,s*1.1);
      stamp('keel',ink,16*s,.8,-4,.69,.72,.44);
      stamp('keel',rose,16*s,1.81,-4,.62,.68,.42);
      port(gun,16*s,1.4,0,5.4,13);
      trim(amber,16*s,1.4,5.95,5.1,4);
      port(ink,16*s,1.4,-13.5,4.7,7);
      trim(alloy,16*s,1.4,-16.6,4.34,4);
      // Staggered vanes on the intake, a recessed turbine and a
      // stepped nozzle. All stay in the two fuselage draw calls.
      port(ink,16*s,1.4,6.54,4.73,.26);
      trim(alloy,16*s,1.4,6.93,3.09,1.7);
      port(mint,16*s,1.4,-17.05,3.65,.55,true);
      port(ink,16*s,1.4,-17.36,2.91,.32);
      port(mint,16*s,1.4,-17.62,1.73,.22,true);
      for(let i=0;i<16;i++) {
        const a=tau*i/16, x=Math.cos(a)*s, y=Math.sin(a);
        const tilt=s*(a+.26);
        panel(i%2?alloy:gun,16*s+x*3.87,1.4+y*3.87,6.92,1.52,.62,.46,tilt);
        panel(gun,16*s+x*2.34,1.4+y*2.34,-17.54,1.1,.36,.46,tilt);
        panel(i%4?ink:wine,16*s+x*5.27,1.4+y*5.27,.15,.52,1.45,8.9,s*a);
        if(i%4===0)neon(heat,16*s+x*5.58,1.4+y*5.58,.35,.14,.43,6.9,s*a);
      }
      trim(alloy,16*s,1.4,-3.3,5.26,2);
      panel(ink,19.05*s,-1.28,-9.2,2.5,2.7,8.74,-s*.7);
      panel(amber,19.95*s,-1.98,-9.18,.68,1.38,7.82,-s*.7);
      for(let j=0;j<8;j++) {
        const x=7.4+j*.74;
        panel(ink,s*x,3.44,-1.9,.46,.72,4.42,0,0,-s*.42);
        neon(amber,s*x,3.82,-1.9,.18,.19,2.38,0,0,-s*.42);
      }
      for(let j=0;j<3;j++) {
        const x=23+j*2.15;
        panel(wine,x*s,4.25,-2-j*1.27,1.03,.35,5.3,0,0,-s*.47);
        neon(heat,x*s,4.45,-2-j*1.27,.32,.2,4.87,0,0,-s*.47);
      }
      neon(amber,4.7*s,2.65,8,.41,.62,10,0,.26,-s*.23);
    }
    port(ink,0,.56,9.5,6.43,10);
    trim(pearl,0,.56,14.4,6.16,4);
    port(gun,0,1,-14.3,4.68,5.8);
    trim(heat,0,1,-17.1,4.26,3,true);
    port(ink,0,1,-17.3,3.72,.26);
    trim(alloy,0,1,-17.53,2.94,1.92);
    port(heat,0,1,-17.58,2.07,.27,true);
    for(let j=0;j<12;j++) {
      const a=tau*j/12;
      panel(j%3?gun:amber,5.35*Math.cos(a),.56+5.35*Math.sin(a),14.76,1.04,1.37,.41,a);
    }
  });
  const feathers=both.map(s=>mount(body,shell('Nightjar • airbrake',({stamp})=>{
    for(let j=0;j<3;j++) {
      stamp('talon',j===1?pearl:rose,0,0,-j*2.4,1.23,.8,-.85,0,0,.20*j);
      stamp('talon',wine,.5,-.65,-j*2.42,1.16,.75,-.8,0,0,.20*j);
    }
  }),s*19.18,-1.28,-8.8,s));
  function animate(time,brake) {
    for(const [i,f] of feathers.entries())
      f.rotation.z=(i?1:-1)*(-.24+.1*Math.sin(time*3)-.61*brake);
  }
  return {body,animate};
}

export function coronaEngine() {
  const body=shell('Corona • pressure vessel',({port,trim,panel,neon})=>{
    port(ink,0,0,-15,26,26);
    for(let j=0;j<6;j++) trim(j%2?gun:alloy,0,0,-26+4*j,25-j*.49,10);
    trim(ink,0,0,-5,40,22);
    trim(amber,0,0,-2.6,41,4);
    trim(heat,0,0,-2,38,3,true);
    trim(alloy,0,0,1,24,15);
    trim(ink,0,0,4,19,16);
    trim(heat,0,0,5.4,18,4,true);
    for(let j=0;j<36;j++) {
      const a=tau*j/36, x=Math.cos(a), y=Math.sin(a);
      panel(j%3?gun:pearl,x*40,y*40,-4,8,4.62,9,a);
      panel(ink,x*40,y*40,.56,5.8,3,.8,a);
      neon(amber,x*40,y*40,1.1,4.9,.96,.38,a);
      if(j%3===0) panel(gun,x*32,y*32,-8,16,6,7,a);
      panel(j%2?amber:alloy,x*22,y*22,4,6,2.18,6,a);
    }
    panel(gun,0,0,-4,106,11,12);
    panel(ink,0,0,0,100,7,5);
  });
  const wheel=mount(body,shell('Corona • heliostat petals',({stamp,panel,neon})=>{
    for(let j=0;j<18;j++) {
      const a=j*tau/18,x=Math.cos(a),y=Math.sin(a);
      const length=j%3===0?1.27:1;
      stamp('iris',j%3===0?amber:alloy,40*x,40*y,0,length,1,.84,a,Math.PI/2);
      stamp('iris',ink,41*x,41*y,1.4,length*.88,1,.69,a,Math.PI/2);
      stamp('iris',j%3?0x25748a:rose,43*x,43*y,2.3,length*.76,.85,.62,a,Math.PI/2);
      panel(ink,x*43,y*43,2.7,6,4,3,a);
      neon(heat,x*44,y*44,4.41,3.4,1.7,.41,a);
    }
  }),0,0,-12);
  const rotor=mount(body,shell('Corona • relay bridge',({port,panel,trim,neon})=>{
    for(const s of both){
      panel(ink,s*23,0,0,24,8,10);
      panel(amber,s*22,0,3.5,22,6,4);
      neon(heat,s*22,0,5.8,22,1,.48);
      port(gun,s*31,0,0,10,12);
      trim(pearl,s*31,0,5.94,9,8);
      trim(mint,s*31,0,6.9,8.33,4,true);
    }
  }),0,0,5);
  // Each shutter pivots around its own bearing. The weak point sits in
  // front of the shutter ring, with a live shield while the iris is closed.
  const carriage=mount(body,shell('Corona • sliding reactor',({port,trim})=>{
    port(ink,0,0,7,12,10);
    trim(amber,0,0,12,11,5);
  }),0,0,0);
  const vanes=[];
  for(let i=0;i<10;i++) {
    const a=tau*i/10;
    const blade=mount(carriage,shell('Corona • shutter',({stamp})=>{
      stamp('iris',0x9d5335,0,0,0,.93,.95,.58,0,Math.PI/2);
      stamp('iris',amber,0,0,.65,.90,.96,.49,0,Math.PI/2);
    }),Math.cos(a)*17,Math.sin(a)*17,12);
    vanes.push(blade);
  }
  function animate(t,angle,open) {
    wheel.rotation.z=t*.15;
    rotor.rotation.z=angle;
    // The exposed reactor travels on a short elliptical track. The vanes
    // and the live damage socket move with the complete carriage.
    carriage.position.x=open*10*Math.sin(t*1.87);
    carriage.position.y=open*7*Math.cos(t*1.87);
    for(const [i,blade] of vanes.entries()) blade.rotation.z=tau*i/10+2.98-1.15*open;
  }
  return {body,animate,rotor,carriage};
}
