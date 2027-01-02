import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {SHIPS} from '../../src/game/career.mjs';
import {atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {fly,PILOT_MAX_SPEED} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
function place(s,x,y,z){
  s.prev.copy(s.pos.set(x,y,z));s.vel.setScalar(0);
}
function duel(ship,map=field('test',1200,2400,'space',25,0),fx){
  const m=new DuelMatch(map,ship,1,fx);
  place(m.pilot,0,map.altitude,0);place(m.ace,0,map.altitude,-120);
  m.ai.next=1; // Isolate the first volley before the next AI decision.
  return m;
}
// Start a round already in flight, without inventing a different pool entry.
function incoming(m,kind,x=0,z=-24){
  m.launch(m.ace,kind);
  const b=m.rounds.find(r=>r.live&&!r.reflected);
  b.pos.set(x,m.pilot.pos.y,z);b.vel.set(0,0,b.vel.length());
  return b;
}

for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
  test(`${map.id}: both roll directions counter real launches on every airframe`,()=>{
    for(const {id} of SHIPS)for(const kind of ['laser','rocket']){
      const events=[];
      const m=duel(id,map,(...args)=>events.push(args)),{pilot:p,ace:e}=m;
      place(p,0,map.altitude,30);place(e,0,map.altitude,-30);
      assert.equal(p.deflectTime,0);
      m.launch(e,kind);
      const b=m.rounds[0],speed=b.vel.length();
      m.advance(1/30,{roll:kind==='laser'?-1:1});
      for(let i=0;i<30&&!b.reflected;i++)m.step(1/90,{});
      assert(b.live&&b.reflected&&b.owner===p&&b.kind===kind,id);
      assert.equal(b.life,2.2);near(b.vel.length(),speed*2.05);
      assert.equal(p.deflectTime,.45);
      assert.equal(p.hits,0);assert.equal(e.hp,e.build.maxHp);
      const reflections=events.filter(([type])=>type==='reflect');
      assert.equal(reflections.length,1);
      assert(reflections[0][1]===p&&reflections[0][2]===b);
      m.advance(.1,{});
      assert(!b.live);near(p.deflectTime,.35);
      assert.equal(p.hp,p.build.maxHp);near(e.hp,e.build.maxHp-5.5);
      assert.deepEqual([p.shots,p.hits,e.shots,e.hits],[1,1,1,0]);
    }
  });
}

test('Shield edge uses the campaign radius, including Titan but not Phantom hull size',()=>{
  for(const {id} of SHIPS)for(const kind of ['laser','rocket'])for(const inside of [true,false]){
    const m=duel(id),p=m.pilot;
    p.rollTime=.52;
    const radius=id==='titan'?11.4:9.5;
    const b=incoming(m,kind,radius+(inside?-.01:.01));
    m.moveRound(b,.18);
    assert.equal(b.reflected,inside,`${id} ${kind}`);
    assert.equal(p.deflectTime,inside?.45:0);
    assert.equal(p.hp,p.build.maxHp);
    if(kind==='rocket')assert(b.jammed);
  }
});

test('The shield sweeps the boosting pilot, not just either endpoint',()=>{
  const m=duel(),p=m.pilot,dt=.13;
  const b=incoming(m,'laser',0,-520*dt/2);
  p.pos.x=-PILOT_MAX_SPEED*dt/2;p.speedFactor=3.5;
  p.q.setFromUnitVectors(p.forward,new Vector3(1,0,0));
  fly(p,{roll:1,boosting:true},dt,m);
  assert(p.prev.x< -9.5&&p.pos.x>9.5);
  m.moveRound(b,dt);
  assert(b.reflected&&b.live&&b.owner===p);
  assert.equal(p.hp,p.build.maxHp);
});

test('A last-instant laser gets a full return flight and the pilot damage bonus',()=>{
  const m=duel(),{pilot:p,ace:e}=m;
  place(e,0,0,-378);
  p.build.reflectDmgMul=1.6;
  m.launch(e,'laser');
  const b=m.rounds[0];
  m.moveRound(b,.69);
  near(b.life,.01);assert(!b.reflected);
  p.rollTime=.4;m.moveRound(b,.01);
  assert(b.reflected&&b.live);near(b.life,2.2);
  near(b.pos.distanceTo(p.pos),9.5);
  m.moveRound(b,.1);assert(b.live&&!p.hits);
  m.moveRound(b,.3);assert(!b.live&&p.hits===1);
  near(e.hp,e.build.maxHp-8.8);
});

test('Range ends at expiry, not the end of the frame, on both legs',()=>{
  for(const fps of [90,96,120,144])for(const z of [-378,-380]){
    const m=duel();place(m.ace,0,0,z);
    m.pilot.rollTime=.4;m.launch(m.ace,'laser');
    const b=m.rounds[0];
    for(let i=0;b.live&&!b.reflected&&i<fps;i++)m.moveRound(b,1/fps);
    assert.equal(b.reflected,z===-378,`${fps} Hz, z=${z}`);
    assert.equal(b.live,b.reflected);
  }
  const m=duel(),b=incoming(m,'laser');
  m.pilot.rollTime=.4;m.moveRound(b,.05);
  assert(b.reflected);
  b.life=.01;
  // The moving rival will cross the bolt, but only after it burns out.
  m.ace.prev.set(0,0,-27.5);m.ace.pos.set(0,0,-24.5);
  m.moveRound(b,.025);
  assert(!b.live&&!m.pilot.hits);assert.equal(m.ace.hp,m.ace.build.maxHp);
});

test('Only contact flashes DEFLECT; another return renews it and the clock clamps at zero',()=>{
  const m=duel(),p=m.pilot;
  const b=incoming(m,'laser',0,-10);
  b.vel.set(0,0,10);p.rollTime=.61;
  m.moveRound(b,.06);near(b.vel.length(),195);
  m.advance(.2,{});near(p.deflectTime,.25);
  const second=incoming(m,'rocket',p.pos.x,p.pos.z-12);
  m.step(1/90,{});
  assert(second.reflected);near(p.deflectTime,.45);
  m.advance(.47,{});assert.equal(p.deflectTime,0);
});

test('Breaking lock at distance is not a reflection; an expired roll cannot stop a jammed rocket',()=>{
  for(const rolling of [true,false]){
    const m=duel(),p=m.pilot,b=incoming(m,'rocket',0,-80);
    p.rollTime=.55;m.moveRound(b,.05);
    assert(b.live&&b.jammed&&!b.reflected&&b.owner===m.ace);
    assert.equal(p.deflectTime,0);assert.equal(p.shots,0);
    p.rollTime=rolling?.1:0;m.moveRound(b,.3);
    assert.equal(b.reflected,rolling);
    assert.equal(p.hp,p.build.maxHp-(rolling?0:12));
    assert.equal(m.ace.hits,rolling?0:1);
  }
});

test('A late roll leads a fast crossing rival in 3D once, even if the rival rolls',()=>{
  for(const kind of ['laser','rocket']){
    const m=duel(),{pilot:p,ace:e}=m,b=incoming(m,kind);
    place(e,-195,86,126);e.vel.set(85,68,55);
    p.rollTime=.12;e.rollTime=.55;
    m.moveRound(b,.08);
    assert(b.reflected&&b.owner===p);
    const velocity=b.vel.clone();
    for(let i=0;b.live&&i<90;i++){
      e.prev.copy(e.pos);e.pos.addScaledVector(e.vel,1/90);
      m.moveRound(b,1/90);assert(b.vel.equals(velocity));
    }
    assert(!b.live&&b.owner===p);assert.equal(e.shots,1);
    assert.equal(p.hits,1);near(e.hp,e.build.maxHp-5.5);
  }
});

test('A dodged missile does not reacquire; reusing its slot restores normal guidance',()=>{
  const m=duel(),{pilot:p,ace:e}=m,b=incoming(m,'rocket');
  p.rollTime=.12;m.moveRound(b,.08);
  assert(b.reflected&&b.jammed);
  const v=b.vel.clone();
  place(e,65,0,-84);m.moveRound(b,.06);
  assert(b.vel.equals(v));m.moveRound(b,2.15);
  assert(!b.live&&!p.hits&&p.shots===1);assert.equal(e.hp,e.build.maxHp);
  p.rollTime=0;m.launch(e,'rocket');
  assert(b.live&&!b.reflected&&!b.jammed&&b.owner===e);
  assert.equal(b.damage,12);assert.equal(b.life,2.5);near(b.vel.length(),284);
  m.moveRound(b,1/90);assert(b.vel.x<0);
});

test('Fire through the orbital dock opening can be returned; fire from behind its rim cannot',()=>{
  const map=paidArena('drift');
  for(const kind of ['laser','rocket'])for(const x of [0,141]){
    const m=duel('skyblazer',map),{pilot:p,ace:e}=m;
    place(p,x,0,65);place(e,x,0,-65);
    m.sight=x===0;p.rollTime=.56;
    m.launch(e,kind);
    const b=m.rounds[0];assert(b.live);
    m.moveRound(b,.48);
    if(x===0){
      assert(b.live&&b.reflected);m.moveRound(b,.3);
      assert.equal(p.hits,1);near(e.hp,e.build.maxHp-5.5);
    }else{
      assert(!b.live&&!b.reflected&&b.pos.z<0);
      assert.equal(p.deflectTime,0);assert.equal(p.shots,0);
    }
    assert.equal(p.hp,p.build.maxHp);
  }
});

test('Thin cover wins on both legs, including inside the shield or rival hit sphere',()=>{
  for(const kind of ['laser','rocket'])for(const wall of [-4,-60,-116]){
    const m=duel('titan'),{pilot:p,ace:e}=m,b=incoming(m,kind);
    solid(m.map,'plate',0,0,wall,18,18,.1);
    p.rollTime=.5;m.sight=false;m.moveRound(b,.12);
    const returned=wall< -24;
    assert.equal(b.reflected,returned);
    if(returned)m.moveRound(b,.3);
    assert(!b.live);assert(returned?b.pos.z>wall:b.pos.z<wall);
    assert.equal(p.deflectTime,returned?.45:0);
    assert.equal(p.hp,p.build.maxHp);assert.equal(e.hp,e.build.maxHp);
    assert.deepEqual([p.shots,p.hits,e.hits],[returned?1:0,0,0]);
  }
});

test('Thorne keeps the old laser shield and jam-only missile defence; no double returns',()=>{
  const m=duel('eclipse'),{pilot:p,ace:e}=m;
  p.rollTime=e.rollTime=.5;
  m.launch(p,'laser');const b=m.rounds[0],damage=b.damage;
  b.pos.set(9.75,0,-96);b.vel.set(0,0,-520);m.moveRound(b,.07);
  assert(b.reflected&&b.owner===e);near(b.vel.length(),520);
  near(b.life,.63);near(b.damage,damage);
  m.moveRound(b,.3);assert(!b.live&&e.hits===1);
  near(p.hp,p.build.maxHp-damage);assert.equal(p.deflectTime,0);
  m.launch(p,'rocket');b.pos.set(0,0,-96);m.moveRound(b,.1);
  assert(b.jammed&&!b.reflected&&!b.live);assert.equal(p.hits,1);
  near(e.hp,e.build.maxHp-12);
});

test('A roll is not immunity to a bomb, armed mine or hull collision',()=>{
  for(const kind of ['bomb','mine']){
    const m=duel(),p=m.pilot,b=incoming(m,kind,0,-4);
    if(kind==='mine')b.life=3.1;
    p.rollTime=.5;m.moveRound(b,.01);
    assert(!b.live&&!b.reflected&&p.hp<p.build.maxHp);
    assert.equal(p.deflectTime,0);assert.equal(p.shots,0);
  }
  const m=duel();place(m.ace,0,0,-7);
  m.step(1/90,{roll:-1});assert(m.pilot.hp<m.pilot.build.maxHp);
});

test('Counter hits can decide regulation by KO or sudden death by first damage, once',()=>{
  for(const extra of [false,true]){
    const events=[];
    const m=duel(undefined,undefined,type=>events.push(type)),{pilot:p,ace:e}=m;
    m.extra=extra;if(!extra)e.hp=5.5;
    incoming(m,'rocket');m.advance(.35,{roll:1});m.advance(.2,{});
    assert.equal(m.result,'VICTORY');near(e.hp,extra?e.build.maxHp-5.5:0);
    assert.equal(p.hp,p.build.maxHp);assert.deepEqual([p.shots,p.hits,e.hits],[1,1,0]);
    assert.equal(events.filter(type=>type==='end').length,1);
  }
});
