import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {trace} from '../../src/duel/flight.mjs';

const maps=[atoll(),...['cascade','ember','drift'].map(paidArena)];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const stats=m=>[m.pilot.shots,m.pilot.hits,m.ace.shots,m.ace.hits];
const place=(s,p)=>{s.pos.copy(p);s.prev.copy(p);};

// No scripted opponent or artificial spawn here: exercise the first two live
// passes (including the free map), with and without actual flight input.
for(const map of maps)test(`${map.id}: two announced crossings in the opening 10s; a climb evades both`,()=>{
  for(const dodge of [false,true]){
    const warnings=[],passes=[],hits=[];
    let origin,speed;
    const m=new DuelMatch(map,'skyblazer',1,(kind,s,e)=>{
      if(kind==='hazardWarn'){
        warnings.push(e.kind);
        assert.ok(e.passAt-m.time>=2&&e.passAt<=10);
        assert.ok(trace(map,e.start,e.pass)>1);
        assert.ok(e.vel.y<0&&Math.abs(e.vel.x)>1);
        origin=e.pos.clone();speed=e.vel.clone();
      }
      if(kind==='hazardPass')passes.push(e.kind);
      if((kind==='meteor'||kind==='monster')&&s.side===1){
        assert.ok(m.time-m.hazards.active.born>=1.15);
        hits.push(kind);
      }
    });
    assert.equal(m.hazards.threat(m.ace),null);
    for(let i=0;i<330;i++){
      const up=dodge&&((m.time>3.1&&m.time<3.6)||(m.time>7.9&&m.time<8.45));
      m.advance(1/30,{y:up?.58:0});
      const e=m.hazards.active;
      if(!e)continue;
      assert.deepEqual(e.vel,speed);
      near(e.pos.distanceTo(origin.clone().addScaledVector(speed,m.time-e.born)),0);
    }
    assert.deepEqual(new Set(warnings),new Set(['monster','meteor']));
    assert.equal(warnings.length,2);assert.deepEqual(passes,warnings);
    assert.deepEqual(hits,dodge?[]:warnings);
  }
});

test('No automatic traffic in test fields or unknown arena IDs',()=>{
  for(const id of ['test','vacuum','unreleased']){
    const m=new DuelMatch(field(id,5000,10000,'space',25,0));
    m.advance(15,{});
    assert.equal(m.hazards.serial,0);assert.equal(m.hazards.active,null);
    assert.equal(m.hazards.threat(m.pilot),null);
  }
});

test('Two covered approach lanes postpone the warning instead of spawning through rock',()=>{
  const map=atoll(),m=new DuelMatch(map),h=m.hazards;
  for(const s of [m.pilot,m.ace])solid(map,'plate',s.pos.x,s.pos.y,s.pos.z-s.side*45,120,160,3);
  m.time=3;h.tick(m);
  assert.equal(h.active,null);assert.equal(h.threat(m.ace),null);
  map.rocks.splice(-2);
  m.time=h.next;h.tick(m);
  assert.equal(h.active.kind,'monster');assert.ok(h.active.armed>m.time+1);
});

// Use the real announced paths, then drive one simulation sweep at a time
// so that the two intersections, a wall, or a simultaneous KO are exact.
function opened(map){
  const m=new DuelMatch(map);
  m.advance(2.55,{});
  const h=m.hazards,e=h.active;
  const tick=t=>{m.time=t;h.tick(m);};
  for(const s of [m.pilot,m.ace])place(s,new Vector3(s.side*140,520,200));
  return {m,h,e,tick};
}
for(const map of [maps[0],maps[2]])test(`${map.id}: dual relative sweep, grace, one hit per hull, no shot credit`,()=>{
  const {m,h,e,tick}=opened(map),ships=[m.pilot,m.ace],before=stats(m);
  for(const s of ships){
    place(s,e.pass);s.vel.setScalar(0);
    const danger=h.threat(s);
    assert.ok(danger.pos.isVector3&&danger.vel.isVector3&&danger.radius>0);
    assert.ok(danger.eta>1&&danger.eta<=e.passAt-m.time);
    assert.deepEqual(danger.pos,e.pos);assert.deepEqual(danger.vel,e.vel);
    place(s,e.pos);
  }
  tick(e.born+.45);assert.equal(e.hit.size,0);
  for(const s of ships)place(s,new Vector3(s.side*140,520,200));
  tick(e.passAt-.32);
  for(const s of ships){
    s.prev.copy(e.pass);s.prev.x-=s.side*68;
    s.pos.copy(e.pass);s.pos.x+=s.side*68;
    s.rollTime=.4; // The shield reflects projectiles, not a physical obstacle.
  }
  tick(e.passAt+.32);
  assert.equal(e.hit.size,2);
  for(const s of ships){
    assert.equal(h.threat(s),null);place(s,e.pos);
  }
  tick(m.time+.01);
  for(const s of ships)assert.equal(s.hp,s.build.maxHp-(e.meteor?8:9));
  assert.deepEqual(stats(m),before);
});

test('The animated outer wing, not just the body centre, can clip a hull',()=>{
  const {m,h,e,tick}=opened(maps[0]);
  tick(e.passAt-.3);
  const tip=h.visitor.active.samples.at(-1).now;
  assert.ok(tip.distanceTo(e.pos)>29);
  place(m.pilot,tip);tick(m.time+.005);
  assert.equal(m.pilot.hp,91);
});

test('Cover blocks grazing contact and threat; the meteor terminates at the terrain, without splash damage',()=>{
  for(const wall of [false,true]){
    const {m,h,e,tick}=opened(paidArena('ember'));
    tick(e.passAt-.01);
    const p=m.pilot,{x,y,z}=e.pass;
    place(p,new Vector3(x+10,y,z));p.vel.setScalar(0);
    if(wall)solid(m.map,'plate',x+5,y,z,.25,20,20);
    assert.equal(!!h.threat(p),!wall);
    tick(e.passAt);
    assert.equal(p.hp,wall?100:92);
    const landed=[];m.fx=(kind,s,event)=>{if(kind==='hazardLand')landed.push(event.pos.clone());};
    tick(e.end+.09);
    assert.equal(h.active,null);assert.equal(landed.length,1);
    near(landed[0].y,e.radius);
    assert.equal(p.hp,wall?100:92);
  }
});

test('Rounded end of a long tick cannot extend the collision beyond the ground',()=>{
  const {m,e,tick}=opened(maps[2]);
  tick(e.end-.22);
  const past=e.start.clone().addScaledVector(e.vel,e.duration+.35);
  place(m.ace,past);
  tick(e.end+.55);assert.equal(m.ace.hp,100);
});

test('Hazard HP counts before knockout, simultaneous draw and overtime resolution; retirement is final',()=>{
  for(const extra of [false,true])for(const outcome of ['VICTORY','DEFEAT','DRAW']){
    const {m,h,e,tick}=opened(maps[2]);
    tick(e.passAt-.02);
    for(const b of m.rounds)b.live=false;
    m.ace.fireCd=1;m.ace.missileCd=1;m.extra=extra;m.left=extra?20:10;
    for(const s of [m.pilot,m.ace]){
      if((s===m.pilot&&outcome==='VICTORY')||(s===m.ace&&outcome==='DEFEAT'))continue;
      place(s,e.pos);s.pos.x+=s.side*5;
      if(!extra)s.hp=8;
    }
    const ends=[];m.fx=k=>{if(k==='end')ends.push(k);};
    const before=stats(m);
    m.advance(.02,{});assert.equal(m.result,outcome);
    assert.equal(h.active,null);assert.equal(h.threat(m.pilot),null);
    assert.deepEqual(stats(m),before);
    const time=m.time;m.advance(1,{});assert.equal(m.time,time);
    assert.equal(ends.length,1);
  }
});

test('New warnings continue in sudden death',()=>{
  const m=new DuelMatch(maps[0]),h=m.hazards;
  h.next=181;
  m.time=179.99;m.left=.01;m.step(.01,{});
  assert.ok(m.extra&&!m.result&&!h.active);
  m.time=181;m.step(.01,{});
  assert.ok(h.active.born>180&&m.extra);
});

test('Both fighters supply lanes for both types, not a series of attacks on the player',()=>{
  const m=new DuelMatch(maps[0]),h=m.hazards;
  m.time=h.next;h.tick(m);
  const routes=[];
  for(let i=0;i<6;i++){
    const e=h.active;
    routes.push(e.vel.z>0?'pilot':'ace');
    m.time=e.end;h.tick(m);
    assert.equal(h.active,null);
    m.time=h.next;h.tick(m);
  }
  assert.deepEqual(routes,['pilot','pilot','ace','pilot','ace','ace']);
});
