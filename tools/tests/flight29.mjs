import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import * as T from 'three';
import { voiceDb } from '../../src/core/voiceLevels.mjs';
import { AudioEngine, speechLevel } from '../../src/core/audio.js';
import fan from '../../src/refit/fanData.mjs';
import { interceptor } from '../../src/refit/interceptor.mjs';
import { WaterMirror, waterBindings } from '../../src/world/waterMirror.mjs';
import { Vapour } from '../../src/world/vapour.mjs';
import { Landscape } from '../../src/world/frontier.mjs';
import { clinkerField, stratovolcano } from '../../src/world/volcano.mjs';
import { scatter, cataract } from '../../src/world/ecology.mjs';
import { makeCourse } from '../../src/world/course.mjs';
import { buildCourse } from '../../src/world/courseMesh.mjs';
import { WAVES } from '../../src/game/waves.js';

test('All 26 portal types have finite faces, valid indices and an open centre line',()=>{
  const ray=new T.Raycaster();
  const forward=new T.Vector3(0,0,-1);
  const origin=new T.Vector3();
  for(let wave=1;wave<=26;wave++){
    const c=makeCourse(wave);
    const root=buildCourse(c,WAVES[wave].zone.rock,new T.MeshBasicMaterial({vertexColors:true}));
    root.updateMatrixWorld(true);
    for(const p of c.sections){
      const f=p.frames[0], mesh=p.group.getObjectByName('Passage');
      const {attributes,index}=mesh.geometry;
      assert(attributes.position.array.every(Number.isFinite));
      assert(index.array.every(i=>i<attributes.position.count));
      ray.set(origin.set(f.x+p.dx,f.y+p.dy,8-f.s),forward);
      ray.far=9;
      assert.equal(ray.intersectObject(mesh,false).length,0,'entry '+wave);
    }
    for(const source of root.userData.vapour)assert(source.every(Number.isFinite));
  }
});

test('Reopened Blender assembly has real fan blades and stays inside the spar envelope',()=>{
  const tri=new T.Triangle();
  for(let i=0;i<fan.triangles.length;i+=4){
    const [a,b,c,mat]=fan.triangles.slice(i,i+4);
    assert(mat>=0 && mat<6);
    tri.a.fromArray(fan.position,a*3);
    tri.b.fromArray(fan.position,b*3);
    tri.c.fromArray(fan.position,c*3);
    assert(tri.getArea()>0);
  }
  for(const type of ['drone','lancer','ray']){
    const hull=interceptor(type,15,null);
    const v=hull.geometry.attributes.position;
    for(const side of [-1,1]){
      let points=0;
      for(let j=0;j<v.count;j++)
        if(Math.abs(v.getX(j)-side*.165)<.055 && v.getZ(j)<-.23)points++;
      assert(points>1400);
    }
    assert.equal(hull.material.clone().userData.skinScale,15);
  }
});

test('Reflections restore the active render target and clear colour, including failure and low graphics',()=>{
  const mirror=new WaterMirror(),camera=new T.PerspectiveCamera();
  camera.position.y=12;
  const chunk=new T.Group();
  const rock=new T.Mesh(new T.SphereGeometry(14),new T.MeshStandardMaterial());
  chunk.add(rock);
  const uniforms=waterBindings();
  const terrain={chunks:[chunk],zone:{water:true},water:{material:{uniforms}}};
  let target='screen',alpha=.37,colour=0x21384b;
  const renderer={getRenderTarget:()=>target,getClearAlpha:()=>alpha,getClearColor:c=>c.set(colour),
    setRenderTarget:t=>target=t,setClearColor:(c,a)=>{colour=new T.Color(c).getHex();alpha=a;},
    render(scene){assert.equal(scene.children[0].geometry,rock.geometry);}};
  mirror.draw(renderer,camera,terrain,0);
  assert.equal(uniforms.riverStrength.value,1);
  assert.equal(target,'screen');
  assert.equal(alpha,.37);
  assert.equal(colour,0x21384b);
  renderer.render=()=>{throw new Error('context loss');};
  mirror.draw(renderer,camera,terrain,3);
  assert.equal(uniforms.riverStrength.value,0);
  assert.equal(mirror.pool[0].geometry,null);
  assert.equal(mirror.pool[0].visible,false);
  assert.throws(()=>mirror.draw(renderer,camera,terrain,0),/context loss/);
  assert.equal(target,'screen');
  assert.equal(alpha,.37);
  mirror.dispose();
});

for(const [x,drops] of [[160,1],[120,2]]){
  test(`Waterfall mist (${drops} drops) and ash follow their chunks and recycle without a stale plume`,()=>{
    const g=new Landscape(282),chunk=new T.Group();
    cataract(g,g.detail,x,100,-90,1,16,22);
    assert.equal(g.vapour.length,drops);
    stratovolcano(g,g.detail,-351,-195,172,190,24);
    g.finish(chunk,new T.MeshBasicMaterial());
    const air=new Vapour(new T.Scene(),{value:0});
    air.update([chunk],0);
    assert.equal(air.mesh.count,(9+drops)*4);
    const initial=air.mesh.instanceMatrix.array[14];
    chunk.position.z+=13;
    air.update([chunk],1);
    assert.equal(air.mesh.count,(9+drops)*3);
    assert(Math.abs(air.mesh.instanceMatrix.array[14]-initial-13)<.001);
    air.update([chunk],3);
    assert(!air.mesh.visible);
    chunk.userData.vapour=[];
    air.update([chunk],0);
    assert.equal(air.mesh.count,0);
  });
}

test('Drifting clinker stays below the flight floor, including across LOD transitions',()=>{
  for (const level of [-1,0]){
    const g=new Landscape(525);
    clinkerField(g,scatter(5123),level);
    for(let i=1;i<g.xyz.length;i+=3)assert(g.xyz[i]+.13<1.5);
    assert(g.index.every(i=>i>=0&&i<g.kind.length));
    assert.deepEqual(g.detailRuns,[[0,g.index.length]]);
  }
});

test('Every pilot recording has a measured, finite trim. New recordings default to unity',async()=>{
  const clips=(await readdir(new URL('../../assets/audio/squad/',import.meta.url))).filter(s=>s.endsWith('.mp3'));
  assert.deepEqual(Object.keys(voiceDb).sort(),clips.map(s=>s.slice(0,-4)).sort());
  for (const id of Object.keys(voiceDb))assert(speechLevel(id)>.65&&speechLevel(id)<1.45);
  assert.equal(speechLevel('future-clip'),1);
});

test('Overlapping kills retain a heavy impact, distance attenuation and stereo placement',()=>{
  const engine=new AudioEngine(),samples=[];
  engine.ctx={currentTime:4};
  engine._playSample=(...args)=>samples.push(args);
  engine._noise=engine._osc=()=>{};
  for(let i=0;i<12;i++)engine.explosion(false,-80,170);
  engine.explosion(true,80,170);
  assert.equal(samples.length,4);
  assert.equal(samples.at(-1)[0],'explosionBig');
  assert(samples[0][3]<0 && samples.at(-1)[3]>0);
  assert(samples[1][1]<samples[0][1]);
  engine.ctx.currentTime+=.11;
  engine.explosion(false,0,10);
  assert(samples.at(-1)[1]>samples[0][1]);
});

test('Purchase instructions and account forms use English including validation errors',async()=>{
  for(const file of ['PAYMENTS.md','src/ui/access.js','server/checkout.mjs']){
    const text=await readFile(new URL('../../'+file,import.meta.url),'utf8');
    assert.doesNotMatch(text,/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u);
  }
});
