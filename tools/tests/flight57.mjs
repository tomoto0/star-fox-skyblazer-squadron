import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {releaseTree} from '../../src/core/release.mjs';
import {flightKit} from '../../src/refit/flightkit.mjs';
import {atoll,arenas,field,solid} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {arenaProduct} from '../../server/products.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {cross,fly,trace} from '../../src/duel/flight.mjs';

const pos=(...coords)=>new Vector3(...coords);
const vacuum=()=>field('test',1200,2400,'space',25,0);
function flyFor(m,control,frames){
  for(let i=0;i<frames;i++)fly(m.pilot,control,1/90,m);
}

test('Every arena has clear starts and a distinct store identity apart from free flight',()=>{
  assert.equal(arenas.length,4);
  assert.equal(arenaProduct('atoll'),undefined);
  assert.equal(paidArena('atoll'),undefined);
  assert.equal(paidArena('unknown'),undefined);
  const products=new Set();
  for(const {id} of arenas){
    const map=id==='atoll'?atoll():paidArena(id);
    const m=new DuelMatch(map);
    assert.equal(trace(map,m.pilot.pos,m.ace.pos,9),Infinity,id);
    if(id!=='atoll')products.add(arenaProduct(id).sku);
  }
  assert.equal(products.size,3);
});

test('Arch, tunnel and orbital dock are open in both directions and solid at their rims',()=>{
  for(const [id,entry,exit,wall] of [
    ['cascade',[-30,88,0],[-705,88,0],[-388,189,0]],
    ['ember',[0,116,0],[373,116,0],[268,226,0]],
    ['drift',[0,0,105],[0,0,-105],[141,0,0]],
  ]){
    const map=paidArena(id),a=pos(...entry),b=pos(...exit);
    assert.equal(trace(map,a,b,10),Infinity,id);
    assert.equal(trace(map,b,a,10),Infinity,id);
    assert(trace(map,a,pos(...wall))<1);
    assert(trace(map,b,pos(...wall))<1);
  }
});

test('Loop through zenith, ease back at the boundary and return to cruise on empty boost',()=>{
  const m=new DuelMatch(vacuum()),p=m.pilot;
  let inverted=false,warning=false;
  for(let i=0;i<524;i++){
    const prior=p.q.clone();
    fly(p,{y:1},1/90,m);
    assert(p.q.angleTo(prior)<.014);
    if(p.up.y<-.998)inverted=true;
  }
  assert(inverted&&p.up.y>.995);
  p.pos.set(0,0,-950);
  for(let i=0;i<550;i++){
    fly(p,{boosting:true},1/90,m);
    warning ||= p.warning;
    assert(p.pos.length()<1200);
  }
  assert(warning&&p.forward.z>0&&p.releaseDrive);
  assert.equal(p.speedFactor,1);
  flyFor(m,{},3);
  flyFor(m,{braking:true},30);
  assert(p.speedFactor<.6);
});

test('A rock cuts off both lock and ordnance, including blast damage and a wingtip graze',()=>{
  const map=vacuum(),m=new DuelMatch(map),p=m.pilot,e=m.ace;
  p.pos.set(0,0,22);e.pos.set(0,0,-22);
  p.lock=e.lock=1;
  solid(map,'meteor',0,0,0,6,9,3);
  m.step(1/90,{lock:true});
  assert(!m.sight&&!p.lock&&!e.lock);
  for(const [s,kind] of [[p,'laser'],[e,'rocket'],[p,'bomb']]){
    m.launch(s,kind);
    const b=m.rounds.find(b=>b.live);
    m.moveRound(b,.30);
    assert(!b.live);
    assert.equal(e.hp,100);
    assert.equal(p.hp,100);
  }
  p.pos.set(12,0,12);
  flyFor(m,{},32);
  assert.equal(p.crashes,1);
  assert(p.hp<100);
  assert.equal(cross(0,0,-20,0,0,40),.475);
});

test('Rolling redirects a passing laser only once and credits the defender',()=>{
  const m=new DuelMatch(vacuum()),p=m.pilot,e=m.ace;
  p.prev.copy(p.pos.set(0,0,32));e.prev.copy(e.pos.set(0,0,0));
  e.rollTime=p.rollTime=.5;
  m.launch(p,'laser');
  const b=m.rounds.find(b=>b.live);
  m.moveRound(b,.075);
  assert(b.live&&b.reflected&&b.owner===e);
  m.moveRound(b,.075);
  assert(!b.live&&p.hp<100&&e.hp===100&&e.hits===1);
});

test('Timer uses shield percentages and ties enter one sudden-death period',()=>{
  const m=new DuelMatch(vacuum(),'titan');
  m.left=.01;m.advance(.02,{});
  assert(m.extra&&!m.result&&m.left<=30);
  m.left=.01;m.advance(.02,{});
  assert.equal(m.result,'DRAW');
  const loss=new DuelMatch(vacuum(),'titan');
  loss.pilot.hp=99;loss.ace.hp=98;loss.left=.01;loss.advance(.02,{});
  assert.equal(loss.result,'DEFEAT');
  const win=new DuelMatch(vacuum());
  win.left=.001;win.advance(.01,{});
  win.ace.pos.set(0,0,0);win.pilot.pos.set(0,0,22);
  win.advance(.08,{shoot:true});
  assert.equal(win.result,'VICTORY');
});

test('Both mirrored vector nozzles retire with their airframe, once per geometry',()=>{
  const group=new Group(),mount=flightKit(0x454545,0xeeeeee,0x333333);
  const a=mount(group,'Vector',1,0,0),b=mount(group,'Vector',-1,0,0,-1);
  assert.equal(a.geometry,b.geometry);
  let freed=0;
  a.geometry.addEventListener('dispose',()=>freed++);
  releaseTree(group);
  assert.equal(freed,1);
});
