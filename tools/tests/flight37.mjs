import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {parts} from '../../src/refit/skyworksData.mjs';
import {casting} from '../../src/refit/workshop.mjs';
import {flightEnemy} from '../../src/refit/squadron.mjs';
import {BossArsenal} from '../../src/entities/bossArsenal.mjs';
import {specials} from '../../src/entities/volley.mjs';
import {GroundWash} from '../../src/refit/groundWash.mjs';
import {Landscape} from '../../src/world/frontier.mjs';
import {beacon,aqueduct,sunGate,chimneys,gantry,iceSpurs} from '../../src/world/monuments.mjs';

const vector=new T.Vector3();
function checkNormals(n){
  for(let i=0;i<n.count;i++)assert(vector.fromBufferAttribute(n,i).lengthSq()>.98);
}

test('Every Blender part has finite coloured triangles and non-degenerate normals',()=>{
  assert.equal(Object.keys(parts).length,16);
  for(const key of Object.keys(parts)){
    const {position,normal,color}=casting(key).attributes;
    assert.equal(position.count%3,0);
    assert.equal(position.count,color.count);
    assert(position.array.every(Number.isFinite) && color.array.every(Number.isFinite));
    checkNormals(normal);
  }
});

test('Flight hardware shares both poses but not the trigger between cloned aircraft',()=>{
  const fighters=['drone','ray','lancer','strafer','fighter','harrier','sniper','bomber','seeker','phantom','skytalon','scout','relaydrone'];
  for(const type of fighters){
    const a=flightEnemy(type,{size:20,glow:0xe57839},()=>new T.Sprite());
    const panel=a.getObjectByName('Deployable covers');
    const other=a.clone(true).getObjectByName(panel.name);
    assert.equal(other.geometry,panel.geometry);
    panel.morphTargetInfluences[0]=1;
    assert.equal(other.morphTargetInfluences[0],0);
    const {attributes,morphAttributes}=panel.geometry;
    const moved=morphAttributes.position[0];
    assert.equal(moved.count,attributes.position.count);
    checkNormals(morphAttributes.normal[0]);
    assert(moved.array.every(Number.isFinite));
    assert(moved.array.some((x,i)=>Math.abs(x-attributes.position.array[i])>.25),type);
  }
});

test('All nine batteries articulate around fixed hinges and discharge only at actual firing points',()=>{
  for(const [id,spec] of Object.entries(specials)){
    const wave=+id;
    const group=new T.Group(),scene=new T.Scene();
    scene.add(group);
    group.position.set(2,57,-193);
    const core={active:true,alive:true,radius:5,worldPos:out=>out.copy(group.position)};
    const boss={group,scene,core,weakpoints:[core],time:0,phase:3,fireCd:0,spawnCd:0,
      specialCd:spec.warm,_broadsideFx(){}};
    const gun=new BossArsenal(boss,wave);
    const parts=gun.rig.pair.map(o=>o.getObjectByName('Radiator petals'));
    const initial=parts[0].instanceMatrix.array.slice(),port=gun.rig.port.clone();
    const shots=[];
    const game={player:{x:8,y:30},_bossPhaseNum:3,hud:{setVolley(){}},
      particles:{weaponTelegraph(){}},proj:{fireEnemy(point){shots.push(point.clone());}}};
    for(let j=0;j<Math.ceil(60*spec.warm)+2;j++){
      group.rotation.z=.15*Math.sin(j*.05);
      boss.time+=1/60;
      gun.update(1/60,game,20);
      assert(gun.arcs.mesh.count<=3);
      if(j===30){
        assert(gun.arcs.mesh.visible);
        for(const part of parts){
          const a=part.instanceMatrix.array;
          assert(a.every(Number.isFinite));
          assert.notDeepEqual(a,initial);
          for(let k=12;k<a.length;k+=16)assert.deepEqual(a.slice(k,k+3),initial.slice(k,k+3));
        }
      }
      if(shots.length)break;
    }
    assert(gun.rig.port.equals(port));
    assert(shots.length>0,wave);
    const flashes=gun.arcs.slots.filter(s=>s.kick>0);
    for(const shot of shots)assert(flashes.some(s=>s.at.distanceToSquared(shot)<1e-8),wave);
    boss.offscreen=true;
    gun.update(1/60,game,20);
    assert.equal(gun.arcs.mesh.count,0);
    assert.equal(gun.fx.visible,false);
    gun.destroy();
    assert.equal(gun.fx.parent,null);
  }
});

test('Six landmarks stay in a single non-colliding batch outside the course on both banks',()=>{
  for(const sign of [-1,1]){
    const sites=[
      g=>beacon(g,270*sign,51,-145,.3),
      g=>aqueduct(g,257*sign,125,-145,sign),
      g=>chimneys(g,271*sign,123,-170,sign,.72),
      g=>sunGate(g,271*sign,99,-150,sign,2.1),
      g=>{iceSpurs(g,378*sign,0,-145,.45);gantry(g,378*sign,193,-145,97,sign,1,false);},
      g=>gantry(g,402*sign,86,-155,122,sign,.6,true),
    ];
    for(const build of sites){
      const group=new T.Group(),g=new Landscape(9);
      build(g);
      g.finish(group,new T.MeshBasicMaterial());
      assert.equal(group.children.length,1);
      const m=group.children[0];
      assert(m.userData.noCollide);
      const {attributes,index}=m.geometry;
      assert(attributes.kind.array.includes(11));
      for(const attribute of Object.values(attributes)){
        assert.equal(attribute.count,attributes.position.count);
        assert(attribute.array.every(Number.isFinite));
      }
      assert(index.array.every(i=>i<attributes.position.count));
      for(let k=0;k<attributes.position.count;k++)assert(attributes.position.getX(k)*sign>225);
    }
  }
});

test('Wing wash follows scroll speed, separates on climb and never crosses into orbit',()=>{
  for(const fps of [30,60,120]){
    const w=new GroundWash(),dt=1/fps;
    const ship={x:0,y:4,mesh:{position:{z:-20}}};
    for(let j=0;j<fps;j++){
      ship.x+=dt*12;
      w.advance(dt,67,ship,'water');
    }
    assert(w.visible);
    const tail=w.path[w.head],z=tail.z;
    ship.y=18;w.advance(dt,43,ship,'water');
    assert(Math.abs(tail.z-z-dt*43)<1e-6);
    ship.y=4;w.advance(dt,43,ship,'water');
    assert(w.path[w.head].cut);
    for(let j=0;j<fps;j++)w.advance(dt,46,ship,'orbit');
    assert(!w.visible);
    assert.equal(w.geometry.drawRange.count,0);
  }
});

test('Spray reuses bounded rings, reduces tessellation on mobile and clears between waves',()=>{
  const w=new GroundWash();
  w.burst(1,-75,'ice');w.burst(1,-75,'rock');
  assert.equal(w.next,0);
  for(let i=0;i<42;i++)w.burst(i,-86,i%2?'lava':'water',true);
  const cap=w.geometry.attributes.position.count;
  const index=w.geometry.index;
  w.advance(.02,50,null,null);
  const full=w.geometry.drawRange.count;
  assert(full>0 && full<=index.count);
  assert(index.array.subarray(0,full).every(i=>i<cap));
  assert(w.geometry.attributes.position.array.every(Number.isFinite));
  assert.equal(w.hits[0].z,-85);
  w.advance(.02,50,null,null,.45);
  assert.equal(w.geometry.drawRange.count*2,full);
  w.clearWash();
  w.advance(.01,50,null,null);
  assert(!w.visible);
  assert.equal(w.geometry.drawRange.count,0);
});
