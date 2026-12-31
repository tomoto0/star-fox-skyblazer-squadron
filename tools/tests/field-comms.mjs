import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FlightRadio } from '../../src/core/flightRadio.mjs';
import { briefings, fieldCalls, COMMS, radio, reactions, routeCalls, waveCalls } from '../../src/core/radio.mjs';
import { routeAt } from '../../src/world/route.mjs';
import { PLAYER_Z, BOOST } from '../../src/game/drive.mjs';

const names=['VEGA','NOVA','KIT'];
function flight(wave=4,variant=()=>.99,admission=()=>0) {
  const log=[];
  const game={
    wave, state:'playing', waveTimer:0, waveSpec:{length:80}, events:[], eventIdx:0, lessonIndex:20,
    player:{x:0,y:25,speedFactor:1}, hp:100, maxHp:100, enemies:{list:[]},
    terrain:{courseAt:()=>null}, rival:{active:false}, hazards:{imminent:false},
    wingmates:{list:names.map(name=>({name,hp:100,danger:0,hidden:0}))},
    hud:{radioBusy:false,say(who,text,duration){
      const cue=radio.get(text);
      assert.equal(cue.who,who);
      assert(duration>=cue.duration+.1);
      log.push(cue);
    }},
  };
  const f=new FlightRadio(game,()=>{},admission,variant);
  f.begin();
  const step=t=>{ game.waveTimer=t; f.update(); };
  const chat=(name='KIT',type='ambient')=>f.field.chatter(type,name,COMMS[type][name][0]);
  return {g:game,f,step,chat,log};
}
const ship=(hp=3,x=1,tier='medium')=>({
  alive:true,hp,maxHp:12,tier,mesh:{visible:true,position:{x,y:25,z:-145}},
});
const boss=hp=>({alive:true,hp,maxHp:100,specialCd:8,arsenal:{}});

test('Route takes alternate within an existing slot across all 26 waves',()=>{
  for (let wave=1;wave<=26;wave++) {
    const {f,step,log}=flight(wave);
    const base=wave<=2 ? waveCalls[wave].clean : briefings[wave];
    const alt=routeCalls[wave];
    assert.equal(alt.who,base.who);
    assert.equal(alt.wave,wave);
    assert.equal(radio.get(alt.text),alt);
    if (wave<=2) {
      step(44); f.signal('clean'); step(44);
      assert.deepEqual(log,[alt]);
    } else {
      assert.equal(f.field.briefing(base),alt);
      f.heard(alt);
      assert.equal(f.field.briefing(base),base);
    }
  }
});

test('A sustained detour uses a single available slot. Rolls, forks, curves and boss arenas are exempt',()=>{
  const {g,f,step,chat,log}=flight();
  g.player.x=180;
  step(0); step(3.99);
  assert.notEqual(chat().event,'lost');
  step(4);
  assert(!log.length && !f.pending.size);
  const lost=chat();
  assert.equal(lost.event,'lost');
  f.heard(lost);
  step(35);
  assert.notEqual(chat().event,'lost');
  g.player.x=0; step(36);
  g.player.x=-180; step(37); step(41);
  const recall=chat();
  assert.equal(recall.event,'lost');
  assert.notEqual(recall.id,lost.id);
  g.player.rolling=true; step(42); g.player.rolling=false; step(45);
  assert.notEqual(chat().event,'lost');
  g.terrain.passChunkAt=()=>({position:{z:-20},userData:{pass:{z:-150}}});
  step(49); step(54); assert.equal(chat().event,'fork');
  g.player.speedFactor=BOOST;
  assert.notEqual(chat().event,'fork'); // too late to finish the call
  g.terrain.passChunkAt=()=>null;
  g.zone={id:'dune'};
  g.terrain.chunks=[{position:{z:0},userData:{virtualZ:-951}}];
  g.player.x=routeAt(g,PLAYER_Z).center+77;
  assert(g.player.x>130);
  step(55); step(61); assert.notEqual(chat().event,'lost');
  g.player.x=185; g.terrain.wingLine=()=>({x:112,w:37});
  step(62); step(66); assert.notEqual(chat().event,'lost');
  g.terrain.wingLine=()=>null;g.hazards.imminent=true;
  step(67); step(72); assert.notEqual(chat().event,'lost');
  g.hazards.imminent=false; g.boss=boss(92);
  step(73);step(78);assert.notEqual(chat().event,'lost');
});

test('Only a live, visible target receives HP commentary. Explicit locks win and a queued call rechecks HP',()=>{
  const {f,g,step,log,chat}=flight();
  const hurt=ship(), heavy=ship(11,15,'heavy');
  g.enemies.list=[heavy,hurt];
  assert.equal(chat().event,'hurt');
  g._chargeLock={ref:heavy};
  assert.equal(chat().event,'heavy');
  heavy.hp=8;
  assert.notEqual(chat().event,'heavy');
  for(const change of [{alive:false},{dying:true},{hp:0},{screened:true},{marker:{g:{visible:false}}},
      {mesh:{visible:false}},{mesh:{visible:true,position:{x:0,y:20,z:0}}},
      {mesh:{visible:true,position:{x:175,y:20,z:-90}}}]) {
    g._chargeLock={ref:Object.assign(ship(),change)};
    g.enemies.list=[g._chargeLock.ref];
    assert.notEqual(chat().event,'hurt');
  }
  g.enemies.list=[hurt];g._chargeLock=null;
  g.hud.radioBusy=true;
  f.signal('streak'); step(1);
  hurt.dying=true;g.hud.radioBusy=false;step(1.5);
  assert.equal(log[0].event,'streak');
  g.boss=boss(48);
  assert.equal(chat().event,'half');
  g.boss.hp=19;
  assert.equal(chat().event,'finish');
  g.boss.offscreen=true;
  assert.notEqual(chat().event,'finish');
});

test('Health, proximity to victory and rescue status outrank banter and off-course calls',()=>{
  for(const [hp,at,expected] of [[28,10,'critical'],[12,10,'red'],[12,73,'close']]) {
    const {g,f,step,log,chat}=flight();
    g.player.x=192;step(0);step(5);
    g.hp=hp;step(at);step(at+.1);
    assert.equal(log.length,1);
    assert.equal(log[0].event,expected);
    f.heard(log[0]);
    assert(!['critical','close','red','banter','lost'].includes(chat().event));
    if (expected==='close') continue; // reserve the end of the wave
    g.hp=55;step(at+8);
    assert.equal(log[1].event,'recovery');
  }
  const {g,f,step,log}=flight(3);
  g.boss=boss(12);g.hp=7;
  step(22);
  assert.equal(log[0].event,'close');
  const cue=reactions.critical.KIT;
  f.heard(cue);
  g.wave=4;g.boss=null;g.hp=100;f.begin();
  assert.equal(f.field.lastConcern,-Infinity);
});

test('Quiet humour rotates without repeats and stays off the channel when a pilot needs help',()=>{
  for (const name of names) {
    const {g,f,chat}=flight();
    const jokes=new Set();
    for(let i=0;i<3;i++) {
      const cue=chat(name);
      assert.equal(cue.who,name);
      assert.equal(cue.event,'banter');
      jokes.add(cue.id);
      f.heard(cue);
    }
    assert.equal(jokes.size,3);
    g.wingmates.list[0].danger=4;
    assert.equal(chat(name).event,'ambient');
    g.wingmates.list[0].danger=0;g.enemies.list=[ship(10)];
    assert.equal(chat(name).event,'ambient');
  }
});

test('Variants do not consume admission rolls or create extra transmissions, even in a sustained emergency',()=>{
  function replay(variant){
    let calls=0;
    const {g,f,log,step,chat}=flight(7,variant,()=>{calls++;return calls===1 ? .6 : .1;});
    for(let i=0;i<160;i++) { f.signal('reflect');step(i/60); }
    assert.equal(calls,1);
    assert.equal(log.length,0);
    for(const t of [4,5,12,16,27,29,32,52,53,61]){
      g.player.x=t<12 ? 0 : 188;
      step(t);
      if (f.offerChat('ambient')) {
        const c=chat();log.push(c);f.heard(c);
      }
    }
    g.hp=12;
    for(let i=0;i<120;i++)step(62+i/60);
    f.heard(log.at(-1));
    return [calls,log.length,f.chatAt,f.quietUntil,[...f.used]];
  }
  const baseline=replay(()=>0);
  assert.equal(baseline[1],5);
  assert.deepEqual(replay(()=>.99),baseline);
});

test('Every pilot has matching English MP3s. A busy channel or short lesson gap cannot play a stale alternative',()=>{
  for (const pool of Object.values(fieldCalls)) for (const [who,cues] of Object.entries(pool)) {
    assert(names.includes(who));
    for (const c of cues) {
      assert.equal(c.who,who);
      assert.equal(radio.get(c.text),c);
      assert.match(c.text,/^[\x20-\x7E]+$/);
      assert(c.duration<3.72);
    }
  }
  const {g,f,step,log}=flight(1);
  g.lessonIndex=1;
  g.hud.radioBusy=true;f.signal('clean');step(1.95);
  g.hud.radioBusy=false;step(2.02);
  assert.deepEqual(log,[waveCalls[1].clean]); // only the shorter original fits
  g.wave=7;f.begin();g.wingmates.list[2].hidden=2;
  g.hp=22;step(4);
  assert.notEqual(log.at(-1).who,'KIT');
});

test('A callback needs the right speaker and the very next quiet slot, never a new scheduled call',()=>{
  for (const [source,topic] of [['VEGA','patch'],['NOVA','coffee'],['KIT','rattle']]) {
    const {g,f,step,log,chat}=flight();
    const setup=fieldCalls.banter[source][2];
    f.heard(setup);
    step(14);
    assert(f.canChat() && !log.length && !f.pending.size);
    for (const name of names) {
      if (name===source) assert.notEqual(chat(name).event,topic);
      else assert.equal(chat(name).event,topic);
    }
    const responder=names.find(n=>n!==source);
    g.enemies.list=[ship(11)];
    assert.notEqual(chat(responder).event,topic);
    g.enemies.list=[];
    step(25);
    assert.notEqual(chat(responder).event,topic);
    f.heard(setup);
    f.heard({who:'REX'});
    assert.notEqual(chat(responder).event,topic);
    f.heard(setup);
    g.wave++; f.begin();
    assert.notEqual(chat(responder).event,topic);
  }
});

test('The first-hit hint always teaches a roll, even if health or position changes in the queue',()=>{
  const {g,f,step,chat}=flight();
  const hint=radio.get('Bowie, barrel roll to deflect their fire!');
  g.player.x=180;step(0);step(5);
  const lost=f.field.roll(hint);
  assert.equal(lost.event,'rolllost');
  assert.match(lost.text,/roll/i);
  g.hp=8;
  const low=f.field.roll(hint);
  assert.equal(low.event,'rolllow');
  assert.match(low.text,/roll/i);
  assert.equal(chat('NOVA','rejoin').event,'pilot');
  g.hp=85;g.player.x=0;step(6);
  assert.equal(f.field.roll(hint).event,'roll');
  f.heard(lost);
  step(18);
  assert.equal(chat('NOVA').event,'back');
  f.heard(chat('NOVA'));
  assert.notEqual(chat('VEGA').event,'back');
});

test('All additional action takes use the existing pools and preserve the rescue reply',()=>{
  for (const [who,special] of [['KIT','loopbomb'],['NOVA','volley'],['VEGA','barrage']]) {
    const {f,step,log}=flight();
    for (const action of ['bombRun','kill','rejoin','danger','retreat','rescued',special]) {
      const cue=fieldCalls[action][who][0];
      assert(COMMS[action][who].includes(cue.text));
      assert.equal(cue.event,action);
    }
    f.heard(fieldCalls.rescued[who][0]);step(1.3);
    assert.equal(log.length,1);
    assert.equal(log[0].event,'cover');
    assert.notEqual(log[0].who,who);
  }
});
