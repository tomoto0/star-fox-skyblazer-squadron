import * as T from 'three';
import { observatory, surveyCraft } from './fieldStations.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadingApron, gantries, opsWorks, serviceDrum, integrateWorks, forkMount } from './utilityWorks.mjs';
import { shell } from '../refit/polarFleet.mjs';
import { radarDish, shieldBattery } from './relay.mjs';

const dark=0x142032, shadow=0x060d16, iron=0x3d5266, silver=0x93a5a9;
const paint=0xd5d6c3, stripe=0xec5f22, light=0x69edff, lamp=0xffa641;
const sides=[-1,1];

// The airlock is recessed into the end, with a folded sliding door,
// an exposed maintenance trench and a pair of blast deflectors.
function airlock(panel,neon,side,w) {
  panel(shadow,0,3.4,side*6.83,w*2,5.6,.52);
  panel(iron,0,.61,side*7.2,w*2,.28,2.55);
  for(let j=-4;j<=4;j++){
    panel(j%2?dark:iron,j*w*.205,3.65,side*7.14,w*.185,4.56,.23);
    panel(silver,j*w*.205,4.95,side*7.28,w*.15,.095,.085);
    if(Math.abs(j)<3)neon(light,j*w*.21,4.27,side*7.27,w*.16,.21,.135);
  }
  for(const s of sides) {
    panel(paint,s*w,3.59,side*7.19,.59,6.28,1.27);
    panel(iron,s*w*.79,1.62,side*7.49,.43,2.16,1.34);
    for(let j=0;j<4;j++)panel(j%2?stripe:dark,s*w,1.6+.56*j,side*7.87,.58,.33,.11,.44);
    neon(lamp,s*w*.85,.85,side*8.31,.26,.15,.18);
  }
  // Sliding rails, cross braces, door sill and suspended task lights.
  for(let j=-4;j<=4;j++){
    const x=j*w*.205;
    panel(dark,x,2.52,side*7.29,w*.16,2.39,.09);
    panel(iron,x,2.51,side*7.36,.092,2.34,.086,j%2?.25:-.25);
    panel(iron,x,1.17,side*7.32,w*.16,.18,.1);
    panel(j%2?stripe:dark,x,.79,side*7.94,w*.2,.095,.56,0,0,.19*side);
    panel(j%2?dark:silver,x,6.34,side*8.2,.49,.25,.11);
  }
  for(const s of sides) {
    panel(iron,s*5.43,3.31,side*6.78,1.44,5.5,.52);
    for(let j=0;j<8;j++){
      panel(silver,s*5.43,2.8+j*.32,side*7.11,1.25,.16,.38,0,side*.43);
    }
    panel(dark,s*3.52,5.85,side*7.85,1.17,.36,.76);
    neon(light,s*3.52,5.66,side*8.06,.85,.12,.33);
    panel(iron,s*2.86,3.56,side*7.48,.11,4.94,.19);
  }
  panel(silver,0,6.31,side*7.36,w*2+.59,.53,1.6);
  neon(lamp,0,5.92,side*7.81,w*.87,.18,.12);
}

function hangar(round) {
  const hall=shell(round?'Arched repair hall':'Hardened flight shelter',({panel,neon})=>{
    panel(dark,0,.32,0,17,.72,15.83);
    panel(iron,0,3.34,0,14.5,5.8,13.3);
    for(const s of sides) {
      airlock(panel,neon,s,4.37);
      for(let j=-3;j<=3;j++) {
        panel(silver,s*7.44,3.46,j*2.12,.48,5.71,1.82);
        panel(iron,s*7.78,2.07,j*2.12,.63,3.46,.59,-s*.23);
        panel(dark,s*7.76,4.97,j*2.12,.28,.97,1.86);
        neon((j+3)%3?light:lamp,s*7.94,5,j*2.12,.12,.42,1.51);
        panel(j===0?stripe:paint,s*6.38,6.88,j*2.12,3.33,.56,2.02,-s*.59);
        panel(iron,s*5.12,7.85,j*2.12,.37,.36,2.11);
      }
      panel(iron,s*6.02,7.75,0,.25,.31,15.1);
      for(const z of [-6.61,6.61]) {
        panel(iron,s*7.28,7.19,z,.26,3.17,.26);
        neon(stripe,s*7.28,8.82,z,.34,.36,.34);
      }
    }
    // Roof access ladder with a balustrade, conduits and two vent boxes.
    for(const s of sides){
      panel(dark,s*7.98,3.83,0,.41,.36,14.3);
      panel(stripe,s*8.19,3.86,0,.12,.11,14.3);
      for(const h of [4.2,5.79])panel(silver,s*8.08,h,0,.17,.13,14.4);
      for(let k=-3;k<=3;k++){
        panel(iron,s*8.09,4.92,k*2.13,.19,2.01,.16);
        panel(paint,s*6.41,1.07,k*2.13,1.75,.84,1.81,0,0,s*.16);
      }
      panel(iron,-5.38+s*.51,4.36,7.41,.124,8.18,.17);
      panel(silver,s*5.1,8.34,0,.14,.12,14.67);
      for(let k=-3;k<=3;k++)panel(iron,s*5.1,7.99,k*2.34,.12,.82,.14);
    }
    for(let j=0;j<17;j++)panel(silver,-5.38,.74+j*.443,7.49,1.02,.081,.11);
    if(round) {
      for(let k=-5;k<=5;k++) {
        const a=k*.218;
        panel(k%4?paint:iron,5.29*Math.sin(a),5.16+5.29*Math.cos(a),0,1.27,.55,14.5,-a);
        for(const s of sides)panel(silver,4.2*Math.sin(a),5.16+4.2*Math.cos(a),6.75*s,1.19,2.46,.51,-a);
      }
    }else {
      panel(silver,0,7.69,0,10.48,.83,14.51);
      for(let i=-2;i<=2;i++){
        panel(dark,i*1.72,8.21,0,1.57,.24,12.6);
        for(let j=-5;j<=5;j++)panel(i===2?stripe:iron,i*1.72,8.39,j,1.47,.16,.47,0,.24);
      }
    }
  });
  integrateWorks(hall,gantries(round));
  return hall;
}

// Radial ribs, an observation deck and working warm/cool light circuits.
function tower(name) {
  const hot=name==='reactor';
  const hub=shell('Relay • '+name,({panel,neon,stamp})=>{
    const drum=(y,r,h,c)=>stamp('barrel',c,0,y,0,r,r,h,0,Math.PI/2);
    drum(1,6.35,2,iron);drum(4.36,4.82,5.8,dark);
    drum(6.76,5.1,.63,silver);drum(7.82,4.57,1.6,shadow);drum(9,5.25,.82,paint);
    for(let k=0;k<16;k++) {
      const a=k*Math.PI/8,x=Math.sin(a),z=Math.cos(a);
      panel(k%4?iron:silver,x*4.97,4.18,z*4.97,1.72,4.23,.85,0,0,a);
      panel(k%4?paint:stripe,x*5.47,5.24,z*5.47,1.36,.53,.27,0,0,a);
      neon(k%3?light:lamp,x*4.58,7.79,z*4.58,1.51,.67,.21,0,0,a);
      if(k%2===0) {
        panel(iron,5.56*x,6.16,5.56*z,.23,2.64,.19,0,0,a);
        panel(paint,5.59*x,7.3,5.59*z,4.44,.12,.09,0,0,a);
      }
      if(hot) {
        panel(iron,x*3.25,11.88,z*3.25,.81,5.41,.62,0,0,a);
        neon(lamp,x*3.18,11.82,z*3.18,.43,4.72,.91,0,0,a);
      }
    }
    if(hot) {
      drum(11.81,3.15,5.13,dark);drum(14.6,4.15,.83,silver);drum(15.26,3.36,.85,iron);
      for(const s of sides){
        panel(silver,s*4.24,11.88,0,.42,6.37,.61);
        neon(stripe,s*4.24,15.22,0,.39,.32,.48);
      }
    }else if(name==='radar') {
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,x=Math.sin(a),z=Math.cos(a);
        panel(i%3?iron:stripe,3.89*x,9.48,3.89*z,1.593,.217,1.77,0,0,a);
        panel(silver,3.76*x,9.66,3.76*z,1.194,.223,1.31,0,0,a);
        if(i%3===0)neon(lamp,4.36*x,9.834,4.36*z,.76,.162,.113,0,0,a);
        for(const offset of [-.27,0,.27])panel(iron,(3.75+offset)*x,9.785,(3.75+offset)*z,.854,.075,.126,0,0,a);
        panel(silver,1.592*x,10.85,1.592*z,.18,2.89,.221,0,0,a);
      }
      drum(10.94,1.51,3.18,iron);drum(12.14,2.15,.61,silver);
      for(const s of sides){
        panel(iron,s*1.63,14.11,0,.6,4.14,.64);
        for(let j=0;j<4;j++){
          panel(silver,0,12.81+j*.91,s*.18,3.2,.13,.17,s*.26);
          panel(silver,s*1.63,12.92+j*.91,0,.79,.19,.79);
        }
      }
      drum(15.91,2.02,.55,dark);
      drum(16.12,1.79,.24,stripe);
    }
  });
  integrateWorks(hub,serviceDrum(hot));
  if(name==='radar'){
    const dish=radarDish();
    const swivel=new T.Group();
    swivel.name='Relay azimuth';
    swivel.position.set(0,16.29,0);
    dish.scale.setScalar(1.57);
    dish.position.y=5.15;
    swivel.add(dish,forkMount());
    hub.add(swivel);
  }else if(!hot){
    const gun=shieldBattery();
    gun.position.y=11.32;gun.rotation.y=-.38;hub.add(gun);
  }
  return hub;
}

function commandPost() {
  const building=shell('Transfer concourse',({panel,neon})=>{
    panel(iron,0,1.14,0,15.4,2.31,8.3);
    panel(dark,0,4.65,0,8,5.11,5.9);
    for(let i=-4;i<=4;i++)panel(silver,i*.82,4.66,0,.27,4.85,6.35);
    for(const side of sides) {
      panel(iron,side*6.13,3.81,0,1.42,6.75,5.31,-side*.43);
      panel(stripe,side*6.26,3.94,0,.37,6.48,5.46,-side*.43);
      panel(silver,side*8.71,7.79,0,1.25,3.4,7.51,side*.16);
      for(let i=-6;i<=6;i++){
        neon(i%3?light:lamp,i*1.24,7.94,side*3.59,1.04,.74,.16);
        panel(silver,i*1.24,6.96,side*3.74,1.08,.82,.43);
      }
      for(let j=-3;j<=3;j++)panel(dark,side*9.43,7.75,j,.23,1.9,.37,side*.15);
    }
    panel(shadow,0,7.98,0,16.9,2.06,7.09);
    panel(silver,0,6.59,0,18.4,.6,8.96);
    panel(paint,0,9.38,0,19.5,.78,8.37);
    panel(iron,-3.1,10.48,0,9.17,1.84,5.46);
    for(let j=-4;j<=4;j++)panel(silver,-3+j*.92,11.41,0,.49,.25,5.04);
    for(const s of sides) {
      panel(iron,6+s*.92,11.46,-2,.23,4.8+s,.24);
      neon(stripe,6+s*.92,13.88+s*.5,-2,.32,.39,.32);
    }
  });
  integrateWorks(building,opsWorks());
  return building;
}

// Normalise these shared high-detail meshes in exactly the same way as
// imported props before adding the site foundation and fitting its collider.
export function facility(name) {
  if(name==='aero_station_ring')return observatory();
  if(name==='craft_speedera'||name==='craft_miner')return surveyCraft(name==='craft_miner');
  if(name.startsWith('hangar_'))return hangar(name==='hangar_rounda');
  if(name==='scifi_bridge')return commandPost();
  if(name==='scifi_machine')return tower('reactor');
  if(name.startsWith('satellitedish')||name==='scifi_antenna')return tower('radar');
  if(name.startsWith('turret_'))return tower('defence');
  if(name==='machine_generatorlarge'||name==='rocket_basea')return tower('reactor');
  return null;
}

export function coastalStation(variant) {
  const root=new T.Group();
  root.name='Offshore approach station';
  root.userData.noCollide=true;
  const deck=shell('Flight deck',({panel,neon,stamp})=>{
    // A recessed service level, armoured coolant runs and a trussed
    // recovery crane on the seaward side. Bake into the two deck buffers.
    for(const s of sides){
      panel(dark,0,-6.7,s*25.1,76,.74,5.18);
      panel(silver,0,-5.17,s*27.28,76,.23,.19);
      for(let k=0;k<3;k++){
        const y=-4.4-k*.74;
        stamp('barrel',k===1?stripe:iron,0,y,s*24.88,.37,.37,74,0,0,Math.PI/2);
      }
      for(let k=-6;k<=6;k++){
        const x=k*6;
        panel(iron,x,-5.02,s*25.3,.41,3.31,3.15);
        panel(silver,x,-5.85,s*27.3,.18,1.62,.18);
        panel(k%2?dark:iron,x,-12.92,s*25.14,.49,14.1,.67,s*.41);
        if(k%2===0)neon(lamp,x,-3.74,s*27.11,1.18,.29,.25);
      }
    }
    for(const dx of [-1,1]){
      const x=28+dx*3.5;
      panel(iron,x,13.9,18,.86,17.2,1.11);
      panel(iron,x,12.3,15.6,.75,14.6,.87,0,.31);
      panel(stripe,x,17,18,1.13,2.82,1.32);
      for(let j=0;j<8;j++)panel(silver,x,8.14+j*1.75,18.62,.92,.18,.14);
    }
    panel(shadow,28,21.41,18,10,2.84,4.1);
    panel(stripe,28,23.2,18,10.81,.69,4.64);
    for(const x of [27,29]){
      for(const y of [23.6,26.7])panel(paint,x,y,22,.34,.29,37.2);
      for(let j=0;j<12;j++)panel(j%2?stripe:silver,x,25.16,5.3+j*3.03,.23,4.24,.23,0,j%2?.77:-.77);
      panel(iron,x,20.38,35,.14,6.5,.15);
    }
    panel(iron,28,24.68,6,5.11,5.73,6);
    panel(stripe,28,17.32,35,3.91,1.57,2.44);
    neon(lamp,28,26.7,40.58,2.5,.5,.61);
    panel(dark,0,0,0,82,7,49);
    panel(iron,0,4,0,85,1.8,52);
    panel(silver,0,5,0,84,.57,51);
    for(const s of sides){
      for(let j=-3;j<=3;j++){
        panel(dark,j*11,2.8,s*25.8,10,1.84,.61);
        neon(j%2?light:lamp,j*11,2.8,s*26.21,7.26,.72,.37);
        panel(silver,j*11,6,s*23.64,.46,2.8,.44);
      }
      panel(paint,0,7.31,s*23.64,66,.32,.34);
    }
    for(let j=0;j<4;j++){
      const x=30-j*7;
      stamp('barrel',iron,x,8.1,-18,3,3,6,0,Math.PI/2);
      stamp('barrel',paint,x,10.9,-18,3.2,3.2,.68,0,Math.PI/2);
      stamp('barrel',dark,x,11.32,-18,2.54,2.54,.24,0,Math.PI/2);
    }
    for(const s of sides) {
      // Extend all outboard piles below the lowest shelf. The upper
      // trusses sit just under the deck, with bolted shoes at each tier.
      for(let j=-3;j<=3;j++) {
        const x=j*11,z=s*18;
        panel(iron,x,-43,z,3.55,82,4.62);
        for(let i=0;i<4;i++){
          const y=-4-i*20;
          panel(dark,x,y,z,4.71,2.05,5.62);
          panel(silver,x,y+.89,z,4.86,.38,5.81);
          if(j!==3){
            panel(iron,x+5.5,y-10,z,1.14,22.6,2.1,j%2?.49:-.49);
            panel(dark,x+5.5,y,z,10.76,1.26,3.7);
          }
        }
        panel(stripe,x,-7,z,3.69,1.61,4.69);
      }
      for(let j=-2;j<=2;j++){
        const z=j*8;
        panel(iron,s*39,-43,z,3.25,82,3.2);
        for(let i=0;i<4;i++) {
          const y=-4-i*20;
          panel(silver,s*39,y,z,3.96,1.8,3.96);
          if(j!==2)panel(dark,s*39,y,z+4,3.42,1.21,8);
        }
      }
      for(let j=-4;j<=4;j++){
        const x=8.7*j;
        panel(iron,x,1.62,s*25,5.49,4.87,1.38);
        panel(silver,x,.18,s*25.8,3.72,.58,.67);
        if(j%2===0)neon(lamp,x,3.33,s*25.8,2.46,.61,.35);
      }
      panel(dark,s*37.8,5.38,0,6.41,.13,45);
      for(let j=-6;j<=6;j++) {
        panel(j%2?stripe:paint,s*38,5.49,j*3.22,3.66,.11,1.2,0,0,s*.38);
        panel(iron,s*40,6.29,j*3.43,.4,2.58,.37);
      }
      panel(paint,s*40,7.58,0,.33,.36,42.25);
    }
    for(let j=0;j<10;j++) {
      panel(dark,j*6-27,5.37,17,5.83,.13,9.77);
      neon(lamp,j*6-27,5.53,17,3,.14,.61);
    }
  });
  integrateWorks(deck,loadingApron());
  root.add(deck);
  const dock=hangar(variant===1), radar=tower(variant===2?'reactor':'radar');
  dock.scale.setScalar(2.24);dock.position.set(-14,5.28,-6);
  radar.scale.setScalar(2.14);radar.position.set(23,5.28,-2);
  root.add(dock,radar);
  return root;
}

// Batch local static primitives by material. Imported/shared models are
// immutable. Rotors and holograms keep their own parent and animation.
export function batchSite(root,animated=[]) {
  const moving=new Set(animated),batches=new Map();
  root.updateMatrixWorld(true);
  const inv=new T.Matrix4().copy(root.matrixWorld).invert();
  function collect(o) {
    if(moving.has(o))return;
    if(o.isMesh&&!o.geometry.userData.shared&&!o.material.transparent&&
       !Array.isArray(o.material)&&o.geometry.index&&!o.children.length) {
      let group=batches.get(o.material);
      if(!group)batches.set(o.material,group=[]);
      group.push(o);
    }
    for(const child of o.children)collect(child);
  }
  collect(root);
  const relative=new T.Matrix4();
  for(const [material,items] of batches) {
    if(items.length<2)continue;
    const merged=mergeGeometries(items.map(o=>o.geometry.applyMatrix4(
      relative.multiplyMatrices(inv,o.matrixWorld))));
    for(const o of items){
      o.removeFromParent();
      o.geometry.dispose();
    }
    root.add(new T.Mesh(merged,material));
  }
  return root;
}
