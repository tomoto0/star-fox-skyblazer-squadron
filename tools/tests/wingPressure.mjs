import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { WingRaids, availableWing, lockChance, lockLimit, pickWing, wingLane } from '../../src/game/wingPressure.mjs';

function pilot(z=-75) {
  return {hp:100,maxHp:100,danger:0,hidden:0,targetedBy:0,x:12,y:33,z,
    mesh:{visible:true,position:new Vector3(12,33,z)}};
}

function field(wave=13) {
  const contacts=[];
  const game={state:'playing',wave,zone:{id:'dune'},waveTimer:18,
    waveSpec:{length:74},hazards:{imminent:false},wingmates:{list:[pilot()]},
    terrain:{passChunkAt:()=>null,courseAt:()=>null,traceCourse:()=>null},
    forEachWorldObstacle:()=>{},enemies:{list:[],queue:[],spawn(type,opts){contacts.push({type,...opts});}}};
  return {game,contacts};
}

test('Lock pressure rises into the late campaign while a weak pilot has only one ordinary lock',()=>{
  const w=pilot();
  for(let wave=1;wave<=26;wave++){
    assert(lockChance(wave,true)>lockChance(wave,false));
    for(const ground of [true,false]){
      const p=lockChance(wave,ground);
      assert(p>=lockChance(wave-1,ground) && p<1);
    }
    w.hp=100;
    assert.equal(lockLimit(w,wave),wave<7?1:2);
    w.hp=35;
    assert.equal(lockLimit(w,wave),1);
  }
  assert(lockChance(24,false)>lockChance(16,false));
});

test('A fresh wing is preferred over a second lock or a critically damaged fighter',()=>{
  const a=pilot(),b=pilot(-105),pos={x:10,z:-235};
  const choose=()=>pickWing([a,b],pos,16,()=>.5);
  a.targetedBy=1;
  assert.equal(choose(),b);
  a.targetedBy=0;a.hp=60;
  assert.equal(choose(),b);
  a.hp=34;b.targetedBy=1;
  assert.equal(choose(),b);
  b.danger=4;
  assert.equal(choose(),a);
  a.targetedBy=1;
  assert.equal(choose(),null);
  a.hp=90;
  assert.equal(choose(),a);
  assert.equal(pickWing([a,b],pos,3),null);
  for(const change of [{hp:0},{hidden:3},{danger:3},{mesh:{visible:false}}]){
    assert(!availableWing({...a,...change}));
  }
  for(const z of [-80,-120,-370])assert.equal(pickWing([a],{x:0,z},26),null);
});

test('Raids alternate batteries and fighters in open ground without banking spawns during a tunnel',()=>{
  const {game,contacts}=field(),raids=new WingRaids();
  game.terrain.passChunkAt=()=>({userData:{pass:{}}});
  for(let i=0;i<60;i++){
    game.waveTimer+=.25;
    raids.update(game);
  }
  assert.equal(contacts.length,0);
  game.terrain.passChunkAt=()=>null;
  game.waveTimer++;
  for(let i=0;i<60;i++)raids.update(game);
  assert.equal(contacts.length,1);
  assert.equal(contacts[0].type,'launcher');
  game.waveTimer+=15;
  raids.update(game);
  assert.equal(contacts[1].type,'fighter');
  for(const c of contacts){
    assert(c.wingRaid && c.allyTarget===game.wingmates.list[0]);
    assert(c.allyTarget.z-c.z>100 && Math.abs(c.x)>32);
  }
  raids.reset();
  assert.equal(raids.count,0);
  game.zone.id='belt';
  raids.update(game);
  assert(['fighter','skytalon'].includes(contacts.at(-1).type));
});

test('Do not add raids in occupied terrain, during a hazard, ahead of a boss or with no live allies',()=>{
  for(const block of [
    g=>g.forEachWorldObstacle=cb=>cb(0,12,-230,170,60),
    g=>g.terrain.courseAt=()=>({}),
    g=>g.hazards.imminent=true,
    g=>g.waveSpec={boss:'test',bossAt:26},
    g=>g.wingmates.list[0].hidden=2,
    g=>g.enemies.queue=[1,2,3],
    g=>g.enemies.list=Array(12).fill({}),
  ]){
    const {game,contacts}=field();
    block(game);
    new WingRaids().update(game);
    assert.equal(contacts.length,0);
  }
});

test('A scheduled round loses permission on a wall, a lost target, a dead gun or a change of state',()=>{
  const {game}=field(),w=pilot(),gun={alive:true,allyTarget:w};
  const port=new Vector3(12,6,-210);
  const ready=()=>wingLane(game,gun,w,port);
  assert(ready());
  game.forEachWorldObstacle=cb=>cb(12,20,-144,8,20);
  assert(!ready());
  game.forEachWorldObstacle=()=>{};
  game.terrain.traceCourse=()=>true;
  assert(!ready());
  game.terrain.traceCourse=()=>null;
  w.danger=4;assert(!ready());w.danger=0;
  gun.dying=true;assert(!ready());gun.dying=false;
  gun.allyTarget=pilot();assert(!ready());gun.allyTarget=w;
  w.hidden=2;assert(!ready());w.hidden=0;
  game.boss={alive:true};assert(!ready());game.boss=null;
  game.state='waveclear';assert(!ready());game.state='playing';
  assert(ready());
  port.z=-110;assert(!ready());
});
