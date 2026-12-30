import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildGame} from '../../server/bundles.mjs';
import {parts as mechanisms} from '../../src/refit/armatureData.mjs';
import {orbital,parts} from '../../src/refit/outcropsData.mjs';
import {casting} from '../../src/refit/workshop.mjs';
import {spillwayArray} from '../../src/refit/bossWorks.mjs';
import {cloudBank} from '../../src/world/skyMeshes.mjs';
import {animalGeometry} from '../../src/world/wildlife.mjs';
import {crossing,crossingPose} from '../../src/world/migration.mjs';
import {HazardField} from '../../src/world/hazards.mjs';
import {Landscape} from '../../src/world/frontier.mjs';
import {geode,skyline,specimen} from '../../src/world/outcrops.mjs';

function inspect(g){
  const {position:p,normal:n,color}=g.attributes;
  for(const a of [p,n,color]){
    assert.equal(a.count,p.count);
    assert(a.array.every(Number.isFinite));
  }
  const v=new T.Vector3();
  for(let i=0;i<n.count;i++)assert(v.fromBufferAttribute(n,i).lengthSq()>.98);
  return (g.index?.count??p.count)/3;
}

test('Blender mechanisms have a clear bore and the paired reflectors share their yoke',()=>{
  for(const name of ['Bleed','Parallax','Raceway','Recuperator','Trunnion','Petal']){
    const g=casting(name);
    assert.equal(casting(name),g);
    const triangles=inspect(g);
    assert(triangles>=400&&triangles<2200,name);
  }
  // A shot and its reticle must be visible down the entire barrel.
  const race=new T.Mesh(casting('Raceway'),new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(new T.Vector3(0,0,2),new T.Vector3(0,0,-1));
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    ray.ray.origin.set(.82*Math.cos(a),.82*Math.sin(a),2);
    assert.equal(ray.intersectObject(race,false).length,0);
  }
  const array=spillwayArray(),g=array.geometry;
  assert.equal(g,spillwayArray().geometry);
  assert(inspect(g)>2*inspect(casting('Petal')));
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  assert(min.x < -13 && max.x > 13 && Math.abs(min.x+max.x)<.001);
});

test('The six articulated and instanced species keep their detail budgets',()=>{
  for(const [name,min] of Object.entries({Marlin:12000,Crestwing:10000,Caldera:12000,Frostveil:9000,Umbra:15000,Tern:1700})){
    const g=animalGeometry(name),faces=inspect(g);
    assert(faces>=min&&faces<min*1.12,name);
    if(name==='Tern')continue;
    for(const delta of g.morphAttributes.position){
      assert(delta.array.some(x=>Math.abs(x)>.04),name);
    }
  }
});

test('Mineral batches respect the measured outcrop profiles and re-use crystal geometry',()=>{
  for(const key of ['Jointed','Horn','Geode','Iron','Breccia']){
    const g=specimen(key);
    assert.equal(specimen(key),g);
    const n=inspect(g);
    assert(n>=300&&n<=3200);
    g.computeBoundingBox();
    if(key in orbital){
      for(const x of g.boundingBox.getSize(new T.Vector3()).toArray())assert(x>1.8&&x<2.2);
    }
  }
  const land=new Landscape(568),zone={rock:{base:0x2a2832,top:0xc6784a}};
  for(const key of ['Horn','Jointed']){
    const count=land.index.length;
    skyline(land,key,0,-88,31,72,Math.PI*.23,zone);
    assert.equal(land.index.length-count,specimen(key).attributes.position.count);
  }
  assert(land.xyz.every(Number.isFinite)&&land.rgb.every(Number.isFinite));
  assert.equal(land.xyz.length,land.index.length*3);
  assert(land.index.every((idx,i)=>idx===i));
  const a=geode(28,0xff8944,.12),b=geode(49,0xff9955,1);
  assert.equal(a.geometry,b.geometry);
  assert.notEqual(a.material,b.material);
  const box=new T.Box3().setFromObject(a,true);
  assert(box.max.y>27&&box.max.y<29);
  assert(box.min.y<4 && box.min.y>0);
});

test('Cumulus profiles, storm towers, horizontal streets and high lenses stay distinct',()=>{
  const heights=[];
  for(const key of ['streets','lens','cumulus','tower']){
    const g=cloudBank(2.4,40,key);
    assert(g.attributes.normal.array.every(Number.isFinite));
    assert(g.attributes.position.count>12000&&g.attributes.position.count<63000);
    g.computeBoundingBox();
    heights.push(g.boundingBox.max.y);
    g.dispose();
  }
  assert(heights.every((y,i)=>!i||y>heights[i-1]));
});

test('Each wingman aims around the crossing at his own depth, respecting tunnel priority',()=>{
  const f=new HazardField(new T.Scene());
  for(const [wave,n] of [[1,2],[6,2],[9,2],[17,4],[25,2]]){
    const event=crossing(wave,n);
    const slot=f.slots[0];
    slot.event=event;
    for(const z of [-20,-52,-79,-105]){
      slot.ahead=50-20-z;
      const {x}=crossingPose(event,-20-z,{});
      for(const side of [-1,1]){
        const lane=f.evade(x,z,side,x);
        assert((lane-x)*side>event.radius+18,event.kind);
        assert.equal(f.evade(x,z,side,x,true),x);
      }
    }
  }
});

test('Only the full client receives orbital rocks while both receive the common workshop',async()=>{
  for(const full of [false,true]){
    const code=await buildGame(full);
    for(const data of Object.values(orbital))assert.equal(code.includes(data),full);
    for(const data of [...Object.values(parts),...Object.values(mechanisms)])assert(code.includes(data));
  }
});
