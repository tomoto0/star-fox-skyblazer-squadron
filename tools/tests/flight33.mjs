import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { parts } from '../../src/refit/battalionData.mjs';
import { casting } from '../../src/refit/workshop.mjs';
import { flightEnemy, isFighter } from '../../src/refit/squadron.mjs';
import { platform } from '../../src/refit/battalion.mjs';
import { emplacement } from '../../src/refit/emplacement.mjs';
import { facility } from '../../src/world/airfield.mjs';
import { radarDish, turnArray, scanBar } from '../../src/world/relay.mjs';

const fighters=['drone','ray','lancer','strafer','fighter','harrier','sniper','bomber','seeker','phantom','skytalon','scout','relaydrone'];
const platforms={hovertank:2,quadtank:2,cannon:1,shorecannon:1,launcher:8,trilobite:3,aabattery:2};
const V=T.Vector3;
function check(g){
  const {position,normal}=g.attributes;
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,position.count);
    assert(a.array.every(Number.isFinite));
  }
  const v=new V();
  for(let i=0;i<normal.count;i++)assert(v.fromBufferAttribute(normal,i).lengthSq()>.97);
  if(g.index)assert(g.index.array.every(i=>i<position.count));
}
function audit(root){
  root.updateMatrixWorld(true);
  let calls=0,tri=0;
  root.traverse(o=>{
    assert(o.matrixWorld.elements.every(Number.isFinite));
    if(o.isSprite){calls++;return;}
    if(!o.isMesh)return;
    calls++;check(o.geometry);
    tri+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
  });
  return {calls,tri};
}

test('Workshop parts round-trip as nondegenerate painted triangles',()=>{
  assert.equal(Object.keys(parts).length,10);
  for(const name of Object.keys(parts)){
    const g=casting(name);
    check(g);
    assert.equal(casting(name),g);
    assert.equal(g.attributes.position.count%3,0);
    assert(g.userData.shared);
    assert(g.attributes.color.count>300);
  }
  const p=casting('Rotor').attributes.position;
  for(let i=0;i<p.count;i++)assert(Math.hypot(p.getX(i),p.getY(i))<.72);
});

test('All thirteen airframes have forward signals, aft jets and independent moving hardware',()=>{
  const outlines=new Set();
  for(const type of fighters){
    assert(isFighter(type));
    const a=flightEnemy(type,{size:20,glow:0xe57839},()=>new T.Sprite());
    const b=a.clone(true);
    const frame=a.getObjectByName('combatFrame');
    const {calls,tri}=audit(a);
    assert(calls<=21 && tri>11000 && tri<26000,type);
    assert.equal(a.getObjectByName('Near-field fittings').geometry,b.getObjectByName('Near-field fittings').geometry);
    const left=frame.getObjectByName('combatWingL'),right=frame.getObjectByName('combatWingR');
    if(left){
      assert(right && left.position.x>0 && right.position.x<0);
      const socket=left.getWorldPosition(new V());
      left.rotation.z=.29;
      assert(left.getWorldPosition(new V()).equals(socket));
      assert(Math.abs(b.getObjectByName('combatWingL').rotation.z)<1e-8);
      outlines.add(left.position.toArray().join('/'));
    }
    for(const jet of a.getObjectsByProperty('name','combatEnginePlume')){
      assert(jet.getWorldPosition(new V()).z<0);
      assert(jet.getWorldDirection(new V()).z<-.999);
    }
    for(const lamp of a.getObjectsByProperty('name','combatWeaponGlow')){
      assert(lamp.getWorldPosition(new V()).z>0);
    }
    assert(a.getObjectByName('combatSensorRing').getWorldPosition(new V()).z>0);
  }
  assert.equal(outlines.size,11);
  assert(!isFighter('carrier'));
});

test('All seven ground vehicles share metal and isolate their pivots and fire cues',()=>{
  for(const [key,count] of Object.entries(platforms)){
    const a=platform(key),b=platform(key);
    const {tri,calls}=audit(a);
    assert(calls<=11 && tri>8000 && tri<30000,key);
    assert.equal(a.getObjectsByProperty('name','Muzzle').length,count);
    assert.equal(a.children[0].geometry,b.children[0].geometry);
    assert.notEqual(a.getObjectByName('Recoil').children[1].material,b.getObjectByName('Recoil').children[1].material);
    const rig=a.userData.gunnery,other=b.userData.gunnery;
    const idle=other.sight().clone(),locations=[];
    for(let j=0;j<count;j++){
      const port=rig.sight().clone();
      assert(locations.every(v=>v.distanceTo(port)>1));
      locations.push(port);
      rig.recoil();
    }
    assert(rig.sight().equals(idle));
    assert.equal(other.sight().distanceTo(idle),0);
    rig.track(.017,new V(0,0,200),1);
    assert(a.getObjectByName('Recoil').position.z<0);
    assert.equal(b.getObjectByName('Recoil').position.z,0);
  }
});

test('Elevation and azimuth track in world space on a scaled, banked vehicle',()=>{
  const target=new V(-38,41,-21);
  for(const key of Object.keys(platforms)){
    const a=platform(key);
    a.position.set(32,3,-144);a.scale.setScalar(1.18);a.rotation.z=.193;
    a.updateMatrixWorld(true);
    const base=a.children[0].matrixWorld.clone();
    const turn=a.getObjectByName('Turntable'),lift=a.getObjectByName('Elevation');
    const direction=target.clone().sub(turn.getWorldPosition(new V())).normalize();
    for(let j=0;j<120;j++)a.userData.gunnery.track(1/60,target,0);
    a.updateMatrixWorld(true);
    assert(lift.getWorldDirection(new V()).dot(direction)>.99999,key);
    assert(a.children[0].matrixWorld.equals(base));
    assert(Math.abs(a.getObjectByName('Recoil').position.z)<1e-6);
    assert.deepEqual(target.toArray(),[-38,41,-21]);
  }
});

test('Shore and flak batteries retain five draws, paired bores and shared buffers',()=>{
  for(const flak of [true,false]){
    const a=emplacement(flak),b=emplacement(flak);
    const {calls,tri}=audit(a);
    assert.equal(calls,5);
    const rig=a.userData.gunnery;
    const ports=a.getObjectsByProperty('name','Muzzle');
    assert.equal(ports.length,flak?4:2);
    for(const p of ports){
      assert(p.getWorldPosition(new V()).equals(rig.sight()));
      rig.recoil();
      rig.track(1/60,new V(30,12,98),1);
    }
    assert(ports[0].getWorldPosition(new V()).equals(rig.sight()));
    assert(tri>13000 && tri<20000);
    const data=m=>{const list=[];m.traverse(o=>{if(o.isMesh)list.push(o.geometry)});return list;};
    const peer=data(b);
    data(a).forEach((g,i)=>assert.equal(g,peer[i]));
  }
});

test('A parabolic relay has independent azimuth and elevation while its support stays planted',()=>{
  const a=facility('satellitedish_large'),b=facility('satellitedish_large');
  const pivot=a.getObjectByName('Relay azimuth');
  const plate=a.getObjectByName('Tracking array'),mate=b.getObjectByName('Tracking array');
  const old=plate.rotation.x;
  const {calls,tri}=audit(radarDish());
  assert(calls<=3 && tri>14000 && tri<18000);
  const bowl=a.getObjectByName('Segmented parabolic reflector');
  const p=bowl.geometry.attributes.position;
  for(let i=0;i<p.count;i++)assert(Math.abs(p.getZ(i)*9-p.getX(i)**2-p.getY(i)**2)<1e-5);
  turnArray(pivot,.65);
  assert.equal(pivot.rotation.y,.65);assert.notEqual(plate.rotation.x,old);
  assert.equal(mate.rotation.x,old);
  assert(Math.abs(a.children[0].rotation.y)<1e-8);
  const bar=scanBar();
  turnArray(bar,.6);
  assert(Math.abs(bar.rotation.x)<1e-8);
  assert.equal(bar.rotation.y,.6);
});
