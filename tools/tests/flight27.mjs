import test from 'node:test';
import { GroundWash } from '../../src/refit/groundWash.mjs';
import { Ejecta } from '../../src/refit/ejecta.mjs';
import assert from 'node:assert/strict';
import * as T from 'three';
import { AudioEngine } from '../../src/core/audio.js';
import { Particles } from '../../src/core/particles.js';
import { detonateCharge } from '../../src/game/ordnance.mjs';
import { Kestrel } from '../../src/refit/kestrel.mjs';
import { Fragments, alloy } from '../../src/refit/fragments.mjs';
import { BlastVolume } from '../../src/refit/energy.mjs';
import { Landscape } from '../../src/world/frontier.mjs';
import { tree, meadow } from '../../src/world/ecology.mjs';
import { sprigAtlas } from '../../src/world/sprigs.mjs';
import { cumulus } from '../../src/world/skyMeshes.mjs';
import { facility } from '../../src/world/airfield.mjs';

test('The three baked parts are shared, but deployment and orientation belong to each missile',()=>{
  const a=new Kestrel(new T.Sprite()),b=new Kestrel(new T.Sprite());
  const dir=new T.Vector3(-52,27,-305),v=new T.Vector3();
  for(const mesh of a.children.slice(0,3)) {
    const g=mesh.geometry;
    assert.equal(g,b.children[a.children.indexOf(mesh)].geometry);
    assert(g.attributes.position.array.every(Number.isFinite));
    assert(g.index.array.every(i=>i<g.attributes.position.count));
    const tri=new T.Triangle();
    for(let j=0;j<g.index.count;j+=3){
      for(const [k,p] of [tri.a,tri.b,tri.c].entries())
        p.fromBufferAttribute(g.attributes.position,g.index.getX(j+k));
      assert(tri.getArea()>1e-8);
    }
  }
  a.orient(dir,0);
  b.orient(dir,.22);
  assert(a.port.rotation.y>1 && a.port.rotation.y===-a.starboard.rotation.y);
  assert.equal(b.port.rotation.y,0);
  for(const t of [0,.033,.1,.24,1.52]) {
    a.orient(dir,t);
    assert(a.exhaust(v).normalize().dot(dir.clone().normalize())<-.99999);
    assert(a.flame.scale.z>0 && a.halo.scale.x>0);
  }
  a.orient(dir,0);
  assert(a.port.rotation.y>1);
});

test('Only one damage event at the swept point, with separate radius and damage upgrades',()=>{
  for(const [radMul,dmgMul] of [[1,1],[1.25,1],[1,1.3],[1.35,1.625]]) {
    const shot={mesh:new T.Object3D(), active:true, radMul,dmgMul,trailCol:0xffe268};
    const p=shot.mesh.position.set(-27,42,-168);
    const log=[];
    const game={
      boss:{alive:true,hitTest:q=>q===p,addScorch:q=>log.push(['mark',q])},
      explodeAt:(q,big,opts)=>log.push(['fire',q,big,opts.scaleMul]),
      particles:{missileImpact:(...args)=>log.push(['shell',...args])},
      _areaDamage:(...args)=>log.push(['damage',...args]),
    };
    detonateCharge(game,shot);detonateCharge(game,shot);
    assert(!shot.active && !shot.mesh.visible);
    assert.deepEqual(log,[
      ['mark',p],['fire',p,true,1.14],['shell',p,27*radMul,shot.trailCol],
      ['damage',p,27*radMul,5*dmgMul,true],
    ]);
  }
});

test('Heavy fire clouds respect the reduced particle budget and clear every pooled instance',()=>{
  for(const budgetScale of [.46,1]){
    const jobs=[],combustion=new BlastVolume();
    const fx={
      budgetScale,combustion,fragments:{burst(){}},tex:{spark:[]},
      flash(){},smoke(){},sparks(){},fireball(){},ring(){},emit(){},_spawnSprite(){},
      _after:(delay,fn)=>jobs.push({delay,fn}),
    };
    Particles.prototype.bombBlast.call(fx,0,40,-150,1.4,true);
    assert.equal(combustion.slots[0].r,42);
    for(const job of jobs.sort((a,b)=>a.delay-b.delay))job.fn();
    combustion.advance(.1);
    assert.equal(combustion.count,budgetScale<.7?16:33);
    assert(combustion.instanceMatrix.array.every(Number.isFinite));
    combustion.advance(2);
    assert.equal(combustion.count,0);
    assert(!combustion.visible);
  }
});

test('Louder bomb mix is player-only, suppresses all layers on mute and keeps the master unchanged',()=>{
  const sfx=new AudioEngine(), samples=[],osc=[],noise=[];
  sfx.ctx={currentTime:5};
  sfx._playSample=(...args)=>samples.push(args);
  sfx._osc=(...args)=>osc.push(args);
  sfx._noise=(...args)=>noise.push(args);
  sfx.bomb();sfx.bomb(true);
  assert.deepEqual(samples,[['explosionBig',.68,.70],['explosionBig',.68*1.34,.70]]);
  assert.equal(sfx.volume,1);
  const before=[samples.length,osc.length,noise.length];
  sfx.setMuted(true);sfx.bomb(true);
  assert.deepEqual([samples.length,osc.length,noise.length],before);
});

test('Bark, broadleaf, needles and weeds remain registered to their own surfaces',()=>{
  const tex=sprigAtlas(256),data=tex.image.data;
  for(let k=0;k<3;k++){
    let ink=0;
    for(let j=k;j<data.length;j+=4)if(data[j]>60)ink++;
    assert(ink>3000 && ink<50000);
  }
  assert(tex.generateMipmaps && tex.userData.shared);
  tex.dispose();
  const g=new Landscape(197);
  tree(g,g.detail,160,44,-44,18,22);
  tree(g,g.detail,134,55,-69,22,6);
  meadow(g,g.detail,123,27,-20,24,22,1);
  const modes=new Set(g.kind.map((_,j)=>g.local[2*j]));
  for(const code of [-13,-11,-9,-7,-4,1,4,7])assert(modes.has(code));
  assert(g.xyz.every(Number.isFinite) && g.index.every(i=>i<g.kind.length));
  assert(g.detailRuns.every(([start,end],i,r)=>end>start && (!i || r[i-1][1]<=start)));
  assert(g.kind.every((_,i)=>g.xyz[3*i]>80));
});

test('Weather fronts reuse distinct cloud meshes, relay scans do not rotate the base',()=>{
  const weather=cumulus({}), seen=new Map();
  const children=weather.group.children;
  for(let wave=1;wave<=26;wave++){
    weather.setWeather(wave);
    for(const bank of children){
      if(!seen.has(bank.geometry)){
        seen.set(bank.geometry,bank.name);
        assert(bank.geometry.attributes.position.array.every(Number.isFinite));
        assert(bank.geometry.attributes.normal.array.every(Number.isFinite));
      }
      assert.equal(bank.name,seen.get(bank.geometry));
    }
  }
  assert.equal(seen.size,5);
  assert.deepEqual(new Set(seen.values()),new Set(['cumulus','tower','lens','streets']));
  seen.forEach((_,g)=>g.dispose());children[0].material.dispose();
  const root=facility('satellitedish_large'),axis=root.getObjectByName('Relay azimuth');
  assert(axis.getObjectByName('Segmented parabolic reflector'));
  const base=root.children[0];
  assert(base!==axis);
  const matrix=base.matrix.clone();
  axis.rotation.y+=1;
  root.updateMatrixWorld();
  assert(base.matrix.equals(matrix));
  assert.equal(facility('satellitedish_large').getObjectByName('Relay azimuth').rotation.y,0);
});

test('A wave change cancels pending fireballs, smoke, projectiles and fragments before pool reuse',()=>{
  const combustion=new BlastVolume(),fragments=new Fragments(),ejecta=new Ejecta();
  const wash=new GroundWash();
  const fx={
    wash,ejecta,
    _pending:[{t:.05,fn(){assert.fail('stale blast')}}], combustion,fragments,
    ringPool:[{visible:true}],addSprites:[{visible:true}],normSprites:[{visible:true}],
    points:{visible:true},geo:{attributes:{size:{}}},activeCount:2,
    activeIndex:new Int16Array([0,1]),sizes:new Float32Array([4,2]),life:new Float32Array([1,1])
  };
  combustion.ignite(3,24,-101,42,1.4,1);fragments.burst(3,24,-101,alloy,2);
  combustion.advance(.1);fragments.advance(.1,46);
  ejecta.launch(3,24,-101,1,10,61,2,.7,0xfff0b1,1,-33);
  ejecta.advance(.1,46);
  assert(combustion.visible && fragments.visible && ejecta.visible);
  wash.burst(3,-101,'water',true);
  wash.advance(.1,46);
  assert(wash.visible);
  Particles.prototype.clear.call(fx);
  wash.advance(.1,46);
  assert(!wash.visible);
  assert.equal(wash.geometry.drawRange.count,0);
  assert.deepEqual(Array.from(fx.activeIndex),[-1,-1]);
  assert.equal(fx.activeCount+fx._pending.length,0);
  assert(!fx.points.visible && !fx.ringPool[0].visible && !fx.addSprites[0].visible && !fx.normSprites[0].visible);
  combustion.advance(.1);fragments.advance(.1,46);
  ejecta.advance(.1,46);
  assert.equal(combustion.count+fragments.count+ejecta.count,0);
  combustion.ignite(0,12,-60,5,1,.4);combustion.advance(.1);
  assert.equal(combustion.count,4);
});
