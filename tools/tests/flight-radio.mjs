import assert from 'node:assert/strict';
import { FlightRadio } from '../../src/core/flightRadio.mjs';
import { radio, waveCalls, reactions, RADIO_GAP } from '../../src/core/radio.mjs';
import { specials } from '../../src/entities/volley.mjs';

const names=['VEGA','NOVA','KIT'];
const exercised=new Set();
function flight(wave,random=()=>0) {
  const heard=[], prepared=new Set();
  const g={
    player:{x:0,y:20,speedFactor:1}, terrain:{courseAt:()=>true},
    wave, state:'playing', waveTimer:25, hp:100, maxHp:100, lessonIndex:10,
    waveSpec:{length:70},events:[],eventIdx:0,rival:{active:false}, enemies:{list:[]},
    wingmates:{list:names.map(name=>({name,hp:100,hidden:0,danger:0}))},
    hud:{radioBusy:false,say(who,text){
      const cue=radio.get(text);
      assert.equal(cue.who,who);
      assert(prepared.has(cue));
      exercised.add(cue);
      heard.push(cue);
    }},
  };
  if (specials[wave]) {
    g._bossPhaseNum=1;
    g.boss={alive:true,hp:100,maxHp:100,core:{active:false,alive:true},arsenal:{},specialCd:5};
  }
  const f=new FlightRadio(g,cue=>prepared.add(cue),random,()=>0); // exercise every original recording
  f.begin();
  for (const cue of Object.values(waveCalls[wave])) assert(prepared.has(cue));
  return {f,g,heard};
}

for (let wave=1;wave<=16;wave++) {
  const bank=Object.values(waveCalls[wave]);
  assert.deepEqual(new Set(bank.map(c=>c.who)),new Set(names));
  assert.equal(bank.filter(c=>c.event!=='armor').length,specials[wave]?5:3);
  for (const cue of bank) {
    if(cue.event==='armor') continue;
    const {g,f,heard}=flight(wave);
    const b=g.boss,event=cue.event;
    switch (event) {
      case 'warn':
        b.arsenal.plan=[];
        b.specialCd=specials[wave].warm-1/30;
        assert(cue.duration<b.specialCd);
        break;
      case 'vent': b.arsenal.vent=1.9; break;
      case 'answer': f.heard(waveCalls[wave].boss);break;
      case 'finish': b.hp=18;break;
      case 'open': b.core.active=true;g._bossPhaseNum=2;f.signal(event);break;
      case 'last': g._bossPhaseNum=3;f.signal(event);break;
      case 'clean': case 'boss': f.signal(event);break;
      default: {
        const type=event==='siege'?'siegecarrier':event==='pincer'?'harrier':event;
        g.enemies.list.push({type,alive:true,entryMode:'rear'});
        f.contact(event,event==='drone'?'skyDive':wave===13?'sidePincer':'sideSweep');
      }
    }
    f.update();
    f.signal(event);
    f.update();
    assert.deepEqual(heard,[cue],cue.id+' must play exactly once');
  }
}

for (const [event,variants] of Object.entries(reactions)) {
  for (const name of names) {
    const {g,f,heard}=flight(8);
    const cue=variants[name];
    assert(cue);
    if (event==='cover') {
      const rescued={VEGA:'KIT',NOVA:'VEGA',KIT:'NOVA'}[name];
      f.heard({event:'rescued',who:rescued});
    } else {
      if (event==='critical') g.hp=20;
      if (event==='overdrive') g.overdriveT=4;
      f.signal(event,name);
    }
    f.update();
    assert.deepEqual(heard,[cue],cue.id);
  }
}
assert.equal(exercised.size,84);

// Reserve silence even after a text-only line. Discard optional chatter
// that expires while the pilot is listening for a more important call.
for (const wave of [1,4]) {
  const {f,g,heard}=flight(wave);
  f.heard({who:'REX'});
  g.waveTimer+=RADIO_GAP;
  f.signal('streak'); f.update();
  g.waveTimer+=2; f.update();
  assert.equal(heard.length,0);
  const interval=wave===1 ? 14 : 11;
  g.waveTimer=25+interval-.05;
  assert(!f.canChat());
  g.waveTimer+=.1;
  assert(f.canChat());
}
{
  const {f,g,heard}=flight(4);
  g.hud.radioBusy=true;
  assert(!f.canChat());
  g.hud.radioBusy=false;
  g.events=[{t:g.waveTimer+2,kind:'say',args:['REX']}];
  assert(!f.canChat());
  f.signal('reflect'); f.update();
  assert.equal(heard.length,0);
  g.hp=24; f.update();
  assert.equal(heard[0].event,'critical'); // warnings can still take this slot
  g.eventIdx=1;
  g.waveTimer=g.waveSpec.length-1; f.update();
  assert(!f.canChat());
}
{
  const {f,g,heard}=flight(16);
  g.boss=null; g.waveSpec={boss:'RiftHarbinger',bossAt:g.waveTimer+2};
  assert(!f.canChat());
  f.signal('streak'); f.update();
  assert.equal(heard.length,0);
}
{
  const {f,g,heard}=flight(8);
  f.heard({event:'rescued',who:'KIT'});
  g.hud.radioBusy=true; f.update();
  assert.equal(heard.length,0);
  g.waveTimer+=RADIO_GAP+.05;
  g.hud.radioBusy=false; f.update();
  assert.equal(heard[0].event,'cover');
}

// Every queued threat must still be real when the channel becomes free.
{
  const {g,f,heard}=flight(4);
  const drone={type:'drone',alive:true};
  g.enemies.list.push(drone);
  f.contact('drone','rearPincer'); f.update();
  g.hud.radioBusy=true;
  f.contact('drone','skyDive'); f.update();
  drone.dying=true;g.hud.radioBusy=false;f.update();
  g.waveTimer+=2;drone.dying=false;f.update();
  assert.equal(heard.length,0);
  f.contact('drone','skyDive'); f.update();
  assert.equal(heard[0].event,'drone');
}
{
  const {f,g,heard}=flight(1);
  g.lessonIndex=1;g.waveTimer=3.9;
  f.signal('clean');f.update();
  assert(!f.canChat());
  g.waveTimer=10;f.update();
  assert.equal(heard.length,0);
  g.lessonIndex=7;
  f.signal('reflect');g.hp=28;f.update();
  assert.equal(heard[0].event,'critical');
  g.waveTimer+=4;g.hp=49;f.update();
  assert.equal(heard[1].event,'recovery');
}
{
  const {f,g,heard}=flight(9);
  f.heard(waveCalls[9].boss);
  g.hud.radioBusy=true; f.update();
  assert.equal(heard.length,0);
  g.waveTimer+=RADIO_GAP+.05;
  g.hud.radioBusy=false;
  g.boss.arsenal.plan=[];g.boss.specialCd=1.12;
  f.update();
  assert.equal(heard[0].id,'nova-live-09-answer');
  g.waveTimer+=2;g.boss.specialCd=-.2;f.update();
  assert.equal(heard.length,1);
  g.waveTimer+=5;g.boss.specialCd=1.13;f.update();
  assert.equal(heard[1].event,'warn');
}
{
  const {f,g,heard}=flight(16);
  f.signal('open');f.update(); // still shielded
  f.heard(waveCalls[16].boss);
  g.wingmates.list[1].hidden=4;f.update(); // no reply to a missing pilot
  g.wingmates.list[2].danger=5;f.signal('wounded','KIT');f.update();
  g.wave=1;f.begin();f.update();
  assert.equal(heard.length,0);
  g.state='finale';f.signal('reflect');f.update();
  assert.equal(heard.length,0);
}
// One draw per event. A held condition cannot defeat the thinning.
{
  let rolls=0;
  const {f,g,heard}=flight(8,()=>{rolls++;return .98;});
  for(let i=0;i<120;i++) { f.signal('reflect'); f.update(); }
  assert.equal(rolls,1);
  assert.equal(heard.length,0);
  assert(!f.offerChat('ambient'));
  assert(!f.canChat());
  g.hp=20;f.update();
  assert.equal(heard[0].event,'critical');
}

for (const wave of Object.keys(specials).map(Number)) {
  const {g,f,heard}=flight(wave);
  g.boss.weakpoints=[{alive:true,active:true},g.boss.core];
  for (let i=0;i<7;i++) f.bossHit(false);
  f.update(); assert(!heard.length);
  f.bossHit(false); f.bossHit(true);
  f.update(); assert(!heard.length);
  g.waveTimer+=3;
  for (let i=0;i<12;i++) f.bossHit(false);
  f.update();
  assert.deepEqual(heard,[waveCalls[wave].armor]);
  g.waveTimer+=20;
  for (let i=0;i<12;i++) f.bossHit(false);
  f.update(); assert.equal(heard.length,1);
}

{
  const {g,f,heard}=flight(18);
  g.boss.weakpoints=[{alive:true,active:true},g.boss.core];
  g.hud.radioBusy=true;
  for (let i=0;i<10;i++) f.bossHit(false);
  g.boss.core.active=true; g._bossPhaseNum=2;g.hud.radioBusy=false;
  f.update();assert(!heard.length);
  g.boss.arsenal.index=1;
  f.update();assert.equal(heard[0].event,'move');
  g.waveTimer+=15;g.boss.bankingBack=true;
  f.update();assert.equal(heard[1].event,'moving');
}
{
  const {g,f,heard}=flight(21);
  g._bossPhaseNum=2;g.boss.core.active=true;
  f.update();assert.equal(heard[0].event,'move');
  g._bossPhaseNum=3;g.boss.arsenal.plan=[];g.boss.specialCd=0;
  f.update();assert.equal(heard.length,1);
  g.boss.arsenal.plan=null;g.boss.specialCd=4;
  f.update();assert.equal(heard[1].event,'last');
}
for(const wave of [17,18,19,20,21]){
  const bank=Object.values(waveCalls[wave]);
  assert.deepEqual(new Set(bank.map(c=>c.who)),new Set(names));
  assert(bank.every(c=>radio.get(c.text)===c));
  if(specials[wave]) assert(waveCalls[wave].warn.duration<specials[wave].warm-.05);
}
{
  const {g,f,heard}=flight(17);
  g.waveTimer+=3;f.hit('bullet');f.update();
  assert.equal(heard[0].event,'drift');
  g.player.speedFactor=2;f.hit('crash');f.update();
  assert.equal(heard.length,1);
  g.waveTimer+=27;f.hit('crash');f.update();
  assert.equal(heard[1].event,'overshoot');
}
{
  const {g,f,heard}=flight(20);
  g.terrain.courseAt=()=>false;
  f.hit('crash');f.update();assert(!heard.length);
  g.waveTimer+=5;f.hit('crash');f.update();
  assert.equal(heard[0].event,'scraping');
}
console.log('Radio across all 26 waves, boss tips, corrections, probability and stale warnings verified.');

{
  const {g,f,heard}=flight(4);
  const ship=()=>({alive:true,mesh:{visible:true,position:{x:2,y:10,z:-160}}});
  const pack=Array.from({length:7},ship);
  pack[6].ground=true;
  g.enemies.list=pack;
  f.update();assert.equal(heard.length,0);
  pack[6].ground=false;
  g.hud.radioBusy=true;
  f.update();assert(f.pending.has('swarm'));
  g.hud.radioBusy=false;
  pack[6].dying=true;
  f.update();assert.equal(heard.length,0);
  pack[6].dying=false;f.update();f.update();
  assert.deepEqual(heard.map(c=>c.text),['Too many enemies!']);
  for(const wave of [5,7]){
    g.wave=wave;f.begin();f.update();
  }
  assert.equal(heard.length,2);
}
