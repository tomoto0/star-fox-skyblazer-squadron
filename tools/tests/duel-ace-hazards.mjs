import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {fly} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

const dt=1/90,fall=[0,-94,0],crossing=[97,0,14];
const maps=[atoll(),...['cascade','ember','drift'].map(paidArena)];
const vacuum=()=>field('test',1400,2400,'space',25,0);

// Only the warning provider is a fixture. Compare the same moving track and
// actual aircraft motion twice; no invulnerability, displacement or AI calls.
function encounter(map,level,track,announced,at=1.56){
  const m=new DuelMatch(map,'skyblazer',level),{pilot:p,ace:e,ai}=m;
  const y=map.base==='space'?0:map.altitude+180;
  e.pos.set(0,y,-155);p.pos.copy(e.pos).addScaledVector(e.forward,210);
  p.q.copy(e.q);fly(p,{},0,m);
  const vel=new Vector3(...track),radius=14;
  const from=e.pos.clone().addScaledVector(e.vel,at).addScaledVector(vel,-at);
  const pos=from.clone(),relative=vel.clone().sub(e.vel);
  let reacted=0,nearest=Infinity,previous=-1,quietUntil=0;
  m.hazards??={};
  m.hazards.threat=ship=>{
    assert.equal(ship,e);
    assert.ok(m.time-previous>=[.43,.25,.18][level],'no between-sample prediction');
    previous=m.time;
    const eta=at-m.time-radius/relative.length();
    return announced&&m.time>.06&&eta>=0?{pos,vel,radius,eta}:null;
  };
  for(let i=0;i<225;i++){
    m.step(dt,{});
    pos.copy(from).addScaledVector(vel,m.time);
    nearest=Math.min(nearest,e.pos.distanceTo(pos));
    if(ai.pass==='dodge'&&!reacted){reacted=m.time;quietUntil=ai.resetUntil;}
    if(m.time<quietUntil)assert.ok(ai.order.holdFire&&!e.rollTime&&!m.lance.active);
  }
  assert.equal(e.crashes,0);
  assert.deepEqual(vel.toArray(),track);
  return {nearest,reacted,quietUntil};
}

test('Announced falling and lateral tracks: real clearance at four arenas and three observation rates',()=>{
  for(const map of maps)for(const track of [fall,crossing]){
    let previous=Infinity;
    for(const level of [0,1,2]){
      const blind=encounter(map,level,track,false),warned=encounter(map,level,track,true);
      const label=`${map.id}/${level}/${track}`;
      assert.ok(!blind.reacted&&blind.nearest<14,label);
      assert.ok(warned.reacted>.18&&warned.reacted<previous,label);
      assert.ok(warned.quietUntil>1.56&&warned.quietUntil<2.3,label);
      assert.ok(warned.nearest>27&&warned.nearest>blind.nearest+15,label);
      previous=warned.reacted;
    }
  }
});

test('A late warning cannot teleport an Ace to safety, nor can he see a departing object as inbound',()=>{
  const late=encounter(vacuum(),2,fall,true,.45);
  assert.ok(late.reacted&&late.nearest<14);
  const m=new DuelMatch(vacuum()),{ace:e}=m;
  m.hazards??={};
  m.hazards.threat=()=>({pos:e.pos.clone().addScaledVector(e.forward,60),
    vel:e.vel.clone().multiplyScalar(2),eta:.75,radius:12});
  m.step(dt,{});
  assert.equal(m.ai.resetUntil,0);
});

function warnNow(m){
  const {ace:e}=m;
  const vel=new Vector3(...fall);
  const pos=e.pos.clone().addScaledVector(e.vel,1.2).addScaledVector(vel,-1.2);
  m.hazards??={};
  const expires=m.time+.1;
  m.hazards.threat=()=>m.time<expires?{pos,vel,radius:14,eta:1.08}:null;
}

test('Immediate terrain avoidance and the tunnel exit still take precedence over a warning',()=>{
  const m=new DuelMatch(vacuum());
  m.ace.pos.set(0,0,0);solid(m.map,'plate',0,0,55,14,25,15);
  warnNow(m);m.step(dt,{});
  assert.equal(m.ai.mode,'avoid');
  assert.ok(m.ai.order.braking&&!m.ai.order.boosting&&m.ai.order.holdFire);
  for(const map of maps){
    const d=new DuelMatch(map),s=d.ace,b=map.ridges.find(r=>r.axis),dir=new Vector3();
    dir[b.axis]=1;
    s.pos.set(b.x,b.y,b.z);s.q.setFromUnitVectors(new Vector3(0,0,-1),dir);
    fly(s,{},0,d);d.pilot.pos.copy(s.pos).addScaledVector(dir,-75);
    warnNow(d);d.step(dt,{});
    assert.equal(d.ai.mode,'tunnel');
    assert.ok(s.forward.dot(dir)>.999&&!s.rollTime);
    while(d.time<4&&s.pos[b.axis]-b[b.axis]<b.halfLength+8)d.step(dt,{});
    assert.ok(s.pos[b.axis]-b[b.axis]>b.halfLength&&s.crashes===0,map.id);
  }
});

test('An urgent exit cancels committed and firing Lances, pending drops and full locks, without a delayed shot',()=>{
  for(const level of [0,1,2])for(const firing of [false,true]){
    const m=new DuelMatch(vacuum(),'skyblazer',level),{lance,ai,ace:e,pilot:p}=m;
    e.pos.set(0,0,0);p.pos.set(0,0,160);
    m.time=lance.next;lance.tick(m);
    m.time=lance.ignition+(firing?.04:-.08);lance.tick(m);
    assert.ok(lance.committed&&lance.active);assert.equal(lance.firing,firing);
    const shots=e.shots;
    e.lock=1;ai.dropAt=ai.fuse=m.time+dt;
    warnNow(m);m.step(dt,{});
    const until=ai.resetUntil;
    assert.ok(until>m.time+1&&ai.order.holdFire);
    assert.ok(!lance.active&&!lance.committed&&!lance.firing);
    assert.ok(lance.next>=m.time+(firing?lance.spec.rest:3));
    while(m.time<until){
      assert.ok(!e.lock&&!ai.fuse&&!ai.dropAt&&!ai.burstEnd&&!lance.active);
      assert.equal(e.shots,shots);assert.equal(e.bomb,1);
      m.step(dt,{});
    }
    assert.ok(!lance.active&&!ai.order.bomb&&!ai.order.mine);
    while(m.time<until+1){m.step(dt,{});assert.ok(!lance.active);}
    assert.ok(!m.rounds.some(b=>b.live&&b.owner===e&&b.kind!=='laser'));
  }
});
