import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {atoll,field} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {fly,pointAt} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

const maps=[atoll(),...['cascade','ember','drift'].map(paidArena)];
const dt=1/90;
const empty=()=>field('test',1400,750,'sea',1,105);

// Isolate the intended bank and the countershot window from a compulsory
// emergency dodge. duel-traffic.mjs runs the same maps with traffic enabled.
function clearSkies(map,level=1){
  const m=new DuelMatch(map,'skyblazer',level);
  m.hazards.next=Infinity;
  return m;
}

// Track through every physics tick, including the ones when the match skips
// conventional weapons. Nobody shooting is not evidence that a tail ended.
function sortie(map,level,tail){
  const m=clearSkies(map,level),{pilot:p,ace:e,ai}=m;
  if(tail){
    p.pos.set(0,map.altitude,0);e.pos.copy(p.pos).addScaledVector(p.forward,-130);
    e.q.copy(p.q);fly(e,{},0,m);
  }
  const attacks=[],passes=new Set(),v=new Vector3();
  let run=0,longest=0,quiet=0,previous=0,volleys=0;
  m.fx=(kind,s)=>{
    if(s!==e||!['fire','discharge','windup'].includes(kind))return;
    assert.ok(!ai.order.holdFire&&m.time>=ai.resetUntil,`${map.id}/${level}: ${kind} during exit`);
    if(kind!=='windup')attacks.push(m.time);
    if(kind==='discharge')volleys++;
  };
  while(m.time<(tail?12:30)&&!m.result){
    m.step(dt,{});
    const d=v.subVectors(e.pos,p.pos).length();
    const onTail=m.sight&&d<364&&v.dot(e.forward)<-.8*d&&v.dot(p.forward)<-.707*d;
    run=onTail?run+dt:0;longest=Math.max(longest,run);
    if(ai.resetUntil>previous){
      if(!previous)quiet=ai.resetUntil-m.time;
      previous=ai.resetUntil;passes.add(ai.pass);
    }
    if(m.time<ai.resetUntil){
      assert.ok(ai.order.holdFire&&!m.lance.active&&!e.lock&&!ai.fuse&&!ai.dropAt);
    }
  }
  assert.ok(Number.isFinite(e.pos.lengthSq())&&e.crashes===0,`${map.id}/${level}: flight`);
  return {longest,attacks,passes,quiet,volleys,hp:p.hp};
}

for(const map of maps){
  test(`${map.id}: a brief tail, an opening and a return at all three difficulties`,()=>{
    const pressure=[];
    for(const level of [0,1,2]){
      const rear=sortie(map,level,true),start=sortie(map,level,false);
      const max=[2.7,3.3,4][level];
      assert.ok(rear.longest<max&&start.longest<max,`level ${level}: ${rear.longest}/${start.longest}`);
      assert.ok(rear.attacks[0]<1&&rear.hp>0);
      assert.ok(start.attacks[0]<6&&start.attacks.some(t=>t>10));
      assert.ok(start.volleys>0,'at least one completed Lance, not just a warning');
      assert.ok(start.passes.size>=2&&start.quiet>1.8);
      pressure.push(rear);
    }
    const [cadet,pilot,ace]=pressure;
    assert.ok(cadet.quiet>pilot.quiet&&pilot.quiet>ace.quiet);
    assert.ok(cadet.attacks.length<pilot.attacks.length&&pilot.attacks.length<ace.attacks.length);
    assert.ok(cadet.hp>pilot.hp&&pilot.hp>ace.hp);
  });
}

test('The first merge actually changes bank, reverses after crossing or arcs up and down',()=>{
  const seen=new Set();
  for(const map of maps){
    const m=clearSkies(map),{ace:e,pilot:p,ai}=m;
    while(!ai.resetUntil&&m.time<5)m.step(dt,{});
    const {pass,resetUntil:end}=ai;
    const start=e.pos.clone(),right=e.right.clone(),forward=e.forward.clone();
    let left=0,bank=0,up=0,down=0,back=1,brake=0;
    while(m.time<end+1){
      m.step(dt,{});
      up=Math.max(up,e.pos.y-start.y);
      if(up>50)down=Math.min(down,e.vel.y);
      if(m.time>end)continue;
      left=Math.min(left,e.forward.dot(right));bank=Math.max(bank,e.forward.dot(right));
      back=Math.min(back,e.forward.dot(forward));
      if(e.drive<0&&e.pos.z>p.pos.z)brake+=dt;
    }
    if(pass==='feint')assert.ok(left<-.45&&bank>.45&&back>0,'opposite banks, still outbound');
    if(pass==='switchback')assert.ok(brake>.8&&back<-.6,'braked reversal past the pilot');
    if(pass==='wingover')assert.ok(up>65&&down< -12&&back<-.55,'crest, turn and descend');
    seen.add(pass);
  }
  assert.deepEqual(seen,new Set(['feint','switchback','wingover']));
});

test('Same approach at a different altitude or after a previous pass takes a different line',()=>{
  function approach(y,repeat){
    const m=new DuelMatch(empty());
    if(repeat){
      m.ace.pos.set(0,y,-100);m.pilot.pos.set(0,y,100);
      for(let i=0;i<170;i++)m.step(dt,{});
      assert.ok(m.ai.pass);
    }
    // Identical flight state, clock and cooldown; only the AI remembers.
    const next=new DuelMatch(m.map);
    next.time=20;next.lance.next+=next.time;next.ai=m.ai;
    next.ace.pos.set(0,y,-100);next.pilot.pos.set(0,y,100);
    for(let i=0;i<170;i++)next.step(dt,{});
    return {name:next.ai.pass,offset:next.ace.pos.clone().sub(new Vector3(0,y,-100))};
  }
  const low=approach(100,false),high=approach(520,false),again=approach(100,true);
  assert.ok(high.offset.y< -45&&Math.abs(low.offset.y)<20);
  assert.notEqual(again.name,low.name);
  assert.ok(again.offset.distanceTo(low.offset)>45);
});

test('A delayed turn and brake can land a real countershot before the opening closes',()=>{
  for(const map of maps){
    const m=clearSkies(map),{pilot:p,ace:e,ai}=m;
    while(!ai.resetUntil&&m.time<5)m.advance(1/60,{});
    const react=m.time+.25,end=ai.resetUntil,shots=e.shots;
    let reflected=0;
    m.fx=(kind,s)=>{if(s===e&&kind==='reflect')reflected++;};
    while(m.time+1/60<end){
      const input={};
      if(m.time>react&&m.sight){
        pointAt(p,e.pos,input);input.braking=p.pos.distanceTo(e.pos)<180;input.shoot=true;
      }
      m.advance(1/60,input);
    }
    assert.ok(p.hits>0&&e.hp<e.build.maxHp,`${map.id}: actual counter damage`);
    assert.ok(ai.order.holdFire&&!m.lance.active);
    assert.equal(e.shots,shots+reflected);
  }
});
