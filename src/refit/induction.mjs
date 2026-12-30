import * as T from 'three';
import {casting} from './workshop.mjs';
import {FlightAlloy} from './alloy.mjs';

// The vanes are mounted in the weapon's own reference frame. A positive
// pitch points out of the housing (+Z), away from the moving breech.
// Shape, count, radius of bearing, blade length scale, depth, angular sweep.
const heads={
  3:['Hydrofoil',6,2.21,2.47,3.21,.49],
  6:['Inductor',10,3.46,3.96,4.58,.26],
  9:['Scissor',5,1.88,2.63,3.56,-.58],
  12:['Inductor',8,4.29,2.38,10.54,.14],
};
fullGame: Object.assign(heads,{
  14:['Scissor',6,3.19,4.16,4.79,-.68],
  16:['Inductor',16,46,6.4,3.46,.28],
  18:['Scissor',4,2.43,3.4,5.43,.32],
  21:['Hydrofoil',9,3.01,4.81,8.12,.51],
  26:['Inductor',8,4.02,5.96,9.24,-.55],
});

export function radiators(rig,wave,paint){
  const [key,count,radius,size,z,sweep]=heads[wave];
  const geo=casting(key,paint,0xc5d2e3);
  const metal=new FlightAlloy(1.2);
  metal.side=T.DoubleSide;
  const vanes=rig.pair.map(group=>{
    const leaf=new T.InstancedMesh(geo,metal,count);
    leaf.name='Radiator petals';
    leaf.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // This transform stays inside the boss silhouette. Do not cache a
    // bounding sphere for the folded pose when the vanes can swing out.
    leaf.frustumCulled=false;
    leaf.position.set(wave===12?3.8:0,wave===12?1.6:0,z);
    group.add(leaf);
    return leaf;
  });
  const pose=new T.Object3D();
  pose.rotation.order='ZYX';
  const tint=new T.Color(0x060d1c),hot=new T.Color(wave===9?0xff5211:0xff982d);
  const emitter=new T.Color(rig.tint);
  // Stagger the twist around the bearing, but keep each root on the bolt
  // circle throughout deployment. Never move a gameplay muzzle or hitbox.
  function move(t,charge,kick){
    const open=Math.min(1,charge+kick*.38);
    metal.emissive.copy(tint).lerp(emitter,.17*open*open).lerp(hot,.34*kick);
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count+(wave===12?Math.PI/8:0);
      const cycle=Math.sin(2*a+t*3);
      const flex=open*(.97+.03*cycle);
      pose.position.set(radius*Math.cos(a),radius*Math.sin(a),0);
      pose.rotation.set(.09*cycle+.27*flex,-.82+.78*flex-.29*kick,
        a+sweep*(1.39-flex));
      pose.scale.set(size,size*(wave===16?1.47:.85),size*.77);
      pose.updateMatrix();
      for(const mesh of vanes)mesh.setMatrixAt(i,pose.matrix);
    }
    for(const mesh of vanes)mesh.instanceMatrix.needsUpdate=true;
  }
  move(0,0,0);
  return move;
}
