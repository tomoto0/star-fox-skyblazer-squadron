import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { formations,formation,weathering,reliefMap } from '../../src/world/bedrock.mjs';
import { batchSite,coastalStation,facility } from '../../src/world/airfield.mjs';
import { Landscape,vistaMaterial } from '../../src/world/frontier.mjs';
import { meadow,cataract } from '../../src/world/ecology.mjs';
import { gasGiant } from '../../src/world/skyMeshes.mjs';
import { carvePass,passPlan } from '../../src/world/passes.mjs';
import { WAVES } from '../../src/game/waves.js';

test('Weathered profiles have distinct silhouettes with a closed seam at every height',()=>{
  const seen=new Set();
  for(const [zone,types] of Object.entries(formations)){
    const samples=new Set();
    for(let seed=0;seed<48;seed++)samples.add(formation(zone,seed*.73));
    assert.deepEqual(samples,new Set(types));
    for(const type of types){
      const values=[];
      for(let j=0;j<=26;j++){
        const t=j/26,seed=4.3;
        assert(Math.abs(weathering(type,seed,0,t)-weathering(type,seed,2*Math.PI,t))<1e-6);
        for(let i=0;i<36;i++){
          const dr=weathering(type,seed,i*Math.PI/18,t);
          assert(dr>=-.321&&dr<=.291);
          values.push(Math.round(dr*100));
        }
      }
      seen.add(values.join(','));
    }
  }
  assert.equal(seen.size,15);
  const tex=reliefMap.value;
  assert(tex.generateMipmaps && tex.userData.shared);
  assert.equal(tex.minFilter,T.LinearMipmapLinearFilter);
  assert.equal(tex.wrapS,T.RepeatWrapping);
  assert.equal(tex.wrapT,T.RepeatWrapping);
});

test('Summit and ledge relief stays finite at the entrances and outside the central flight path',()=>{
  for(let w=1;w<=16;w++)for(const n of [0,1,4,7]) {
    const {zone}=WAVES[w];
    const pass=passPlan(zone.id,w,n,0);
    const {geo,volumes,falls}=carvePass(pass,zone.rock,true);
    const p=geo.attributes.position;
    assert(p.array.every(Number.isFinite));
    for(let i=0;i<p.count;i++)assert(Math.abs(p.getX(i))>80);
    assert(volumes.every(v=>Math.abs(v.x)-v.r>90&&v.hy>0));
    if(zone.id==='gorge')assert.equal(falls.length,2);
    geo.dispose();
  }
});

test('Near details retain the same base mesh and triangle ordering when a section changes LOD',()=>{
  const root=new T.Group(), mat=vistaMaterial({value:0}),g=new Landscape(1941);
  meadow(g,g.detail,165,87,-67,26,22,4);
  cataract(g,g.detail,145,90,-67,1,21,28);
  meadow(g,g.detail,192,42,-134,24,4,4);
  const detail=new Uint8Array(g.index.length);
  for(const [start,end] of g.detailRuns){
    assert(start%3===0&&end%3===0&&end>start);
    assert(!detail.subarray(start,end).some(Boolean));
    detail.fill(1,start,end);
  }
  g.finish(root,mat);
  const geo=root.children[0].geometry, low=geo.userData.distant;
  assert(low>0&&low<geo.index.count*.86);
  assert.deepEqual([...geo.index.array.slice(0,low)],g.index.filter((_,i)=>!detail[i]));
  assert.deepEqual([...geo.index.array.slice(low)],g.index.filter((_,i)=>detail[i]));
  assert.equal(geo.attributes.nature.count,geo.attributes.position.count);
  assert(geo.attributes.nature.array.every(Number.isFinite));
  assert(g.kind.some((k,i)=>k===6&&g.local[i*2]>=0));
  assert(g.kind.some((k,i)=>k===2&&g.local[i*2+1]===1));
  geo.dispose();mat.dispose();
});

test('Shared airfield designs stay independent across recycling and moving radar pivots survive batching',()=>{
  for(const id of ['hangar_largea','hangar_rounda','satellitedish_large','turret_single','machine_generatorlarge','scifi_bridge']){
    const a=facility(id),b=facility(id);
    assert.notEqual(a,b);
    assert.equal(a.children[0].geometry,b.children[0].geometry);
    const dims=new T.Box3().setFromObject(a).getSize(new T.Vector3());
    assert(dims.x>5&&dims.y>5&&dims.z>4);
    a.traverse(m=>{
      if(!m.isMesh)return;
      assert(m.geometry.userData.shared&&m.material.userData.shared);
      assert(m.geometry.attributes.position.array.every(Number.isFinite));
    });
  }
  assert.equal(facility('rock_largea'),null);
  const root=coastalStation(0),pivot=new T.Group();
  const mat=new T.MeshStandardMaterial();
  root.add(pivot);
  pivot.add(new T.Mesh(new T.BoxGeometry(4,6,3),mat));
  for(let i=0;i<7;i++){
    const block=new T.Mesh(new T.BoxGeometry(2,3,4),mat);
    block.position.set(i*24,-i*2,7);root.add(block);
  }
  root.position.set(4,8,16);root.rotation.y=.7;
  const base=root.getObjectByName('Flight deck');
  const piles=base.children[0].geometry.attributes.position;
  for(const side of [-1,1]) for(const end of [-1,1]){
    let minY=Infinity;
    for(let i=0;i<piles.count;i++) {
      if(piles.getX(i)*side>31&&piles.getZ(i)*end>14)minY=Math.min(minY,piles.getY(i));
    }
    assert(93+minY*1.32 < -3,'offshore piles must penetrate the sea floor');
  }
  const before=root.children.length;
  batchSite(root,[pivot]);
  assert.equal(root.children.length,before-6);
  assert.equal(pivot.children.length,1);
  const bounds=new T.Box3().setFromBufferAttribute(root.children.at(-1).geometry.attributes.position);
  assert(bounds.max.distanceTo(new T.Vector3(145,1.5,9))<1e-4);
});

test('The ring plane remains equatorial over a complete planet rotation',()=>{
  const giant=gasGiant({uSunGlow:{value:new T.Color()},uMid:{value:new T.Color()},uDrift:{value:0}});
  const plane=new T.Vector3(0,0,1).applyQuaternion(giant.rings.quaternion);
  for(let j=0;j<120;j++) {
    giant.world.rotation.y=j*Math.PI/60;
    const pole=new T.Vector3(0,1,0).applyQuaternion(giant.world.quaternion);
    assert(Math.abs(plane.dot(pole))>.999999);
  }
  assert.equal(giant.rings.material.uniforms.phase,giant.world.material.uniforms.phase);
  assert(giant.rings.geometry.parameters.innerRadius>giant.world.geometry.parameters.radius);
  giant.root.traverse(o=>{if(o.isMesh){o.material.dispose();o.geometry.dispose();}});
});
