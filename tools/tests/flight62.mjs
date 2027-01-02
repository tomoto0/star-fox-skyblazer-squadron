import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {SHIPS} from '../../src/game/career.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {fly} from '../../src/duel/flight.mjs';
import {arenas,atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {lightVeil} from '../../src/world/lightVeil.mjs';

const open=id=>field(id,3000,800,id==='drift'?'space':'sea',1,150);
const dt=1/90;

test('Every fighter can evade either locked crossing with throttle alone after a 350 ms reaction',()=>{
  for(const {id} of arenas)for(const {id:ship} of SHIPS)for(const beast of [true,false]){
    for(const action of ['hold','boosting','braking']){
      const m=new DuelMatch(open(id),ship),f=m.encounters,p=m.pilot;
      f.beast=beast;
      f.schedule(m);
      const label=[id,ship,beast,action].join(' ');
      assert.ok(f.active&&f.incoming(p,m.map,2.65),label);
      const target=f.lanes[0].center.clone();
      const input=action==='hold'?{}:{[action]:true};
      for(let i=0;i<445;i++){
        m.time+=dt;
        fly(p,m.time<.35?{}:input,dt,m);
        f.tick(m);
      }
      assert.ok(target.equals(f.lanes[0].center),label);
      assert.equal(f.active,false,label);
      assert.equal(p.hp,p.build.maxHp-(action==='hold'?(beast?7:9):0),label);
      assert.equal(p.crashes+p.hits+m.ace.hits,0);
    }
  }
});

test('Creature and debris passes hit each side once, including swept wing tips, with no kill credit',()=>{
  for(const beast of [true,false]){
    const m=new DuelMatch(open('atoll')),f=m.encounters;
    f.beast=beast;f.schedule(m);
    const o=f.lanes[0];
    m.time=o.eta;f.tick(m);
    const v=beast?f.probes.at(-1).now:o.pos;
    for(const s of [m.ace,m.pilot]){
      s.span.set(7.4,0,0);s.oldSpan.copy(s.span);
      s.pos.copy(v);s.pos.x-=7.4;s.prev.copy(s.pos);
      if(!beast){
        o.prev.copy(v);o.prev.z-=36;o.pos.z+=36;
      }
      f.strike(m,s,o);
      s.damageCd=0;
      f.strike(m,s,o);
      assert.equal(s.hp,beast?93:91);
      assert.equal(s.hits,0);
    }
    assert.equal(f.struck,3);
  }
});

test('No spawn inside the eight tunnel approaches, on top of the rival or during a lance warning',()=>{
  for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
    const t=map.ridges.find(r=>r.axis);
    for(const sign of [1,-1])for(const beast of [true,false]){
      const m=new DuelMatch(map),s=m.pilot;
      s.forward.set(0,0,0);s.forward[t.axis]=sign;
      s.vel.copy(s.forward).multiplyScalar(46);
      s.pos.set(t.x,t.y,t.z).addScaledVector(s.forward,-98);
      m.encounters.beast=beast;
      m.encounters.schedule(m);
      assert.ok(!m.encounters.active);
    }
  }
  const m=new DuelMatch(open('atoll'));
  m.lance.active=true;
  m.encounters.schedule(m);
  assert.ok(!m.encounters.active);
  m.lance.active=false;
  m.encounters.schedule(m);
  const other=new DuelMatch(open('atoll'));
  other.ace.pos.copy(m.encounters.lanes[0].pos);
  other.encounters.schedule(other);
  assert.ok(!other.encounters.active);
});

test('A meteor stops on first terrain impact and cannot damage a pilot behind it',()=>{
  let impacts=0;
  const m=new DuelMatch(open('ember'),'skyblazer',1,k=>{if(k==='airburst')impacts++;});
  const f=m.encounters;
  f.schedule(m);
  assert.equal(f.lanes.filter(o=>o.live).length,3);
  // Add a wall after launch to exercise the in-flight sweep independently
  // of route rejection. The side lanes continue to the ground.
  const o=f.lanes[0],p=m.pilot;
  const wall=o.center.clone().addScaledVector(o.tangent,-.39);
  solid(m.map,'tower',wall.x,wall.y,wall.z,12,14);
  for(let i=0;i<420;i++){
    m.time+=dt;fly(p,{},dt,m);f.tick(m);
  }
  assert.equal(impacts,3);
  assert.equal(p.hp,100);
  assert.ok(o.pos.y>o.center.y);
});

test('Thorne reverses his bank, varies the vertical exit by altitude, and cannot feint on a hidden contact',()=>{
  for(const [meter,altitude,mode] of [[74,200,'scissors'],[9,200,'dive'],[9,60,'zoom']]){
    const m=new DuelMatch(open('test')),s=m.ace,p=m.pilot,ai=m.ai;
    s.pos.set(0,altitude,0);p.pos.set(0,altitude,-130);p.vel.set(0,0,46);
    s.meter=meter;s.bomb=0;ai.lastExchange=6.8;
    m.time=7;ai.command(m,s,p);m.time+=.32;
    const first=ai.command(m,s,p);
    assert.equal(ai.mode,mode);
    assert.ok(!first.shoot&&!first.lock);
    const x=first.x;
    m.time=ai.reverseAt+.13;
    const next=ai.command(m,s,p);
    if(mode==='scissors')assert.ok(x*next.x<0&&next.boosting);
    else assert.equal(Math.sign(ai.escape.y-s.pos.y),mode==='dive'?-1:1);
    assert.ok(!next.shoot&&!next.mine&&!next.bomb);
  }
  const m=new DuelMatch(open('test')),p=m.pilot,s=m.ace;
  s.pos.set(0,130,0);p.pos.set(0,130,-120);p.vel.set(0,0,46);
  solid(m.map,'tower',0,130,-60,17,19);
  for(m.time=7;m.time<9;m.time+=.32)m.ai.command(m,s,p);
  assert.equal(m.ai.feints,0);
});

test('Thorne sees the same radar threat on a reaction tick, cuts fire, and cannot read through cover',()=>{
  const m=new DuelMatch(open('atoll')),s=m.ace,f=m.encounters;
  f.serial=2;f.schedule(m);
  assert.ok(f.active);
  m.time=1.45;f.tick(m);
  s.pos.addScaledVector(s.vel,m.time);s.prev.copy(s.pos);
  const danger=f.incoming(s,m.map,1.14);
  assert.ok(danger);
  m.ai.next=1.6;
  m.ai.command(m,s,m.pilot);
  assert.equal(m.ai.dodgeUntil,0);
  m.time=1.61;
  const out=m.ai.command(m,s,m.pilot);
  assert.equal(m.ai.mode,'sidestep');
  assert.ok(!out.shoot&&!out.lock&&out.braking);
  const mid=new Vector3().lerpVectors(danger.pos,s.pos,.5);
  solid(m.map,'tower',mid.x,mid.y,mid.z,10,10);
  assert.equal(f.incoming(s,m.map,1.14),null);
});

test('Flight light shafts reuse one bounded mesh and reset the depth phase on a stage change',()=>{
  const v=lightVeil(),g=v.mesh.geometry,u=v.mesh.material.uniforms;
  const p={flare:0xffffff,haze:0x555555};
  for(const [zone,kind] of [['sea',0],['gorge',0],['ember',1],['rift',1],['ice',2],['belt',2]]){
    v.reset(2,zone,p);
    assert.equal(u.kind.value,kind);
    assert.equal(u.distanceFlown.value,0);
    v.update(.5,46);
    assert.equal(u.distanceFlown.value,23);
    assert.equal(v.mesh.geometry,g);
  }
  assert.ok(g.attributes.position.count<2300);
  assert.ok(g.attributes.position.array.every(Number.isFinite));
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  g.dispose();v.mesh.material.dispose();
});
