import * as T from 'three';
import {animalMesh} from '../world/wildlife.mjs';
import {mineral,shard} from '../world/hazards.mjs';
import {plasma} from '../world/meteorShowers.mjs';

const up=new T.Vector3(0,1,0),tail=new T.Vector3();

// One shared animal geometry and three reusable entries per arena.
// All transforms (including the wing beat) come from the flight solver.
export class CrossingView {
  constructor(scene,flight){
    this.clock={value:0};
    const rock=shard(),heat=mineral({clock:this.clock,mode:{value:2}});
    const cone=new T.ConeGeometry(1,1,24,10,true).translate(0,.5,0);
    const plume=plasma(this.clock);
    this.stones=flight.lanes.map(()=>{
      const core=new T.Mesh(rock,heat),wake=new T.Mesh(cone,plume);
      scene.add(core,wake);
      return {core,wake};
    });
    this.animal=animalMesh(flight.route.kind);
    this.animal.scale.copy(flight.size);
    scene.add(this.animal);
  }
  update(m){
    const f=m.encounters;
    this.clock.value=m.time;
    const mesh=this.animal;
    mesh.visible=f.active&&f.beast;
    if(mesh.visible){
      mesh.position.copy(f.lanes[0].pos);
      mesh.quaternion.copy(f.rotation);
      mesh.morphTargetInfluences[0]=f.sin;
      mesh.morphTargetInfluences[1]=f.cos;
    }
    for(let i=0;i<this.stones.length;i++){
      const {core,wake}=this.stones[i],o=f.lanes[i];
      core.visible=wake.visible=f.active&&!f.beast&&o.live;
      if(!core.visible)continue;
      core.position.copy(o.pos);core.scale.setScalar(o.radius);
      core.rotation.set(m.time*1.8,i+m.time*(.9+i*.42),m.time*.63);
      wake.position.copy(o.pos);
      tail.copy(o.vel).normalize().negate();
      wake.quaternion.setFromUnitVectors(up,tail);
      const r=o.radius*1.38;
      wake.scale.set(r,o.radius*4.2+o.vel.length()*.24,r);
    }
  }
}
