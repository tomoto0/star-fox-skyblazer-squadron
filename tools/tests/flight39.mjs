import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import * as T from 'three';
import { WaterMirror, waterBindings } from '../../src/world/waterMirror.mjs';
import { batchSite } from '../../src/world/airfield.mjs';

test('The mirror culls before filling its pool and restores shared detail even on draw failure',()=>{
  const mirror=new WaterMirror(), camera=new T.PerspectiveCamera(65,16/9,.1,1500);
  camera.position.set(0,18,8);
  const chunk=new T.Group(), geometry=new T.SphereGeometry(8);
  geometry.userData.distant=96;
  const material=new T.MeshStandardMaterial();
  for(let i=0;i<70;i++){
    const rock=new T.Mesh(geometry,material);
    rock.position.set(i<68?1200:0,6,-100-i);
    chunk.add(rock);
  }
  const uniforms=waterBindings();
  const terrain={chunks:[chunk],zone:{water:true},water:{material:{uniforms}}};
  let fail=false;
  const renderer={
    getRenderTarget:()=>null, getClearAlpha:()=>1, getClearColor:()=>{},
    setRenderTarget(){},setClearColor(){},
    render(){
      assert.equal(mirror.active,2);
      assert.equal(geometry.drawRange.count,96);
      if(fail)throw new Error('interrupted');
    },
  };
  for(const limit of [Infinity,geometry.index.count,96]){
    geometry.setDrawRange(0,limit);
    mirror.draw(renderer,camera,terrain,0);
    assert.equal(geometry.drawRange.count,limit);
    assert.equal(uniforms.riverStrength.value,1);
  }
  geometry.setDrawRange(0,geometry.index.count);
  fail=true;
  assert.throws(()=>mirror.draw(renderer,camera,terrain,1),/interrupted/);
  assert.equal(geometry.drawRange.count,geometry.index.count);
  assert.equal(uniforms.riverStrength.value,0);
  mirror.draw(renderer,camera,terrain,2);
  assert.equal(mirror.active,0);
  mirror.dispose();
});

test('Batching structural parts preserves the world envelope and independent radar rotation',()=>{
  const root=new T.Group(), rotor=new T.Group();
  const paint=new T.MeshToonMaterial();
  root.position.set(120,24,-220);
  for(const x of [-12,12]){
    const tower=new T.Mesh(new T.BoxGeometry(2,18,4),paint);
    tower.position.x=x;
    root.add(tower);
  }
  const antenna=new T.Mesh(new T.BoxGeometry(6,1,1),paint);
  antenna.position.x=3;
  rotor.position.y=12;
  rotor.add(antenna);
  root.add(rotor);
  const original=new T.Box3().setFromObject(root);
  batchSite(root,[rotor]);
  assert.equal(root.children.length,2);
  assert.deepEqual(new T.Box3().setFromObject(root),original);
  rotor.rotation.y=Math.PI/2;
  assert.equal(antenna.getWorldPosition(new T.Vector3()).z,-223);
});

test('Local model dependencies resolve, including textures referenced from binary glTF',async()=>{
  const root=new URL('../../assets/models/',import.meta.url);
  const models=(await readdir(root,{recursive:true})).filter(path=>/\.gl(tf|b)$/.test(path));
  assert(models.includes('flight_hardware.glb'));
  for(const name of models){
    const url=new URL(name,root);
    const bytes=await readFile(url);
    const json=name.endsWith('.glb')?bytes.subarray(20,20+bytes.readUInt32LE(12)):bytes;
    const model=JSON.parse(json);
    for(const {uri} of [...(model.buffers||[]),...(model.images||[])]){
      if(!uri||uri.startsWith('data:'))continue;
      const asset=new URL(uri,url);
      assert(asset.href.startsWith(root.href),name);
      assert((await stat(asset)).size>0,uri);
    }
  }
});
