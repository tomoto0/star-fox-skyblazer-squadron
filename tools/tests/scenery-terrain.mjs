import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { WAVE_ZONE } from '../../src/world/palettes.js';
import { WAVES } from '../../src/game/waves.js';
import { CRUISE } from '../../src/game/drive.mjs';

// Stand in only for the browser's image decoder and 2D canvas. Use the real
// course, generated rock faces, collision registry, materials and scene graph.
test('Campaign terrain owns a single backdrop outside the obstacle and reflection lists',async t=>{
  const ctx = new Proxy({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>o[k]??(()=>{})});
  globalThis.Image=class { addEventListener(){} removeEventListener(){} };
  globalThis.document={createElement:()=>({getContext:()=>ctx}),createElementNS:()=>new Image()};
  t.after(()=>{delete globalThis.Image;delete globalThis.document;});
  const {Terrain}=await import('../../src/world/terrain.js');
  const scene=new T.Scene();
  let seed=7621,draws=0;
  t.mock.method(Math,'random',()=>{
    draws++;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  });
  const terrain=new Terrain(scene);
  // Three r166 creates random UUIDs even for purely visual resources.
  // Keep the previous constructor's stream position, not just the layout seed.
  assert.equal(draws,248);
  const sc=terrain.scenery;
  assert.equal(sc.mesh.parent,scene);
  assert.equal(sc.mesh.children.length,terrain.chunks.length);
  assert(!sc.mesh.visible);
  terrain.setDrawDistance(840);
  for(const w of [1,26]) {
    terrain.setZone(WAVE_ZONE[w]);
    terrain.setStage(w,WAVE_ZONE[w],WAVES[w]);
    assert(sc.mesh.visible && sc.mesh.geometry.drawRange.count/3<=2200);
    const positions=terrain.chunks.map(c=>c.position.z);
    const listed=[];
    terrain.forEachObstacle((x,y,z,r,h,d,node)=>listed.push(node),-2600,500);
    assert(!listed.includes(sc.mesh));
    if(w===1) assert(listed.length>0);
    for(const c of terrain.chunks) {
      assert(!c.children.includes(sc.mesh));
      assert(!c.userData.obstacles.includes(sc.mesh));
    }
    const before=sc.poses[2],count=sc.mesh.geometry.drawRange.count;
    terrain.setDrawDistance(1500);
    assert(sc.mesh.geometry.drawRange.count>count);
    terrain.update(.05,CRUISE);
    assert(Math.abs(sc.poses[2]-before-terrain._scrollStep)<.0001);
    terrain.chunks.forEach((c,i)=>assert.equal(c.position.z,positions[i]+terrain._scrollStep));
    terrain.endCourse();
    assert(sc.mesh.visible);
    terrain.releaseStage();
    assert.equal(terrain.zone,null);
    assert(terrain.chunks.every(c=>!c.children.length && !c.userData.obstacles.length));
    assert(!sc.mesh.visible && !sc.mesh.geometry.index);
    terrain.setDrawDistance(840);
  }
  assert.equal(scene.children.filter(m=>m===sc.mesh).length,1);
});
