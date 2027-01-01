import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {computeBuildStats} from '../../src/game/upgrades.js';
import {trace} from '../../src/duel/flight.mjs';
import {skin} from '../../src/duel/stone.mjs';

const point=(...xyz)=>new Vector3(...xyz);
const vacuum=()=>field('test',1200,2400,'space',25,0);

test('Titan trades turn rate for armour in a duel without changing its campaign build',()=>{
  const campaign=computeBuildStats({},0,'titan');
  const m=new DuelMatch(vacuum(),'titan');
  assert.equal(m.pilot.build.maxHp,135);
  assert.equal(m.pilot.build.reflectRadMul,1.2);
  assert.equal(m.pilot.build.steering,.94);
  assert.equal(m.ace.build.steering||1,1);
  assert.equal(campaign.steering||1,1);
  assert.equal(computeBuildStats({},0,'titan').steering||1,1);
});

test('The dock has an uninterrupted inner lip and a clear bore on both approaches',()=>{
  const map=paidArena('drift');
  // Isolate the dock from asteroids on the onward leg.
  map.rocks=[];map.ridges=map.ridges.filter(r=>r.kind==='dock');
  for(let i=0;i<192;i++){
    const a=i*Math.PI/96;
    for(const radius of [114,120,141,158,169]){
      const p=point(radius*Math.cos(a),radius*Math.sin(a),-71);
      const q=p.clone().setZ(71);
      const solid=radius>=120&&radius<=158;
      assert.equal(trace(map,p,q)<=1,solid);
      assert.equal(trace(map,q,p)<=1,solid);
    }
  }
});

test('Stone skins are sealed, cached, and stop a shot on the rendered face',()=>{
  for(const arena of [atoll(),paidArena('cascade'),paidArena('ember'),paidArena('drift')]){
    const r=arena.rocks.find(r=>r.seed!==undefined&&r.kind!=='island');
    const surface=skin(r);
    assert.equal(skin(r),surface);
    const {index,vertices}=surface,edges=new Map();
    for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
      const a=index[i+j],b=index[i+(j+1)%3];
      const edge=Math.min(a,b)+'/'+Math.max(a,b);
      edges.set(edge,(edges.get(edge)||0)+1);
    }
    for(const count of edges.values())assert.equal(count,2);
    const i=Math.floor(index.length/6)*3;
    const [a,b,c]=index.slice(i,i+3).map(j=>vertices[j].p);
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const center=a.clone().add(b).add(c).multiplyScalar(1/3);
    const from=center.clone().addScaledVector(normal,1);
    const to=center.clone().addScaledVector(normal,-1);
    const map=vacuum();map.rocks=[r];
    const hit={point:point(),normal:point()};
    assert.ok(Math.abs(trace(map,from,to,0,hit)-.5)<1e-5);
    assert.ok(hit.point.distanceTo(center)<1e-5);
    assert.ok(hit.normal.dot(normal)>.99);
  }
});

test('Terrain between a hit sphere and its pilot prevents a false hit or reflection',()=>{
  for(const rollTime of [0,.41]){
    const map=vacuum(),m=new DuelMatch(map);
    const {pilot:p,ace:e}=m;
    e.prev.copy(e.pos.set(0,0,-24));p.prev.copy(p.pos.set(0,0,3.4));
    solid(map,'plate',0,0,0,12,12,.57);
    p.rollTime=rollTime;
    m.sight=false;
    m.launch(e,'laser');
    const b=m.rounds.find(r=>r.live);
    m.moveRound(b,.06);
    assert(!b.live&&!b.reflected);
    assert.equal(p.hp,p.build.maxHp);
  }
});

test('A barrel roll shakes a closing missile without deleting it or freezing a reused seeker',()=>{
  const m=new DuelMatch(vacuum()),{pilot:p,ace:e}=m;
  p.prev.copy(p.pos.set(0,0,42));e.pos.set(0,0,-45);
  for(const dodge of [true,false]){
    p.rollTime=dodge?.54:0;
    m.launch(e,'rocket');
    const b=m.rounds.find(r=>r.live);
    assert(!b.jammed);
    m.moveRound(b,1/90);
    assert(b.live);
    assert.equal(b.jammed,dodge);
    b.live=false;
  }
});

test('A trailing charge consumes the sole bomb and gives time to escape, even at point blank range',()=>{
  const m=new DuelMatch(vacuum()),{pilot:p,ace:e}=m;
  e.pos.set(0,0,0);p.pos.set(0,0,-65);p.vel.set(0,0,46);
  m.time=10;
  assert(!m.ai.command(m,e,p).mine);
  assert(m.ai.dropAt>m.time);
  m.time+=.72;
  const order=m.ai.command(m,e,p);
  assert(order.mine);
  m.weapons(e,p,order,1/90);
  const b=m.rounds.find(r=>r.live&&r.kind==='mine');
  assert(b&&b.pos.z<0);
  assert.equal(e.bomb,0);
  m.weapons(e,p,{bomb:true},1/90);
  assert(!m.rounds.some(r=>r.live&&r.kind==='bomb'));
  p.pos.set(0,0,1);
  m.moveRound(b,.75);
  assert(b.live&&p.hp===100);
  m.moveRound(b,.06);
  assert(!b.live&&p.hp<100);
});

test('A mine behind cover cannot detonate through the wall and an escaped mine expires harmlessly',()=>{
  const map=vacuum(),m=new DuelMatch(map);
  m.ace.pos.set(0,0,8);m.pilot.pos.set(0,0,-5);
  solid(map,'plate',0,0,0,12,12,1);
  m.launch(m.ace,'mine');
  const b=m.rounds.find(r=>r.live);
  m.moveRound(b,1);
  assert(b.live);
  m.moveRound(b,3.1);
  assert(!b.live&&m.pilot.hp===100);
});

test('A lost contact near a portal triggers a search above the roof after the first pass',()=>{
  const m=new DuelMatch(paidArena('cascade'));
  const {pilot:p,ace:e,ai}=m;
  p.pos.set(-391,447,0);e.pos.set(-601,99,0);
  assert(trace(m.map,e.pos,p.pos)<=1);
  ai.last.set(-220,132,2);ai.seen=1;m.time=8;
  const command=ai.command(m,e,p);
  assert(!command.shoot&&!command.lock&&!command.mine);
  assert.equal(ai.seen,1);
  assert.ok(ai.aim.y>m.map.ridges[0].height);
  assert.ok(ai.aim.x<e.pos.x);
});

test('Orbital search clears the dock face before turning out toward a last sighting',()=>{
  const m=new DuelMatch(paidArena('drift'));
  const {pilot:p,ace:e,ai}=m;
  for(const side of [-1,1]){
    p.pos.set(20,198,0);e.pos.set(50,27,side*42);
    ai.last.set(25,121,side*53);ai.dockSide=0;
    ai.seen=m.time;m.time+=5;
    ai.command(m,e,p);
    assert.equal(ai.mode,'intercept');
    assert(trace(m.map,e.pos,ai.aim,10)>1);
    assert(ai.aim.z*side>120&&ai.aim.y<90);
    e.pos.set(55,46,side*110);m.time+=1;
    ai.command(m,e,p);
    assert(ai.aim.y>200&&ai.aim.z*side>120);
    assert(trace(m.map,e.pos,ai.aim,10)>1);
  }
});

test('Thorne cuts inside a close turn and breaks direct fire into volleys with quiet intervals',()=>{
  const m=new DuelMatch(vacuum(), 'skyblazer',2);
  const {pilot:p,ace:e,ai}=m;
  e.pos.set(0,0,0);p.pos.set(0,0,-91);
  m.time=2;
  const cut=ai.command(m,e,p);
  assert.equal(ai.mode,'cut');
  assert(cut.braking&&!cut.boosting);
  p.pos.set(0,0,198);
  let fired=false,pause=false,resumed=false;
  for(let i=0;i<20;i++){
    m.time+=.21;
    const order=ai.command(m,e,p);
    if(order.shoot){if(pause)resumed=true;fired=true;}
    else if(fired)pause=true;
  }
  assert(fired&&pause&&resumed);
});
