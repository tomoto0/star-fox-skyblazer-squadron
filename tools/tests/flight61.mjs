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
      near(s.vel.length()/CRUISE,factor);
      throttle(s,m,{boosting:true});
      assert.equal(s.speedFactor,1);
      assert.ok(s.releaseDrive);
      throttle(s,m,{},600);
      throttle(s,m,{braking:true},87);
      const before=s.forward.clone();
      throttle(s,m,{braking:true,x:1},90);
      near(s.speedFactor,.42);
      const angle=s.forward.angleTo(before);
      assert.ok(s===p?angle>1.4:angle<1.2);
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

test('Thorne abandons a sustained tail, banks away and withholds all fire while repositioning',()=>{
  for(const level of [0,1,2]){
    const m=new DuelMatch(space(),'skyblazer',level),{ace:e,pilot:p,ai}=m;
    e.pos.set(0,0,0);p.pos.set(0,0,132);p.vel.set(0,0,46);
    for(let i=0;i<180&&!ai.pass;i++){
      m.time+=1/60;
      ai.command(m,e,p);
    }
    assert.ok(ai.resetUntil>m.time+2);
    assert.equal(ai.mode,'cross');
    m.lance.next=0;
    for(let i=0;i<90;i++){
      m.time+=1/60;
      const order=ai.command(m,e,p);
      assert.ok(!order.shoot&&!order.lock&&!order.bomb&&!order.mine);
      m.lance.tick(m);
      assert.ok(!m.lance.active);
    }
    ai.breakAway(e,m.time);assert.equal(ai.flyBy,'climb');
    ai.breakAway(e,m.time);assert.equal(ai.flyBy,'flank');
  }
});
