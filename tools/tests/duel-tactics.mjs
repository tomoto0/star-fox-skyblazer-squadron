import test from 'node:test';
import assert from 'node:assert/strict';
import {atoll,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {fly} from '../../src/duel/flight.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

// Start in the old worst case: matched speed, matched altitude, clear shot.
function pursuit(level=1,gap=130){
  const m=new DuelMatch(field('test',5000,10000,'space',25,0),'skyblazer',level);
  const {pilot:p,ace:e}=m;
  p.pos.set(0,0,0);e.pos.set(0,0,gap);e.q.copy(p.q);
  fly(e,{},0,m);
  return m;
}

// Measure the geometry directly: weapons() (and therefore e.tail) is
// skipped while flying an exit or firing the Lance, even on a perfect tail.
function observe(m,seconds=10,fps=30,stick=()=>({})){
  const {pilot:p,ace:e}=m,offset=p.pos.clone(),fire=[];
  let run=0,longest=0,ahead=-Infinity,side=0,height=0;
  m.fx=(kind,s,b)=>{
    if(kind==='fire'&&s===e)fire.push({time:m.time,kind:b.kind});
    if(kind==='discharge'&&s===e)fire.push({time:m.time,kind:'lance'});
  };
  for(let i=0;i<seconds*fps&&!m.result;i++){
    m.advance(1/fps,stick(m.time));
    const d=offset.subVectors(e.pos,p.pos).length();
    const behind=m.sight&&d<364&&offset.dot(e.forward)<-.8*d&&offset.dot(p.forward)<-.707*d;
    run=behind?run+1/fps:0;
    longest=Math.max(longest,run);
    ahead=Math.max(ahead,offset.dot(p.forward));
    side=Math.max(side,Math.abs(offset.dot(p.right)));
    height=Math.max(height,Math.abs(offset.dot(p.up)));
  }
  return {longest,ahead,side,height,fire,hp:p.hp,hits:e.hits};
}

test('A clean shot still ends in a fly-by and a second attack, at three distinct pressures',()=>{
  const runs=[0,1,2].map(level=>observe(pursuit(level)));
  for(const [level,r] of runs.entries()){
    assert.ok(r.longest<[2.6,3,4][level],`level ${level}: ${r.longest}s on tail`);
    assert.ok(r.side>45&&r.hp>0);
    assert.ok(r.fire.some(b=>b.time<1)&&r.fire.some(b=>b.time>4));
    assert.ok(!r.fire.some(b=>b.time>2.5&&b.time<4));
  }
  const [cadet,pilot,ace]=runs;
  assert.ok(pilot.ahead>25,'Thorne actually moves out in front');
  assert.ok(pilot.fire.length<=23&&pilot.hp>50,'previously 47 shots and 3.4 HP at 10s');
  assert.ok(cadet.fire.length<pilot.fire.length&&pilot.fire.length<ace.fire.length);
  assert.ok(cadet.hits<pilot.hits&&pilot.hits<ace.hits);
  assert.ok(cadet.hp>pilot.hp&&pilot.hp>ace.hp);
});

test('A short turn and brake after the opening volley give the pilot a real countershot',()=>{
  const m=pursuit();
  observe(m,2.5);
  const side=Math.sign(m.ace.pos.x);
  observe(m,3,30,t=>({x:t<3?side*.7:0,braking:t<4,shoot:true}));
  assert.ok(m.pilot.hits>0&&m.ace.hp<m.ace.build.maxHp);
});

test('A gentle turn, weave or brake cannot keep Thorne glued behind the pilot',()=>{
  for(const stick of [()=>({x:.19}),t=>({x:.36*Math.sin(t*1.9),y:.17*Math.sin(t*.7)}),
    t=>({braking:t<3})]){
    const r=observe(pursuit(),18,60,stick);
    assert.ok(r.longest<3.3&&r.side>70);
    const sweeps=r.fire.filter(b=>b.kind==='lance');
    assert.equal(sweeps.length,1,'one real discharge, never a second abbreviated cooldown');
    assert.ok(r.fire.some(b=>b.time>8&&b.kind==='laser'),'must return with a conventional volley');
  }
  const easy=observe(pursuit(0),26);
  assert.ok(easy.longest<3&&easy.fire.some(b=>b.time>12&&b.kind!=='lance'));
});

test('Different ranges produce an overtake, a lateral arc and a change of altitude',()=>{
  const near=observe(pursuit(1,95),4);
  const mid=observe(pursuit(1,180),4);
  const far=observe(pursuit(1,240),4);
  assert.ok(near.ahead>30&&near.side>45);
  assert.ok(mid.ahead<0&&mid.side>80&&mid.height<40);
  assert.ok(far.height>75&&far.side<45);
  const repeated=observe(pursuit(),20);
  assert.ok(repeated.ahead>25&&repeated.side>100&&repeated.height>90);
  assert.deepEqual(observe(pursuit(),20),repeated,'same inputs replay the same passes');
  assert.ok(observe(pursuit(1,450),10).fire.some(b=>b.kind==='laser'),'close a cruise-speed gap');
});

test('A blocked shoulder sends the lateral pass to the clear side',()=>{
  for(const side of [-1,1]){
    const m=pursuit(1,180);
    solid(m.map,'plate',side*100,5,10,34,55,38);
    observe(m,4);
    assert.ok(m.ace.pos.x*side<-70);
    assert.equal(m.ace.crashes,0);
  }
});

test('Terrain avoidance carries a turn through an open gap but yields to a blocked route',()=>{
  for(const side of [1,-1])for(const blocked of [false,true]){
    const m=new DuelMatch(field('test',5000,8000,'space',25,0));
    const {pilot:p,ace:e,ai}=m;
    // Thorne is already banking away from the contact; the rock is dead ahead.
    e.pos.set(0,0,0);p.pos.set(135*side,0,160);
    e.turn=side*.8;e.meter=20;m.time=2;
    solid(m.map,'plate',0,0,60,15,19,15);
    if(blocked)solid(m.map,'plate',-side*55,0,40,25,98,25);
    const order=ai.command(m,e,p);
    assert.ok(order.braking&&!order.boosting);
    assert.ok(blocked?order.x*side<=0:order.x*side>0);
    observe(m,1.5);
    assert.equal(e.crashes,0);
    assert.ok(blocked?e.pos.x*side>0:e.pos.x*side<0);
  }
});

test('Briefly losing the target does not refresh the run or reveal a hidden heading',()=>{
  const m=pursuit(),{ai,pilot:p,ace:e}=m;
  for(const t of [.01,.31,.61,.91]){
    m.time=t;ai.command(m,e,p);
  }
  // Put cover beyond the near-field avoidance probe.
  solid(m.map,'plate',0,0,15,12,12,2);
  m.time=1.21;m.sight=false;
  const hidden={pos:p.pos,get forward(){assert.fail('hidden heading');},get vel(){assert.fail('hidden speed');}};
  const search=ai.command(m,e,hidden);
  assert.equal(ai.mode,'intercept');
  assert.ok(!search.lock&&!search.shoot);
  m.map.rocks.length=0;m.sight=true;m.time=1.61;
  const exit=ai.command(m,e,p);
  assert.ok(Math.hypot(exit.x,exit.y)>.5&&!exit.shoot&&!exit.lock);
});

test('Breaking off discards a full lock and prevents a fresh volley, bomb or trailing mine',()=>{
  const m=pursuit(1,110),{ai,pilot:p,ace:e}=m;
  // Keep both fighters in the firing cone through the decision, even as
  // a proximity charge is winding up. Releasing a full lock here would hit.
  for(const t of [7.9,8.2,8.5,8.8,9.1]){
    m.time=t;ai.command(m,e,p);
  }
  assert.ok(ai.fuse>m.time);
  e.lock=1;
  for(let i=0;i<8;i++){
    m.time=9.5+i*.3;
    p.pos.z=i<4?0:210; // first in front, then in a valid mine position
    const order=ai.command(m,e,p);
    m.weapons(e,p,order,1/90);
    assert.ok(!order.shoot&&!order.lock&&!order.mine&&!order.bomb);
    assert.ok(!ai.fuse&&!ai.dropAt);
    assert.equal(e.lock,0);assert.equal(e.shots,0);assert.equal(e.bomb,1);
  }
  p.lock=1;m.weapons(p,e,{lock:false},1/90);
  assert.ok(m.rounds.some(b=>b.live&&b.owner===p&&b.kind==='rocket'));
});

test('Clear starts in all arenas allow a reprieve and another engagement',()=>{
  for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
    const m=new DuelMatch(map);
    m.hazards.next=Infinity; // Control for monster and shower dodges; see duel-traffic.
    const r=observe(m,18);
    assert.ok(r.fire.some(b=>b.time<6)&&r.fire.some(b=>b.time>10&&b.kind!=='lance'),map.id);
    assert.ok(r.longest<3.4&&r.hp>0,map.id);
  }
});
