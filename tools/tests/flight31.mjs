import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { airframeParts, selectPart } from '../../src/refit/salvage.mjs';
import { Debris } from '../../src/core/debris.js';
import { hulls } from '../../src/game/breakup.mjs';
import { buildBattery } from '../../src/refit/bossBattery.mjs';
import { fitMechanisms } from '../../src/refit/bossWorks.mjs';
import { nightjar } from '../../src/refit/polarFleet.mjs';
import { zenithArk } from '../../src/refit/frontierFleet.mjs';
import { WAVES } from '../../src/game/waves.js';
import { Landscape } from '../../src/world/frontier.mjs';
import { meadow, cataract, skerries } from '../../src/world/ecology.mjs';
import { facility } from '../../src/world/airfield.mjs';
import { radarDish, controlBlock } from '../../src/world/relay.mjs';
import { makeCourse } from '../../src/world/course.mjs';
import { buildCourse } from '../../src/world/courseMesh.mjs';

function checkMesh(g) {
  const n=g.attributes.position.count;
  assert(n>0);
  for(const attr of Object.values(g.attributes)){
    assert.equal(attr.count,n);
    assert(attr.array.every(Number.isFinite));
  }
  if(g.index)assert(g.index.array.every(i=>i<n));
}

test('Packed Blender fragments keep nondegenerate faces and distinct heat zones',()=>{
  const parts=airframeParts(), tri=new T.Triangle();
  assert.deepEqual(Object.keys(parts),['armor','board','cowling','glass','pipe','rotor','spar','wing']);
  for(const [id,g] of Object.entries(parts)){
    checkMesh(g);
    const {position,finish}=g.attributes;
    assert.equal(g,airframeParts()[id]);
    assert.equal(position.count%3,0);
    const heat=new Set();
    for(let i=0;i<position.count;i+=3){
      tri.a.fromBufferAttribute(position,i);
      tri.b.fromBufferAttribute(position,i+1);
      tri.c.fromBufferAttribute(position,i+2);
      assert(tri.getArea()>0,id);
      heat.add(finish.getY(i));
    }
    assert(heat.size>=2,id);
  }
  const selected=new Set();
  for(const h of Object.values(hulls))for(let i=0;i<8;i++){
    const part=selectPart(h.family,false,i);
    assert(parts[part]);
    selected.add(part);
  }
  assert.equal(selected.size,Object.keys(parts).length);
  assert.equal(selectPart('ship',true,0),'spar');
  assert.equal(selectPart('magazine',true,0),'armor');
});

test('Fragments inherit paint, cool independently and respect the reduced pool budget',()=>{
  const wreckage=new Debris(new T.Scene());
  const emit=(h,count)=>wreckage.burst(0,43,-180,{hull:h,radius:5,surface:'water',count});
  emit(hulls.lancer,8);
  const [wing,rotor,pipe,glass]=wreckage.active;
  assert.equal(wing.geometry,wreckage.parts.wing);
  assert.equal(wing.material.color.getHex(),hulls.lancer.paint);
  assert.equal(rotor.geometry,wreckage.parts.rotor);
  assert(rotor.userData.ang.z>wing.userData.ang.length());
  assert(glass.userData.drag>pipe.userData.drag);
  wreckage.update(.19);
  emit(hulls.fighter,8);
  const next=wreckage.active[8];
  assert.equal(next.geometry,wing.geometry);
  assert(next.material.emissiveIntensity>wing.material.emissiveIntensity);
  assert.notEqual(next.material.color.getHex(),wing.material.color.getHex());
  wreckage.update(2);
  assert.equal(wreckage.active.length,0);
  wreckage.setBudget(.25);
  emit(hulls.fighter,500);
  assert.equal(wreckage.active.length,wreckage.pool.length/4);
  wreckage.clear();
  assert(wreckage.pool.every(mesh=>!mesh.visible));
});

test('All nine articulated installations leave the live core and shot origins clear',()=>{
  const waves=WAVES.flatMap((spec,w)=>spec?.boss?[w]:[]);
  assert.equal(waves.length,9);
  for(const w of waves){
    const group=new T.Group(),core={obj:new T.Group(),mountRadius:3.1,alive:true,active:true,rotor:new T.Group()};
    group.add(core.obj);
    const boss={group,core,weakpoints:[core]};
    if(w===9){boss.segs=[new T.Group(),new T.Group()];group.add(...boss.segs);}
    const parent=boss.segs?.[0]??group,rig=buildBattery(w,0x81eeff);
    parent.add(...rig.pair);
    const port=m=>m.localToWorld(rig.port.clone());
    rig.animate(1.62,.7,.23);
    const before=rig.pair.map(port);
    const move=fitMechanisms(boss,rig,w);
    core.rotor.rotation.z=1.4;
    move(1.62,.7,.23);
    const chassis=parent.getObjectByName('Armoured chassis');
    assert.equal(chassis.children[0].geometry,chassis.children[1].geometry);
    if(w===9)assert(boss.segs[1].getObjectByName('Articulated heat shield'));
    group.updateMatrixWorld(true);
    const ring=core.obj.children[0];
    const ray=new T.Raycaster(new T.Vector3(0,0,10),new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObject(ring,false).length,0);
    assert(ring.rotation.z<0);
    for(const [i,g] of rig.pair.entries()){
      assert(g.getObjectByName('Drive collar '+w));
      assert(port(g).distanceTo(before[i])<1e-7);
    }
    group.traverse(m=>{if(m.geometry)checkMesh(m.geometry);});
    const stopped=ring.rotation.z;
    core.alive=false;
    core.rotor.rotation.z=3;
    move(2,1,.6);
    assert.equal(ring.rotation.z,stopped);
  }
});

test('Nightjar and Zenith Ark keep all three reactor faces in front of the hull',()=>{
  for(const [rig,w,core,wing] of [
    [nightjar(),18,[0,.56,15.8,5.6],[16,1.4,7.3,4.4]],
    [zenithArk(),26,[0,0,22.4,8.3],[34,0,14.4,6.6]],
  ]){
    const root=rig.body, gun=buildBattery(w,0x8eefee);
    root.add(...gun.pair);
    const move=fitMechanisms({group:root,weakpoints:[]},gun,w);
    for(const wind of [0,.5,1]){
      rig.animate(1.6,wind,wind);
      gun.animate(1.6,wind,0);
      move(1.6,wind,0);
      root.updateMatrixWorld(true);
      for(const [x,y,z,r] of [core,wing,[-wing[0],...wing.slice(1)]]){
        const ray=new T.Raycaster(new T.Vector3(x,y,100),new T.Vector3(0,0,-1));
        ray.far=100-(z+.49*r);
        assert.equal(ray.intersectObject(root,true).length,0,`wave ${w} socket ${x}`);
      }
    }
  }
});

test('Meadow, spray and shoreline detail share one mesh and disappear at range',()=>{
  const grow=()=>{
    const g=new Landscape(718);
    meadow(g,g.detail,85,8,-50,17,22,3);
    cataract(g,g.detail,79,63,-100,1,14,33);
    skerries(g,-85,-33,24,-1,false);
    const root=new T.Group();
    g.finish(root,new T.MeshBasicMaterial());
    assert.equal(root.children.length,1);
    assert(root.children[0].userData.noCollide);
    return root.children[0].geometry;
  };
  const geo=grow();
  checkMesh(geo);
  assert.deepEqual(geo.attributes.position.array,grow().attributes.position.array);
  const split=geo.userData.distant;
  assert(split>0 && split<geo.index.count);
  const kind=i=>geo.attributes.kind.getX(i);
  assert(!geo.index.array.subarray(0,split).some(i=>kind(i)===9));
  assert(geo.index.array.subarray(split).some(i=>kind(i)===9));
  for(const k of [0,1,2,6])assert(geo.attributes.kind.array.includes(k));
});

test('Site machinery shares buffers, independent of its host and radar azimuth',()=>{
  const sites=[['hangar_largea','Launch shelter service level'],['scifi_machine','Coolant distribution'],
    ['scifi_bridge','Concourse stair, platform and pressure risers'],['scifi_antenna','External tower access']];
  for(const [id,part] of sites){
    const a=facility(id).getObjectByName(part);
    const b=facility(id).getObjectByName(part);
    assert.notEqual(a,b);
    assert.equal(a.geometry,b.geometry);
    checkMesh(a.geometry);
  }
  const antenna=radarDish(),feed=antenna.getObjectByName('Parabolic array feed and drive');
  assert.equal(feed.parent,antenna);
  checkMesh(feed.geometry);
  checkMesh(controlBlock().getObjectByName('Relay generator and escape ladder').geometry);
});

test('No threshold or overhead cable crosses the inner flight lanes in any wave',()=>{
  const ray=new T.Raycaster(),direction=new T.Vector3(),origin=new T.Vector3();
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  for(let w=1;w<=26;w++){
    const course=makeCourse(w),root=buildCourse(course,WAVES[w].zone.rock,mat);
    root.updateMatrixWorld(true);
    for(const p of course.sections){
      const body=p.group.getObjectByName('Passage');
      for(const [dx,dy] of [[0,0],[-.45,0],[.45,0],[0,.45],[0,-.45]]){
        for(let j=0;j<p.n;j++){
          const a=p.frames[j],b=p.frames[j+1];
          origin.set(a.x+p.dx+dx*a.w,a.y+p.dy+dy*a.h,-a.s);
          direction.set(b.x+p.dx+dx*b.w,b.y+p.dy+dy*b.h,-b.s).sub(origin);
          ray.far=direction.length();
          ray.set(origin,direction.normalize());
          assert.equal(ray.intersectObject(body,false).length,0,`wave ${w}, frame ${j} at ${dx},${dy}`);
        }
      }
    }
  }
});
