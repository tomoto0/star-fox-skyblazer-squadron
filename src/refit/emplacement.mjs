import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { assembly } from './workshop.mjs';

const steel=0x596e85, edge=0xb8cbd2, dark=0x243143, coal=0x131e30, brass=0xd58538;
const cache=new Map();

// One vertex-coloured surface for each moving assembly. Bake the rivets,
// cooling ribs and plates once and share their buffers between placements.
function bake(key,build) {
  if (cache.has(key)) return cache.get(key);
  const parts=[];
  function add(g,x,y,z,tint,rx=0,ry=0,rz=0) {
    if (g.index) g=g.toNonIndexed();
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c=new THREE.Color(tint);
    const colors=new Float32Array(3*g.attributes.position.count);
    for (let i=0;i<colors.length;i+=3) c.toArray(colors,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(g);
  }
  const box=(x,y,z,w,h,d,c,r=0,angle=0,bank=0)=>add(
    r ? new RoundedBoxGeometry(w,h,d,1,r) : new THREE.BoxGeometry(w,h,d),
    x,y,z,c,0,angle,bank);
  const disc=(y,r,b,h,c)=>add(new THREE.CylinderGeometry(r,b,h,28),0,y,0,c);
  build(add,box,disc);
  const g=mergeGeometries(parts);
  g.computeBoundingSphere();
  g.userData.shared=true;
  cache.set(key,g);
  return g;
}

// The elevation axis is also the combat pivot. Mounts extend down to
// the shore, not upwards from an invisible target under the water.
export const DECK_HEIGHT=5.45;
export function emplacement(flak) {
  const unit=new THREE.Group(), swivel=new THREE.Group(), cradle=new THREE.Group();
  const slide=new THREE.Group();
  unit.name=flak?'Quad flak platform':'Twin shore battery';
  unit.add(swivel);
  swivel.add(cradle);
  cradle.add(slide);
  const paint=flak?0xb65a29:0x396d94;
  const width=flak?3.05:1.84;
  const count=flak?4:2;
  // Keep the existing five draws and all four local pivot frames.
  const addMesh=(parent,geo,mat=null)=>{
    const part=parent===unit?'Plinth':parent===swivel?'Traverse':parent===cradle?'Cradle':'Barrels';
    const mesh=mat ? new THREE.Mesh(geo,mat) : assembly(part+count,paint,steel,m=>{
      m.stamp(geo,0,0,0);
      const {fit,pipe,cable,box,drum}=m;
      if(parent===unit){
        fit('Traverse',0,-2.362,0,4.297,4.297,1.872,-Math.PI/2);
        if(!flak)fit('Bogie',0,-4.968,6.744,2.376,2.499,1.121);
        for(const s of [-1,1]){
          const a=s*3*Math.PI/8;
          fit('Capacitor bay',6.89*Math.sin(a),-5.29,6.89*Math.cos(a),1.207,1.046,1.58,0,a);
        }
        for(let j=0;j<16;j++){
          const a=j*Math.PI/8,u=Math.cos(a),v=Math.sin(a);
          if(j%(flak?4:2)===0)fit('Abutment',6.01*u,-4.71,6.01*v,1.95,1.39,1.93,0,Math.PI/2-a);
          pipe(dark,[4.35*u,-2.62,4.35*v],[6.36*u,-4.29,6.36*v],.12,7);
          drum(edge,5.71*u,-3.66,5.71*v,.166,.238,6);
          if(j%2)continue;
          const path=[];
          for(let i=0;i<=4;i++){
            const t=a+.14+.124*i;
            path.push([6.614*Math.cos(t),-4.54,6.614*Math.sin(t)]);
          }
          cable(brass,path,.093,6);
        }
      }else if(parent===swivel){
        for(const s of [-1,1]){
          const x=s*(width+1.94);
          fit('Hub',x,0,0,1.123,1.123,.88,0,s*Math.PI/2);
          cable(brass,[[x,-.32,-.31],[x,-1.31,-1.29],[.88*x,-1.53,-1.96],[s*2,-1.75,-2.23]],.092);
          pipe(edge,[x,-1.23,-1.02],[x,-.74,1.41],.146);
        }
      }else if(parent===cradle){
        fit('Rangefinder',0,.696,2.769,1.136,.934,1.048);
        fit('Glacis',0,-.475,2.519,.936,.587,1.115);
        for(const s of [-1,1]){
          const x=s*width;
          fit('Louvre',x,flak?2.08:1.608,-.392,1.418,1.07,1.438);
          for(const d of [-1,1]){
            box(d<0?paint:edge,x+d*.63,.172,-2.82,.451,flak?2.88:1.846,.144);
            pipe(brass,[x+d*.826,.57,2.09],[x+d*.535,.44,3.13],.099);
          }
        }
      }else{
        for(let i=0;i<count;i++){
          const x=(i%2?1:-1)*width,y=flak?(i<2?-.68:.87):.1;
          fit('Muzzle',x,y,6.357,1.141,1.141,1.167);
          fit('Jacket',x,y,4.199,1.069,1.069,1.389);
          fit('Recoil guide',x,y,4.199,1.069,1.069,1.389);
        }
      }
    });
    parent.add(mesh);
    return mesh;
  };
  addMesh(unit,bake('deck',(add,box,disc)=>{
    disc(-5.32,6.45,7.45,1.96,dark);
    disc(-4.39,6.68,6.68,.21,edge);
    disc(-3.86,5.52,6.53,.94,steel);
    disc(-3.18,4.8,5.52,.48,coal);
    disc(-2.72,4.55,4.8,.47,steel);
    disc(-2.36,4,4.24,.29,brass);
    for (let k=0;k<16;k++) {
      const a=Math.PI*k/8,s=Math.sin(a),c=Math.cos(a);
      box(5.69*s,-3.9,5.69*c,2.04,.28,1.48,k%4?dark:brass,0,a);
      box(4.9*s,-3.4,4.9*c,.45,.73,.62,edge,0,a);
      if(k%2===0) box(6.26*s,-5.04,6.26*c,1.16,1.82,1.63,steel,.18,a);
    }
  }));
  addMesh(swivel,bake('yoke'+count,(add,box,disc)=>{
    disc(-1.94,4.35,4.42,.69,steel);
    disc(-1.53,3.9,4.04,.32,coal);
    for (const sign of [-1,1]) {
      const x=sign*(width+1.25);
      box(x,-.69,0,.95,3.47,3.27,steel,.23,0,-sign*.09);
      for (const [r,d,c,offset] of [[1.42,.58,dark,.42],[1.12,.6,edge,.52],[.84,.35,coal,.76],[.45,.28,brass,.86]]) {
        add(new THREE.CylinderGeometry(r,r,d,16),x+sign*offset,0,0,c,0,0,Math.PI/2);
      }
      box(x,.61,-1.42,.4,.87,.62,brass,.1);
    }
  }));
  addMesh(cradle,bake('shell'+count,(add,box)=>{
    box(0,.28,-.2,width*2+1.4,2.87,4.46,dark,.42);
    box(0,1.35,-.31,width*2+1.2,1.02,4.6,paint,.23);
    box(0,.28,2.07,2.16,2.28,.97,steel,.28);
    box(0,.64,2.6,1.7,.76,.38,coal,.14);
    box(0,1.78,-.64,2.48,.46,2.55,dark,.15);
    for(let k=0;k<5;k++) box(0,2.04,-1.47+k*.42,2.1,.16,.19,steel);
    for (const sign of [-1,1]) {
      const x=sign*width;
      box(x,.12,-.47,2.24,flak?3.69:2.67,4.73,paint,.28);
      box(x,.12,1.98,2.19,flak?3.3:2.42,.42,coal,.13);
      box(x,flak?1.95:1.48,-.26,1.88,.18,3.22,edge,.05);
      for (let k=0;k<5;k++) box(x,flak?2.05:1.58,-1.47+k*.52,1.51,.09,.25,dark);
      for(const y of (flak?[-.68,.87]:[.1])) {
        add(new THREE.CylinderGeometry(.79,.89,.68,16),x,y,2.39,steel,Math.PI/2);
      }
    }
  }));
  const ports=[];
  addMesh(slide,bake('bores'+count,(add)=>{
    for (let i=0;i<count;i++) {
      const x=(i%2?1:-1)*width,y=flak?(i<2?-.68:.87):.1;
      // The Blender jacket and muzzle supply the fluting and lip.
      // Keep just the inner liner underneath, with a recessed bore.
      const profile=[[.54,0],[.54,.86],[.473,1.067],[.463,3.49],[.334,3.72],[.306,3.411]];
      const liner=new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),16);
      add(liner,x,y,1.94,dark,Math.PI/2);
    }
  }));
  const light=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const lens=addMesh(slide,bake('beacons'+count,(add,box)=>{
    for(let i=0;i<count;i++) {
      const x=(i%2?1:-1)*width,y=flak?(i<2?-.68:.87):.1;
      add(new THREE.TorusGeometry(.39,.069,6,20),x,y,6.9,0xff7525);
    }
    box(0,.66,2.837,.314,.284,.063,0xffab58,.044);
  }),light);
  for(let i=0;i<count;i++) {
    const port=new THREE.Object3D();
    port.name='Muzzle';
    port.position.set((i%2?1:-1)*width,flak?(i<2?-.68:.87):.1,7.07);
    slide.add(port);
    ports.push(port);
  }
  let next=0, kick=0;
  const muzzle=new THREE.Vector3();
  unit.userData.gunnery={
    track(dt,target,wind) {
      const p=unit.position, dx=target.x-p.x, dz=target.z-p.z;
      const yaw=Math.atan2(dx,dz)-swivel.rotation.y;
      const tilt=Math.max(-1.15,Math.min(.12,-Math.atan2(target.y-p.y,Math.hypot(dx,dz))));
      const ease=1-Math.exp(-10*dt);
      swivel.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*ease;
      cradle.rotation.x+=(tilt-cradle.rotation.x)*ease;
      kick=Math.max(0,kick-dt*5.6);
      slide.position.z=-.78*kick*kick;
      lens.material.color.setScalar(.69+wind*1.4+kick*2.4);
    },
    sight(){return ports[next].getWorldPosition(muzzle);},
    recoil(){ next=(next+1)%count; kick=1; },
  };
  return unit;
}
