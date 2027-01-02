import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {SHIPS} from '../../src/game/career.mjs';
import {advanceDrive,resetDrive,CRUISE} from '../../src/game/drive.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {atoll,field} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {fly} from '../../src/duel/flight.mjs';

const space=()=>field('test',5000,5000,'space',0,0);
const near=(n,expected)=>assert.ok(Math.abs(n-expected)<.0001,n+' vs '+expected);
const throttle=(s,m,input,frames=180)=>{
  for(let i=0;i<frames;i++)fly(s,input,1/90,m);
};

test('Air Duel thrust is isolated from Thorne and the campaign. Brake tightens the actual flight path',()=>{
  const campaign={meter:100};
  resetDrive(campaign);
  for(let i=0;i<180;i++)advanceDrive(campaign,{boosting:true},1/90);
  near(campaign.speedFactor,2.2);
  for(const {id} of SHIPS){
    const m=new DuelMatch(space(),id),p=m.pilot;
    for(const s of [p,m.ace]){
      throttle(s,m,{boosting:true});
      const factor=s===p?3.5:2.2;
      near(s.speedFactor,factor);
      near(s.vel.length()/(CRUISE*1.35),factor);
      throttle(s,m,{boosting:true});
      assert.equal(s.speedFactor,1);
      assert.ok(s.releaseDrive);
      throttle(s,m,{},600);
      throttle(s,m,{braking:true},87);
      const before=s.forward.clone();
      throttle(s,m,{braking:true,x:1},90);
      near(s.speedFactor,.42);
      const angle=s.forward.angleTo(before);
      assert.ok(angle>1.4); // Both aircraft compensate for the faster cruise.
    }
  }
});

test('A bomb stays ahead through the fuse even when boost starts after launch',()=>{
  for(const {id} of SHIPS)for(const lead of [0,145]){
    const m=new DuelMatch(space(),id),s=m.pilot;
    m.ace.pos.set(800,0,-900);
    throttle(s,m,{boosting:true},lead);
    const forward=s.forward.clone();
    m.weapons(s,m.ace,{bomb:true},1/90);
    const b=m.rounds.find(b=>b.live);
    let gap=0;
    for(let i=0;i<215&&b.live;i++){
      fly(s,{boosting:i>8||lead>0},1/90,m);
      m.moveRound(b,1/90);
      const ahead=b.pos.dot(forward)-s.pos.dot(forward);
      assert.ok(ahead>gap,id+' '+i);
      gap=ahead;
    }
    assert.ok(!b.live&&b.life<=0);
  }
});

test('Full thrust clears all eight tunnel approaches with each fighter at the centre and off centre',()=>{
  for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
    const t=map.ridges.find(r=>r.axis);
    const side=t.axis==='x'?'z':'x';
    for(const {id} of SHIPS)for(const sign of [-1,1])for(const offset of [-8,0,8]){
      const m=new DuelMatch(map,id),s=m.pilot;
      const dir=new Vector3();dir[t.axis]=sign;
      s.pos.set(t.x,t.y,t.z).addScaledVector(dir,-t.halfLength-80);
      s.pos[side]+=offset;
      s.q.setFromUnitVectors(s.forward,dir);
      fly(s,{},0,m);
      let max=0;
      for(let i=0;i<330&&(s.pos[t.axis]-t[t.axis])*sign<t.halfLength+55;i++){
        fly(s,{boosting:true},1/90,m);
        max=Math.max(max,s.speedFactor);
      }
      assert.ok((s.pos[t.axis]-t[t.axis])*sign>=t.halfLength+55,map.id+' '+id);
      assert.equal(s.crashes,0);
      near(max,3.5);
    }
  }
});

test('The last 75 ms accept a follow-up roll and a laser reflects to its shooter only once',()=>{
  for(const dir of [-1,1]){
    const m=new DuelMatch(space()),p=m.pilot,e=m.ace;
    fly(p,{roll:dir},.01,m);
    throttle(p,m,{},50);
    fly(p,{roll:-dir},.01,m);
    assert.equal(p.roll,dir);
    throttle(p,m,{},6);
    assert.equal(p.roll,-dir);
    p.prev.copy(p.pos);
    e.prev.copy(e.pos.copy(p.pos).addScaledVector(p.forward,35));
    m.launch(e,'laser');
    const b=m.rounds.find(b=>b.live);
    m.moveRound(b,.07);
    assert.ok(b.reflected&&b.owner===p&&p.hp===100);
    m.moveRound(b,.1);
    assert.ok(!b.live&&e.hp<100);
  }
});

test('A sustained tail ends in a reproducible, range-dependent pass with a finite ceasefire',()=>{
  const dt=1/90;
  function run(level,gap){
    const m=new DuelMatch(space(),'skyblazer',level),{ace:e,pilot:p,ai}=m;
    p.pos.set(0,0,0);e.pos.set(0,0,gap);e.q.copy(p.q);fly(e,{},0,m);
    assert.equal(ai.resetUntil,0);
    while(!ai.resetUntil&&m.time<3)m.step(dt,{});
    const {time:start}=m,{resetUntil:until,pass}=ai,shots=e.shots;
    assert.ok(shots>0&&pass&&start<[1.4,1.9,2.7][level]);
    assert.ok(until-start>=[3,2.45,1.9][level]&&until-start<3.5);
    // Deliberately keep every channel available. Verify the match and the
    // independent Lance gate, including ticks between reaction samples.
    m.lance.next=0;e.lock=1;
    m.fx=(kind,s)=>{
      if(s===e&&m.time<until)assert.ok(!['fire','windup','discharge','lock'].includes(kind),kind);
    };
    while(m.time+dt<until){
      m.step(dt,{});
      const order=ai.order;
      assert.equal(ai.resetUntil,until);
      assert.ok(order.holdFire&&!order.shoot&&!order.lock&&!order.bomb&&!order.mine);
      assert.ok(!ai.dropAt&&!ai.fuse&&!ai.burstEnd&&!e.lock);
      assert.equal(e.shots,shots);assert.equal(e.bomb,1);
      m.lance.tick(m);
      assert.ok(!m.lance.active&&!m.lance.firing);
    }
    const offset=e.pos.clone().sub(p.pos);
    while(ai.order.holdFire&&m.time<until+.5)m.step(dt,{});
    assert.ok(m.time>=until&&!ai.order.holdFire,'resume on the next observation');
    return {pass,start,until,offset};
  }
  for(const level of [0,1,2]){
    const runs=[95,180,240].map(gap=>run(level,gap));
    assert.deepEqual([95,180,240].map(gap=>run(level,gap)),runs);
    assert.equal(new Set(runs.map(r=>r.pass)).size,3);
    const [near,mid,far]=runs.map(r=>r.offset);
    assert.ok(near.z< -20&&Math.abs(near.x)>40,'overtake, not a label change');
    assert.ok(mid.z>0&&Math.abs(mid.x)>65&&Math.abs(mid.y)<35,'wide shoulder');
    assert.ok(Math.abs(far.y)>65&&Math.abs(far.x)<45,'vertical separation');
  }
});
