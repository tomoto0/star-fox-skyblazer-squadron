import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { flightKit, controlSurface, upperDeck, fuseSkin, deflector } from '../../src/refit/flightkit.mjs';
import { parts } from '../../src/refit/flightkitData.mjs';
import { capsule, inductionRing, gimbal } from '../../src/refit/supply.mjs';
import { proximityMine, guidedRound, nozzleZ } from '../../src/refit/ordnance.mjs';

function inspect(g){
  const n=g.attributes.position.count;
  assert(n>0 && n%3===0);
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,n);
    assert(a.array.every(Number.isFinite));
  }
  const normal=new T.Vector3();
  for(let i=0;i<n;i++)assert(normal.fromBufferAttribute(g.attributes.normal,i).lengthSq()>.98);
  g.computeBoundingBox();
  return g.boundingBox;
}

test('All seven Blender parts decode with unit normals and instance-local paint',()=>{
  const red=flightKit(0xff1111,0xffeeaa,0x130914);
  const blue=flightKit(0x1928ff,0xffeeaa,0x130914);
  const group=new T.Group();
  assert.equal(Object.keys(parts).length,7);
  for(const key of Object.keys(parts)){
    const a=red(group,key,0,0,0);
    const b=red(group,key,0,0,0,-1);
    assert.equal(a.geometry,b.geometry);
    assert.equal(b.scale.x,-1);
    assert(a.geometry.userData.shared);
    inspect(a.geometry);
  }
  const nozzle=group.getObjectByName('Nozzle').geometry;
  const blueNozzle=blue(group,'Nozzle',0,0,0).geometry;
  assert.notEqual(nozzle,blueNozzle);
  assert.notDeepEqual(nozzle.attributes.color.array,blueNozzle.attributes.color.array);
  assert(inspect(group.getObjectByName('Speed brake').geometry).max.z>1);
});

test('Control surfaces stay pinned to both swept and forward-swept wings',()=>{
  for(const [span,sweep,chord] of [[5.4,2.38,1.98],[5.4,-1.75,1.98],[5.05,2.38,2.4],[5.85,2.38,1.98],[5.4,-1.9,1.98]]){
    const pivot=controlSurface(span,sweep,chord,0x8f3803);
    inspect(pivot.children[0].geometry);
    for(const angle of [-1,0,1]){
      pivot.rotation.x=angle;
      for(const x of [-1,1]){
        const p=pivot.localToWorld(new T.Vector3(x,0,0));
        const t=p.x/span;
        assert(Math.abs(p.z-(sweep*t+.5*chord*(1-.54*t)))<1e-6);
        assert(Math.abs(p.y)<1e-6);
      }
    }
  }
});

test('Batching keeps mirrored metal in place and moving hardware separate',()=>{
  const group=new T.Group(),kit=flightKit(0xf03212,0xaaaaaa,0x222222);
  for(const side of [-1,1])kit(group,'Intake',side*1.15,.06,.14,side);
  const hinge=controlSurface(5.4,2.38,1.98,0xffffff);
  const glow=new T.Mesh(new T.BoxGeometry(),new T.MeshToonMaterial({emissive:0x55ffdd}));
  group.add(hinge,glow);
  const before=new T.Box3().setFromObject(group,true);
  fuseSkin(group);
  assert.equal(group.children.length,3);
  assert.equal(hinge.parent,group);
  assert.equal(glow.parent,group);
  const after=new T.Box3().setFromObject(group,true);
  for(const key of ['min','max'])assert(before[key].distanceTo(after[key])<1e-5);
  inspect(group.getObjectByName('Flight hardware').geometry);
  for(const v of ['hero','escort','hunter','ace','rival'])inspect(upperDeck(v,0xff831f).geometry);
  inspect(deflector());
});

test('Gate mechanics leave a clear bore and supply symbols reuse distinct geometries',()=>{
  const ring=inductionRing();
  for(const key of ['rotor','frame','track']){
    const g=ring[key];
    inspect(g);
    assert.equal(g,inductionRing()[key]);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const radius=Math.hypot(p.getX(i),p.getY(i));
      assert(radius>4.65 && radius<7.6);
    }
  }
  const shapes=new Set();
  for(const kind of ['laser','bomb','health']){
    const item=capsule(kind);
    shapes.add(item.casework.geometry);
    inspect(item.casework.geometry);
    inspect(item.light);
    assert.equal(item.light,capsule(kind).light);
  }
  assert.equal(shapes.size,3);
  inspect(gimbal(2.83,.104,3));
});

test('Mine tracks turn independently, with no per-spawn geometry or material copies',()=>{
  const a=proximityMine(),b=proximityMine();
  assert.equal(a.userData.meshScale,1.32);
  a.userData.bandA.rotation.z=1;
  a.userData.bandB.rotation.y=2;
  assert.equal(b.userData.bandA.rotation.z,0);
  assert.equal(b.userData.bandB.rotation.y,0);
  const p=new T.Vector3();
  let draws=0;
  a.traverse(o=>{
    if(!o.isMesh)return;
    draws++;
    const twin=b.getObjectByName(o.name);
    assert.equal(o.geometry,twin.geometry);
    assert.equal(o.material,twin.material);
    assert(o.geometry.userData.shared && o.material.userData.shared);
    inspect(o.geometry);
    const a=o.geometry.attributes.position;
    for(let i=0;i<a.count;i++)assert(p.fromBufferAttribute(a,i).length()<4.51);
  });
  assert.equal(draws,6);
});

test('Four guided bodies share a -Z nozzle datum and remain inside their radial budgets',()=>{
  const shapes=new Set();
  for(const [type,r] of [['homing',1],['missile',1.1],['swarm',1],['torpedo',1.3]]){
    const body=guidedRound(type);
    const box=inspect(body.geometry);
    assert(Math.abs(box.min.z-nozzleZ)<1e-5);
    assert(box.max.z>2 && body.nose>0);
    assert.equal(body,guidedRound(type));
    const p=body.geometry.attributes.position;
    for(let i=0;i<p.count;i++)assert(Math.hypot(p.getX(i),p.getY(i))<=r);
    shapes.add(body.geometry);
  }
  assert.equal(shapes.size,4);
});
