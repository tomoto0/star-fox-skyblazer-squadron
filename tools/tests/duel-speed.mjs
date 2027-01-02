import test from 'node:test';
import assert from 'node:assert/strict';
import {SHIPS} from '../../src/game/career.mjs';
import {CRUISE,advanceDrive,resetDrive} from '../../src/game/drive.mjs';
import {field,solid} from '../../src/duel/arenas.mjs';
import {fly,terrainAhead} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

const duel=ship=>new DuelMatch(field('speed',1200,2400,'space',25,0),ship);
const near=(actual,expected,tolerance=1e-6)=>assert(Math.abs(actual-expected)<tolerance,`${actual} vs ${expected}`);
function flyFor(m,ship,input,frames){
  for(let i=0;i<frames;i++)fly(ship,input,1/90,m);
}

test('Both fighters cover 35% more ground from launch, not the campaign rail or match clock',()=>{
  const rail={meter:100};
  resetDrive(rail);
  advanceDrive(rail,{},1);
  near(CRUISE*rail.speedFactor,46);
  for(const fps of [24,30,60,120]){
    const m=duel();
    const p=m.pilot,e=m.ace,start=p.pos.clone(),other=e.pos.clone();
    near(p.vel.z,-62.1);near(e.vel.z,62.1);
    flyFor(m,e,{},90);
    near(e.pos.z-other.z,62.1);
    for(let i=0;i<fps;i++)m.advance(1/fps,{});
    near(start.z-p.pos.z,62.1);
    near(m.time,1);near(m.left,179);
    assert.equal(p.meter,100);
  }
});

test('Every pilot build boosts to 3.50x while Thorne and the campaign stay at 2.20x',()=>{
  const rail={meter:100};
  resetDrive(rail);
  for(let i=0;i<180;i++)advanceDrive(rail,{boosting:true},1/90);
  near(rail.speedFactor,2.20,1e-5);
  for(const {id} of SHIPS){
    const m=duel(id),p=m.pilot,e=m.ace;
    flyFor(m,p,{boosting:true},180);
    flyFor(m,e,{boosting:true},180);
    near(p.speedFactor,3.50,1e-5);
    near(p.vel.length(),217.35,.001);
    near((p.prev.z-p.pos.z)*90,217.35,.001);
    near(e.speedFactor,2.20,1e-5);
    near(e.vel.length(),136.62,.001);
    near(p.meter,40);
    assert.equal(p.drive,1);
    flyFor(m,p,{},180);
    near(p.vel.length(),62.1,.001);
    near(p.meter,id==='aurora'?64:56);
    assert.equal(p.drive,0);
  }
});

test('An empty boost gauge requires neutral input even after recovering at cruise',()=>{
  const m=duel(),p=m.pilot;
  flyFor(m,p,{boosting:true},299);
  assert(p.drive===1&&p.meter>0);
  flyFor(m,p,{boosting:true},1);
  near(p.vel.length(),62.1);
  assert(p.releaseDrive&&p.meter===0&&p.drive===0);
  flyFor(m,p,{boosting:true},90);
  near(p.meter,8);
  flyFor(m,p,{braking:true},1);
  assert(p.releaseDrive&&p.speedFactor===1&&p.drive===0);
  flyFor(m,p,{},1);
  flyFor(m,p,{boosting:true},1);
  assert(!p.releaseDrive&&p.speedFactor>1&&p.drive===1);
});

test('Switching straight from boost to brake keeps the tight turning circle on either side',()=>{
  const m=duel();
  for(const s of [m.pilot,m.ace]){
    const turn={x:s.side,braking:true};
    flyFor(m,s,{boosting:true},90);
    assert(s.speedFactor>(s===m.pilot?3.49:2.19));
    flyFor(m,s,turn,180);
    assert.equal(s.drive,-1);
    near(s.meter,24);
    near(s.speedFactor,.42,1e-5);
    near(s.vel.length(),26.082,.001);
    const start=s.pos.clone(),heading=s.forward.clone();
    flyFor(m,s,turn,45);
    const angle=heading.angleTo(s.forward);
    const radius=s.pos.distanceTo(start)/(2*Math.sin(angle/2));
    near(radius,15.19,.02);
  }
});

test('A bomb fired at boost onset, during acceleration or at top speed stays ahead until detonation',()=>{
  for(const frames of [0,9,180])for(const fps of [24,60,120]){
    const m=duel(),p=m.pilot;
    m.ace.pos.set(600,0,0);
    flyFor(m,p,{boosting:true},frames);
    m.advance(1/fps,{boosting:true,bomb:true});
    const b=m.rounds.find(r=>r.live&&r.owner===p&&r.kind==='bomb');
    assert(b&&b.vel.dot(p.forward)>217.35);
    assert.equal(b.damage,22);
    for(let i=0;b.live&&i<3*fps;i++){
      assert(b.pos.z<p.pos.z);
      m.advance(1/fps,{boosting:true});
    }
    assert(!b.live);
    near(m.time,2.1,1/fps+1e-6);
  }
});

test('A bomb clears the coasting pilot just after boost release and hits an exposed target',()=>{
  const m=duel(),p=m.pilot,e=m.ace;
  flyFor(m,p,{boosting:true},180);
  flyFor(m,p,{},1);
  e.prev.copy(e.pos.copy(p.pos).addScaledVector(p.forward,60));
  m.launch(p,'bomb');
  const b=m.rounds.find(r=>r.live);
  assert(p.drive===0&&b.vel.dot(p.forward)>p.vel.length());
  m.moveRound(b,.3);
  assert(!b.live&&e.hp<e.build.maxHp);
  assert.equal(p.hits,1);
});

test('Cruise bombs, Thorne and faster weapons keep their launch speeds',()=>{
  const m=duel(),p=m.pilot,e=m.ace;
  function check(s,kind,speed){
    m.launch(s,kind);
    const b=m.rounds.find(r=>r.live&&r.owner===s&&r.kind===kind);
    near(b.vel.length(),speed);
    if(kind!=='mine')assert(b.vel.dot(s.forward)>s.vel.length());
  }
  check(p,'bomb',145);
  flyFor(m,p,{boosting:true},180);
  flyFor(m,e,{boosting:true},180);
  check(e,'bomb',145);
  check(e,'mine',7);
  check(p,'rocket',284);
  check(p,'laser',520);
});

test('At top speed thin cover stops a bomb, blocks its blast and bounces the pilot',()=>{
  const m=duel(),p=m.pilot,e=m.ace;
  flyFor(m,p,{boosting:true},180);
  const wall=p.pos.z-60;
  solid(m.map,'plate',p.pos.x,p.pos.y,wall,12,12,.1);
  e.prev.copy(e.pos.set(p.pos.x,p.pos.y,wall-10));
  assert.equal(terrainAhead(p,m.map,.25,0),Infinity);
  assert(terrainAhead(p,m.map,.3,0)<=1);
  m.launch(p,'bomb');
  const b=m.rounds.find(r=>r.live);
  m.moveRound(b,.3);
  assert(!b.live&&b.pos.z>wall);
  assert.equal(e.hp,e.build.maxHp);
  flyFor(m,p,{boosting:true},45);
  assert.equal(p.crashes,1);
  near(p.vel.z,217.35,.001);
});

test('Terrain warning covers the actual distance flown, and a bounce keeps duel speed',()=>{
  const m=duel(),p=m.pilot;
  solid(m.map,'meteor',p.pos.x,p.pos.y,p.pos.z-60,5,5,5);
  assert.equal(terrainAhead(p,m.map,.8,0),Infinity);
  assert(terrainAhead(p,m.map,.95,0)<=1);
  flyFor(m,p,{},90);
  assert.equal(p.crashes,1);
  near(p.vel.z,62.1);
});
