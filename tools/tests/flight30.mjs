import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {WAVES} from '../../src/game/waves.js';
import {bossHulls,rivalHulls,hulls,locateStrike,splitDelay,surface} from '../../src/game/breakup.mjs';
import {DamageAudio,cuts,perspective} from '../../src/core/damageAudio.mjs';
import {DamageEffects} from '../../src/refit/damageEffects.mjs';
import {Ejecta} from '../../src/refit/ejecta.mjs';
import {BlastVolume} from '../../src/refit/energy.mjs';
import {Debris} from '../../src/core/debris.js';

test('Every spawnable enemy has a breakup profile, including the extended campaign',async()=>{
  const source=await readFile(new URL('../../src/entities/enemies.js',import.meta.url),'utf8');
  const stats=source.slice(source.indexOf('const STATS ='),source.indexOf('const BUILDERS ='));
  const types=[...stats.matchAll(/^\s*(\w+):\s*\{\s*hp:/gm)].map(m=>m[1]);
  assert.deepEqual(Object.keys(hulls).sort(),types.sort());
  assert.equal(new Set(Object.values(hulls).map(h=>h.family)).size,8);
  for(const h of Object.values(hulls)){
    assert(h.pitch>0 && h.power>0 && h.trail>0 && Number.isInteger(h.paint));
    const steps=splitDelay(h);
    assert(steps.every((t,i)=>t>0 && t<1 && (!i||steps[i-1]<t)));
  }
  assert.equal(splitDelay(hulls.bomber).length,3);
  assert.equal(splitDelay(hulls.ray).length,0);
});

test('Assisted contact is clamped to the hull and never edits projectile coordinates',()=>{
  const e={radius:10,phase:-1,mesh:new T.Group()};
  const origin=new T.Vector3(-22,15,31),point=new T.Vector3(-14,12,7);
  const d=locateStrike(e,point,origin);
  assert.equal(d.side,-1);
  assert(d.x<0 && d.y>0 && Math.hypot(d.x/.92,d.y/.34)<=1.00001 && d.z>0);
  assert.equal(d.graze,1);
  assert.deepEqual(point.toArray(),[-14,12,7]);
  assert.deepEqual(origin.toArray(),[-22,15,31]);
  assert.equal(locateStrike(e,new T.Vector3(4,0,2)).side,1);
  assert.equal(locateStrike(e,e.mesh.position).side,-1);
  assert.equal(e.strike.graze,0);
});

test('Spray follows the rail while airborne shrapnel keeps its own velocity and the pool stays bounded',()=>{
  const pool=new Ejecta();
  const launch=(kind,n,budget)=>pool.launch(2,14,-110,kind,n,35,1,1,0xffab23,budget,-32);
  launch(3,8,.5);launch(0,4,1);
  pool.advance(.1,50);
  assert.equal(pool.count,8);
  assert.equal(pool.slots[0].z,-105);
  assert.equal(pool.slots[4].z,-110);
  launch(2,380,1);pool.advance(.05,0);
  assert.equal(pool.count,pool.slots.length);
  assert(pool.instanceMatrix.array.every(Number.isFinite));
  pool.advance(2,0);
  assert.equal(pool.count,0);
  launch(1,8,1);pool.clearBursts();pool.advance(.02,0);
  assert(!pool.visible && pool.head===0);
});

test('After discharges, reused blast volumes recover ordinary bomb heat and motion',()=>{
  const pool=new BlastVolume(1);
  pool.ignite(0,0,-100,8,.5,.4,{charged:true,orbit:true,vx:23,stretch:1.4});
  pool.advance(.1);
  assert.equal(pool.count,4);
  assert(pool.instanceMatrix.array[12]>0);
  const phase=pool.geometry.attributes.lifeSeed;
  assert.equal(phase.getZ(0),1);
  assert.equal(phase.getW(0),1);
  pool.ignite(0,0,-100,8,.8,1);
  pool.advance(.1);
  assert.equal(pool.count,9);
  assert.equal(pool.instanceMatrix.array[12],0);
  assert.equal(phase.getZ(0)+phase.getW(0),0);
  pool.resetBursts();pool.advance(.01);
  assert.equal(pool.count,0);
});

test('Airframe fragments hit the swept waterline once and travel freely in orbit',()=>{
  class TestDebris extends Debris { _load(){} }
  const parts=new TestDebris(new T.Group()), contacts=[];
  const observer={contact:(p,mat)=>contacts.push([p.clone(),mat])};
  const burst=floor=>parts.burst(0,1,-135,{hull:hulls.fighter,radius:8,count:4,surface:floor});
  burst('water');
  for(const m of parts.active){
    assert(m.geometry.attributes.position.array.every(Number.isFinite));
    assert(m.geometry.attributes.normal.array.every(Number.isFinite));
    m.position.set(0,1,-135);
    m.userData.vel.set(30,-60,0);
  }
  parts.update(.05,observer);parts.update(.05,observer);
  assert.equal(contacts.length,1);
  assert.equal(contacts[0][1],'water');
  assert.equal(contacts[0][0].y,0);
  assert(contacts[0][0].x>0 && contacts[0][0].x<1);
  assert.equal(parts.active.length,0);
  burst('orbit');
  for(const m of parts.active)m.userData.vel.y=-120;
  parts.update(.1,observer);
  assert.equal(parts.active.length,4);
  assert.equal(contacts.length,1);
  parts.clear();
  assert.equal(parts.active.length,0);
});

test('No premature waterline effect in flight, and the final detonation survives aircraft removal',()=>{
  const after=[],sounds=[],booms=[];
  const p=new T.Vector3(-14,45,-120);
  const noop=()=>{};
  const fx={budgetScale:1,flash:noop,smoke:noop,fireball:noop,ring:noop,emit:noop,
    ejecta:{launch:noop},combustion:{ignite:(...v)=>booms.push(v)},_after:(t,fn)=>after.push(fn)};
  const g={particles:fx,zone:{id:'sea'},player:{x:10},debris:{burst:noop},shake:0,camKick:0,_flashLight:noop};
  const damage=new DamageEffects(g,{kill:()=>sounds.push('kill'),secondary:()=>sounds.push('secondary')},-20);
  damage.destroy({mesh:{position:p},type:'bomber',tier:'heavy',radius:10});
  assert.equal(booms.length,1);
  assert.deepEqual(sounds,['kill']);
  p.set(300,300,300);
  for(const fn of after)fn();
  assert.deepEqual(sounds,['kill','secondary','secondary','secondary']);
  assert(booms.every(([x,y,z])=>x<0 && y>40 && z<0));
  assert.deepEqual(['sea','gorge','jade','rift','ember','dune','mesa','ice','belt','syzygy'].map(surface),
    ['water','water','water','lava','lava','rock','rock','ice','orbit','orbit']);
});

test('All nine mono cues have audible data, 40 ms silent guard intervals and valid sample offsets',async()=>{
  const bytes=await readFile(new URL('../../assets/audio/flight/damage-30.wav',import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.readUInt16LE(22),1);
  assert.equal(bytes.readUInt16LE(34),16);
  const rate=bytes.readUInt32LE(24);
  assert.equal(rate,32000);
  const pcm=bytes.subarray(bytes.indexOf('data')+8);
  assert.equal(Object.keys(cuts).length,9);
  for(const [name,[start,duration]] of Object.entries(cuts)){
    const begin=start*rate/500, end=(start+duration)*rate/500;
    assert(end+40*rate/500<=pcm.length,name);
    assert(pcm.subarray(begin,end).some(x=>x),name);
    assert(!pcm.subarray(end,end+40*rate/500).some(x=>x),name);
  }
});

test('Full stereo feedback retains a heavy kill through a swarm and honours pause for a movie or mute',()=>{
  const near=perspective(-29,40),far=perspective(70,320);
  assert(near.pan<0 && far.pan>0 && near.level>far.level && near.delay<far.delay && near.cutoff>far.cutoff);
  const cues=[];
  const engine={ctx:{currentTime:0},enabled:true,_playSample:()=>{},_noise:()=>{},_osc:()=>{}};
  const audio=new DamageAudio(engine);
  audio._cue=(name,p)=>cues.push([name,p]);
  for(let i=0;i<20;i++)audio.kill(hulls.drone,-44,-55,false,false);
  audio.kill(hulls.frigate,75,-95,true,false);
  assert.equal(audio.count,4);
  assert.equal(cues.filter(c=>c[0]==='roar').length,1);
  assert(cues.at(-1)[1].priority);
  audio.reset();
  cues.length=0;
  audio.hit(hulls.lancer,0,-100,1,false,0,true);
  audio.hit(hulls.ray,0,-100,1,false,0);
  audio.hit(hulls.ray,0,-100,1,false,0);
  assert.deepEqual(cues.map(c=>c[0]),['punch','arc']);
  engine._movie=true;
  audio.kill(hulls.fighter,5,-80,false,false);
  engine._movie=false;engine.enabled=false;
  audio.surface('water',0,-50,true);
  assert.equal(cues.length,2);
});

test('Glancing steel, rock chips and water landings use distinct cues, with a fallback before PCM decoding',()=>{
  const samples=[];
  const engine={ctx:{currentTime:1},enabled:true,_playSample:(name)=>samples.push(name),_noise:()=>{},_osc:()=>{}};
  const audio=new DamageAudio(engine);
  audio.kill(hulls.frigate,0,-100,true,false);
  assert(samples.includes('explosionBig'));
  const cues=[];audio._cue=(name,p,level,rate)=>cues.push([name,rate]);
  for(const hull of [hulls.quadtank,hulls.frigate]){
    engine.ctx.currentTime+=1;
    audio.hit(hull,0,-90,1,false,.91);
  }
  assert.equal(cues[1][0],'ring');
  assert.equal(cues[3][0],'ring');
  assert(cues[3][1]<cues[1][1]);
  for(const mat of ['rock','water','orbit']){
    engine.ctx.currentTime+=1;
    audio.surface(mat,-5,-50);
  }
  assert.deepEqual(cues.slice(4).map(c=>c[0]),['punch','tear','spray']);
});

test('Each scripted boss uses its own core and breaks up at the original sockets after disposal',()=>{
  const waves=WAVES.flatMap((w,i)=>w?.boss?[i]:[]);
  assert.deepEqual(Object.keys(bossHulls).map(Number),waves);
  assert.equal(rivalHulls.length,2);
  assert.notEqual(rivalHulls[0].family,rivalHulls[1].family);
  const queue=[],fires=[],noop=()=>{};
  const fx={budgetScale:1,_after:(t,fn)=>queue.push([t,fn]),ejecta:{launch:noop},flash:noop,
    ring:noop,combustion:{ignite:(...p)=>fires.push(p.slice(0,3))}};
  const g={wave:3,zone:{id:'sea'},player:{x:10},shake:0,particles:fx,debris:{burst:noop},_flashLight:noop};
  const damage=new DamageEffects(g,{detonate:noop},-20);
  const center=new T.Vector3(0,45,-144),mount=new T.Vector3(25,54,-142);
  const released=[];
  damage.collapse({pos:()=>center,weakpoints:[{worldPos:p=>p.copy(mount)}]},()=>released.push(fires.length));
  center.set(0,0,0);mount.set(0,0,0);
  assert.equal(fires.length,0);
  for(const [,fn] of queue.sort(([a],[b])=>a-b))fn();
  assert.deepEqual(fires[0],[25,54,-142]);
  assert.deepEqual(released,[5]);
  assert.deepEqual(fires[released[0]],[0,45,-144]);
  assert.equal(fires.length,12);
});
