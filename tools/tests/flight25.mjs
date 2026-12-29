import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene,Vector3,MeshBasicMaterial} from 'three';
import {bankLimit} from '../../src/game/contact.mjs';
import {iceBank} from '../../src/world/polar.mjs';
import {fronts,PressureWave,touchesFront} from '../../src/entities/pressureWave.mjs';
import {BossArsenal} from '../../src/entities/bossArsenal.mjs';
import {interceptor} from '../../src/refit/interceptor.mjs';
import {buildCourse} from '../../src/world/courseMesh.mjs';
import {makeCourse} from '../../src/world/course.mjs';
import {WAVES} from '../../src/game/waves.js';
import {CRUISE,BOOST,BRAKE} from '../../src/game/drive.mjs';

const waves=[3,6,9,12,14,16,18,21,26];
const speeds=[BRAKE*CRUISE,CRUISE,BOOST*CRUISE];

test('Glass Helix at 27 s keeps VEGA inside the whole stack before reaching the lower shelf',()=>{
  const layers=[];
  const bank=iceBank(-4,19,false,(x,y,z,r,h)=>{
    if(Math.abs(z+170.893)<.01 && x>0)layers.push({x,y,z,r,h});
  });
  const shelf=layers.find(c=>Math.abs(c.y-30.045)<.01);
  assert(shelf && layers.length>3);
  // The old lift correction here was 10.0 units in one 30 Hz tick.
  assert(shelf.y+shelf.h+4.4-35.1>9.9);
  for(const hz of [20,30,60,120])for(const speed of speeds) {
    let before=Infinity;
    for(let ahead=180;ahead>=-68;ahead-=speed/hz){
      const edge=Math.min(...layers.map(c=>bankLimit(c.x,c.r,ahead)));
      assert(edge>60);
      if(Number.isFinite(before)) assert(before-edge<=.48*speed/hz+1e-7);
      for(const c of layers) {
        assert.equal(bankLimit(c.x,c.r,ahead),bankLimit(-c.x,c.r,ahead));
        if(Math.abs(ahead)<c.r+13)assert(edge+14<c.x-c.r);
      }
      before=edge;
    }
  }
  bank.geometry.dispose();
});

test('Every plasma front covers the advertised lock and has an escape inside the flight envelope',()=>{
  assert.deepEqual(Object.keys(fronts).map(Number),waves);
  const designs=new Set();
  for(const id of waves) {
    const a=fronts[id], paths=a.paths();
    designs.add(JSON.stringify(paths));
    assert(touchesFront(paths,0,0,a.radius));
    // Also check a pilot already on either edge. There must be a way
    // back toward the centre, without spending boost or rolling.
    for(const sx of [-1,1])for(const sy of [-1,1]) {
      let gap=false;
      for(let i=0;i<32;i++)for(let j=0;j<32;j++)
        if(!touchesFront(paths,i*sx,j*sy,a.radius+2.3+5))gap=true;
      assert(gap,a.name+' has no margin');
    }
  }
  assert.equal(designs.size,waves.length);
  const line=[[[-18,3],[17,3]]];
  assert(touchesFront(line,0,2.5,1));
  assert(!touchesFront(line,0,5,1));
});

function rig(id){
  const core={active:true,alive:true,radius:4,worldPos:out=>out.set(-27,50,-191)};
  const boss={scene:new Scene(),group:new Group(),core,weakpoints:[core],time:0,phase:2,
    fireCd:0,spawnCd:1,ringCd:2,specialCd:1.85,_broadsideFx(){}};
  const gun=new BossArsenal(boss,id,null);
  gun.index=1; // second attack of the encounter
  const log={warnings:0,damage:[],rings:0,charges:0};
  const game={player:{x:12,y:40,radius:2.3},_bossPhaseNum:2,
    hud:{setVolley(s){if(s===gun.front.spec) log.warnings++}},
    particles:{weaponTelegraph(){log.charges++},ring(){log.rings++}},
    _enemyDamage:()=>17,damagePlayer(n,source,meta){log.damage.push([n,source,meta.special])},
    proj:{fireEnemy(){assert.fail('The regular volley overlapped the plasma front')}}};
  function tick(dt,scroll=18.4){boss.time+=dt;gun.update(dt,game,scroll);}
  return {gun,boss,log,game,tick};
}

test('Nine second attacks have real travel, one contact, then a marked opening',()=>{
  for(const id of waves){
    let previous=Infinity;
    for(const speed of speeds) {
      const {gun,boss,log,tick}=rig(id);
      for(let i=0;i<240&&!gun.vent;i++) {
        tick(1/60,speed);
        if(boss.time<1.85)assert.equal(log.damage.length,0);
      }
      assert(gun.vent>0 && gun.vents.visible && !gun.front.mesh.visible);
      assert(boss.time>2.35 && boss.time<=previous);
      previous=boss.time;
      assert(log.warnings>75 && log.charges===1);
      for(let i=0;i<32;i++)tick(1/60,speed);
      assert.deepEqual(log.damage,[[17,'bullet',fronts[id].name]]);
      const mesh=gun.front.mesh;
      assert(mesh.geometry.attributes.position.array.every(Number.isFinite));
      assert(mesh.geometry.index.array.every(i=>i<mesh.geometry.attributes.position.count));
      let released=false;
      mesh.geometry.addEventListener('dispose',()=>{released=true});
      gun.destroy();
      assert(released);
    }
  }
});

test('Fixed lock, rolling and cancellation work during a special attack',()=>{
  for(const id of waves)for(const mode of ['dodge','roll','exit']){
    const {gun,game,boss,tick,log}=rig(id);
    for(let i=0;i<30;i++)tick(1/30);
    assert(gun.front.mesh.visible && !gun.front.launched);
    if(mode==='dodge')game.player.x+=95;
    if(mode==='roll')game.player.rolling=true;
    if(mode==='exit')boss.offscreen=true;
    for(let i=0;i<90;i++)tick(1/30);
    assert.equal(log.damage.length,0);
    assert.equal(log.rings,mode==='roll'?1:0);
    assert(!gun.front.mesh.visible);
    if(mode==='exit'){
      assert(!gun.vent && !gun.plan);
      boss.offscreen=false;
      game.player.x=-29;
      for(let i=0;i<25;i++)tick(1/30);
      assert(gun.plan===gun.front && gun.lock.x===-29 && log.charges===2);
    }
    gun.destroy();
  }
});

test('A fast diagonal dodge is sampled at the front crossing rather than the tick endpoint',()=>{
  for(const fps of [20,30,60,120]){
    const front=new PressureWave(3,0xffff00);
    const center=new Vector3(0,28,-100), lock=new Vector3(0,28,-20);
    const game={_startX:0,_startY:18,player:{x:0,y:38,radius:2.3},_enemyDamage:()=>14,
      damagePlayer(){this.hits=(this.hits??0)+1}};
    front.update(1/fps,game,lock,center,1,0,0,1,0);
    front.travel=1-.5*front.speed/80/fps;
    assert(front.update(1/fps,game,lock,center,1,2,0,1,2));
    assert.equal(game.hits,1);
    front.mesh.geometry.dispose();front.mesh.material.dispose();
  }
});

test('Fighter hulls have distinct indexed surfaces and use the existing mount scale',()=>{
  const sizes=new Set();
  for(const [id,size] of [['drone',15.4],['lancer',18.4],['ray',19.6]]) {
    const m=interceptor(id,size,null),g=m.geometry;
    g.computeBoundingBox();
    sizes.add(g.boundingBox.max.x);
    assert.equal(m.scale.x,size);
    assert(g.index.count>2500 && g.attributes.position.array.every(Number.isFinite));
    assert(g.attributes.normal.array.every(Number.isFinite));
    assert(g.boundingBox.max.x<=.57 && g.boundingBox.min.z>=-.58);
    m.geometry.dispose();m.material.dispose();
  }
  assert.equal(sizes.size,3);
});

test('The waterline fades into the channel, independently of the vertical falls',()=>{
  const wave=4,c=makeCourse(wave);
  const root=buildCourse(c,WAVES[wave].zone.rock,new MeshBasicMaterial({vertexColors:true}));
  const stream=root.getObjectByName('Cascades and shoreline');
  const {swell,position}=stream.geometry.attributes;
  assert.equal(swell.count,position.count);
  assert.deepEqual(new Set(swell.array),new Set([-1,0,1]));
});
