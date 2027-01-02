import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { CRUISE, BOOST, BRAKE, PLAYER_Z } from '../../src/game/drive.mjs';
import { WAVE_ZONE } from '../../src/world/palettes.js';
import { RailScenery } from '../../src/world/railScenery.mjs';
import { reliefMap } from '../../src/world/bedrock.mjs';

const horizon = () => new RailScenery(new T.MeshToonMaterial());
const start = (sc,w) => sc.setStage(w,WAVE_ZONE[w]);
const budgets = [[840,2200],[1080,5500],[1320,6600],[1500,7700]];

test('All 26 vistas have distinct three-dimensional silhouettes and leave the flight envelope clear',()=>{
  const sc=horizon(), layouts=new Set(), climates=new Map();
  // Highest/lowest possible X and Y include a full blade rotation and wind.
  for(let w=1;w<=26;w++) {
    start(sc,w);
    const {mesh,blocks}=sc, geo=mesh.geometry;
    const {position:p,rail,uv}=geo.attributes;
    assert(mesh.visible && mesh.userData.noCollide && !mesh.userData.collide);
    assert.equal(mesh.material[0].visible,!WAVE_ZONE[w].water && !WAVE_ZONE[w].frontier);
    assert(geo.index.array.every(k=>k<p.count));
    let bytes=geo.index.array.byteLength;
    for(const a of Object.values(geo.attributes)) {
      assert.equal(a.count,p.count);
      assert(a.array.every(Number.isFinite));
      bytes+=a.array.byteLength;
    }
    assert(bytes<=256*1024,`Wave ${w}: ${bytes} bytes`);
    const kinds=new Set(), depths=blocks.map(()=>[Infinity,-Infinity]);
    let top=0, bottom=0;
    for(let i=4;i<p.count;i++) {
      const n=rail.getX(i), kind=rail.getY(i), b=blocks[n];
      const y=b.y+p.getY(i);
      if (b.band==='surface') {
        assert(y+(kind===1 ? .18 : 0)<1.65,'keep the surface under the aircraft');
        bottom=Math.min(bottom,y);
      } else {
        const extent=kind===5 ? Math.hypot(uv.getX(i),uv.getY(i)) : kind===6 ? 6 : 0;
        assert(Math.sign(b.x)*(b.x+p.getX(i))-extent>240,`Wave ${w}: intruding flank ${n}`);
        top=Math.max(top,y);
        kinds.add(kind);
      }
      depths[n][0]=Math.min(depths[n][0],p.getZ(i));
      depths[n][1]=Math.max(depths[n][1],p.getZ(i));
    }
    assert(top>350 && bottom<0);
    for(let i=0;i<blocks.length;i++) if(blocks[i].band!=='surface')
      assert(depths[i][1]-depths[i][0]>25,'a silhouette must have real depth');
    layouts.add(`${p.count}:${top}:${blocks[0].z}`);
    climates.set(WAVE_ZONE[w].id,kinds);
  }
  assert.equal(layouts.size,26);
  assert.equal(climates.size,10);
  for (const [id,channel] of [['sea',5],['gorge',2],['ember',8],['dune',6],['ice',7],
    ['jade',6],['mesa',6],['rift',8],['belt',9],['syzygy',9]]) assert(climates.get(id).has(channel),id);
  sc.releaseStage();
});

test('A Lite launch shows the skyline above the gates in landscape and portrait, not in the reticle',()=>{
  const sc=horizon(), q=new T.Vector3();
  sc.setDrawDistance(840);
  start(sc,1);
  for(const aspect of [16/9,390/844]) {
    const cam=new T.PerspectiveCamera(65,aspect,.1,3400);
    cam.position.set(0,18.8,PLAYER_Z+30);
    cam.lookAt(0,15.4,PLAYER_Z-85);
    cam.updateMatrixWorld();
    const g=sc.mesh.geometry,{rail,position}=g.attributes;
    const drawn=new Set(g.index.array.subarray(6,g.drawRange.count));
    let visible=0;
    for(const i of drawn) {
      const k=rail.getX(i),b=sc.blocks[k];
      if(b.band==='surface' || rail.getY(i)===5) continue;
      q.fromBufferAttribute(position,i).multiplyScalar(sc.poses[k*4+3]).add(b).project(cam);
      assert(Math.abs(q.x)>.15 || Math.abs(q.y)>.17,'clear forward sight line');
      if(Math.abs(q.x)<.97 && q.y>.38 && q.y<.94 && q.z<1) visible++;
    }
    assert(visible>4,`${aspect}: missing raised skyline`);
  }
  sc.releaseStage();
});

test('One added draw, fixed storage and four ordered graphics budgets retain all distances',()=>{
  const sc=horizon();
  for(let w=1;w<=26;w++) {
    start(sc,w);
    const g=sc.mesh.geometry,index=g.index,poses=sc.poses;
    assert.equal(g.groups.length,2);
    assert.deepEqual(g.groups[0],{start:0,count:6,materialIndex:0});
    assert.deepEqual([...index.array.slice(0,6)],[0,2,1,2,3,1]);
    assert.deepEqual([...g.attributes.normal.array.slice(0,3)],[0,1,0]);
    assert.equal(sc.material.transparent,false);
    assert(sc.material.depthTest && sc.material.depthWrite);
    let previous=0;
    for (const [distance,limit] of budgets) {
      sc.setDrawDistance(distance);
      const count=g.drawRange.count;
      assert(count>previous && count/3<=limit,`Wave ${w} at ${distance}: ${count/3}`);
      previous=count;
      const active=new Set();
      for(let i=6;i<count;i+=3) {
        const a=g.attributes.rail.getX(index.getX(i));
        assert.equal(a,g.attributes.rail.getX(index.getX(i+1)));
        assert.equal(a,g.attributes.rail.getX(index.getX(i+2)));
        active.add(sc.blocks[a].band);
      }
      assert.equal(active.size,4);
      assert.equal(g.index,index);
      assert.equal(sc.poses,poses);
    }
    assert.equal(previous,index.count);
  }
  sc.releaseStage();
});

test('Glacier highlights never outlive their supporting facets when quality drops',()=>{
  const sc=horizon();
  start(sc,17);
  const g=sc.mesh.geometry,{position,rail}=g.attributes;
  for(const distance of [1500,1320,1080,840]) {
    sc.setDrawDistance(distance);
    const drawn=new Set(g.index.array.subarray(6,g.drawRange.count));
    const supports=new Set(),rims=new Set();
    for(const i of drawn) {
      // Each accent's upper ring follows a cross section on its own pillar.
      const key=`${rail.getX(i)}:${position.getY(i)}`;
      if(rail.getY(i)===7) supports.add(key);
      if(rail.getY(i)===4 && g.attributes.uv.getY(i)===1) rims.add(key);
    }
    assert.equal(rims.size>0,distance>=1320);
    for(const rim of rims) assert(supports.has(rim),`orphan highlight at ${rim}`);
  }
  sc.releaseStage();
});

test('A single frame step drives parallax at cruise, boost, brake and boss hold without resampling the rail',()=>{
  const sc=horizon();
  start(sc,1);
  const u=sc.material.uniforms, {position}=sc.mesh.geometry.attributes;
  const depth=band=>u.pose.value[4*sc.blocks.findIndex(b=>b.band===band)+2];
  const sample=()=>['surface','near','middle','far'].map(depth);
  for (const factor of [1,BOOST,BRAKE,.4]) {
    const before=sample(), step=CRUISE*factor/15;
    sc.update(1/15,step);
    const [surface,near,mid,far]=sample().map((z,i)=>z-before[i]);
    assert(Math.abs(surface-step)<.0001 && Math.abs(near-step)<.0001);
    assert(near>mid && mid>far && far>0);
  }
  const frozen=sample(),clock=u.time.value;
  sc.update(0,0);
  assert.equal(u.time.value,clock);
  sc.update(.5,0);
  assert.deepEqual(sample(),frozen);
  assert.equal(u.time.value,clock+.5,'wind and seam light still run with the rail stopped');
  assert.equal(sc.mesh.geometry.attributes.position,position);
  assert.equal(position.version,0,'no per-frame vertex uploads');
  sc.releaseStage();
});

test('Cycling through long boosted flights retires whole shapes only behind the camera',()=>{
  const sc=horizon();
  for (const w of [1,4,22,25,26]) {
    start(sc,w);
    const {poses,blocks}=sc, previous=poses.slice(), wrapped=new Set();
    const {position,rail,uv}=sc.mesh.geometry.attributes;
    const rear=blocks.map(()=>Infinity);
    for(let i=4;i<position.count;i++) {
      const k=rail.getX(i), kind=rail.getY(i);
      const turn=kind===5 ? .3*Math.hypot(uv.getX(i),uv.getY(i)) : kind===1 ? .33 : 0;
      rear[k]=Math.min(rear[k],position.getZ(i)-turn);
    }
    for(let tick=0;tick<3600;tick++) {
      sc.update(.05,.05*BOOST*CRUISE);
      for(let i=0;i<blocks.length;i++) {
        const k=4*i;
        assert(poses[k+3]>=0 && poses[k+3]<=1);
        if(poses[k+2]<previous[k+2]) {
          assert(previous[k+2]+rear[i]>35);
          assert(poses[k+3]<.03 && poses[k+2]<-290);
          wrapped.add(i);
        }
      }
      previous.set(poses);
    }
    assert.equal(wrapped.size,blocks.length);
  }
  sc.releaseStage();
});

test('Stage switches and retries neither consume the gameplay stream nor retain old GPU buffers',t=>{
  const sc=horizon(),g=sc.mesh.geometry,mat=sc.material;
  let freed=0,shaders=0,shared=0;
  const watch=()=>shared++;
  reliefMap.value.addEventListener('dispose',watch);
  t.after(()=>reliefMap.value.removeEventListener('dispose',watch));
  g.addEventListener('dispose',()=>{assert(g.index && g.attributes.rail);freed++;});
  mat.addEventListener('dispose',()=>shaders++);
  const sky={uSunDir:{value:new T.Vector3(.25,.18,-1)},uHorizon:{value:new T.Color(0x587bbb)}};
  sc.reflectSky(sky);
  t.mock.method(Math,'random',()=>assert.fail('scenery consumed gameplay RNG'));
  sc.setDrawDistance(840);
  start(sc,1);
  const layout=g.attributes.position.array.slice(), offsets=sc.poses.slice();
  const lowCount=g.drawRange.count;
  sc.update(1,CRUISE);
  start(sc,26);
  assert.equal(freed,1);
  assert.notDeepEqual(sc.poses,offsets);
  sc.releaseStage();sc.releaseStage();
  assert.equal(freed,2);
  assert.equal(shaders,1);
  assert(!sc.mesh.visible && !g.index && !g.groups.length && !sc.blocks.length);
  assert.deepEqual(Object.keys(g.attributes),[]);
  start(sc,1);
  assert.equal(g.drawRange.count,lowCount);
  assert.deepEqual(g.attributes.position.array,layout);
  assert.deepEqual(sc.poses,offsets);
  assert.equal(mat.uniforms.time.value,0);
  assert.equal(mat.uniforms.sunlight,sky.uSunDir);
  assert.equal(mat.uniforms.horizon,sky.uHorizon);
  assert.equal(mat.uniforms.mineral,reliefMap);
  sc.releaseStage();
  assert.equal(freed,3);
  assert.equal(shaders,2);
  assert.equal(shared,0);
});
