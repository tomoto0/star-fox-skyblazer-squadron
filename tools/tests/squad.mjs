import { CRUISE, BOOST, BRAKE } from '../../src/game/drive.mjs';
import {strict as assert} from 'node:assert';
import {readdirSync, readFileSync} from 'node:fs';
import {radio, lossCall, COMMS, briefings, lessons, lessonHint, lessonCue, RADIO_GAP} from '../../src/core/radio.mjs';
import {makeCourse, courseContact, flightLine, animateCourse} from '../../src/world/course.mjs';
import {releaseInterceptor,attackOffset} from '../../src/world/intercepts.mjs';

const assets=new URL('../../assets/audio/squad/',import.meta.url);
const files=new Set(readdirSync(assets).filter(name=>name.endsWith('.mp3')));
assert.equal(radio.size,367);
const lastCalls=new Set();
for (const [i,pilot] of ['VEGA','NOVA','KIT'].entries()) {
  for (let j=0;j<3;j++) {
    const draws=[(i+.5)/3,(j+.5)/3];
    const cue=lossCall(null,()=>draws.shift());
    assert.equal(cue.who,pilot);
    assert.equal(cue.event,'loss');
    assert.equal(radio.get(cue.text),cue);
    lastCalls.add(cue.id);
    for (const next of [0,.999]) {
      const reroll=[(i+.5)/3,next];
      const again=lossCall(cue,()=>reroll.shift());
      assert.equal(again.who,pilot);
      assert.notEqual(again.id,cue.id);
    }
  }
}
assert.equal(lastCalls.size,9);
for(const w of [1,2]){
  const plan=lessons[w];
  assert.equal(plan[0].at,0);
  assert.equal(new Set(plan.map(c=>c.who)).size,3);
  assert(plan.some(c=>c.lesson==='charge'));
  for(const [i,c] of plan.entries()){
    assert.equal(radio.get(c.text),c);
    if(i) assert(c.at>plan[i-1].at+plan[i-1].duration+.25+RADIO_GAP);
    for(const input of [{},{touch:{enabled:true}},{gamepad:{connected:true}}])
      assert(lessonHint(c.lesson,input).length>0);
  }
}
assert(lessons[1].some(c=>c.text.includes('magnetic') && c.text.includes('weak spots')));
const roll=lessons[2].find(c=>c.lesson==='double');
for (const [input,action] of [[{},'left or right arrow'],[{touch:{enabled:true}},'Tap Roll'],[{gamepad:{connected:true}},'either bumper']]) {
  const cue=lessonCue(roll,input);
  assert.equal(radio.get(cue.text),cue);
  assert(cue.text.includes(action) && cue.text.includes('deflect'));
  assert.equal(cue.at,54);
}
const signoffs=['All clear!', 'Rift closed.', 'We did it!'].map(text=>radio.get(text));
assert(signoffs.every(c=>c.gapBefore>=.25));
assert(.76+signoffs.reduce((t,c)=>t+c.gapBefore+c.duration+.1,0)<4.7);
for (const [text, cue] of radio) {
  if (!signoffs.includes(cue)) assert.equal(cue.gapBefore,undefined);
  assert.equal(cue.text,text);
  assert.ok(cue.duration>.4 && cue.duration<5);
  assert.ok(cue.id.startsWith(cue.who.toLowerCase()+'-'));
  const file=cue.id+'.mp3';
  assert.ok(files.delete(file),file);
  const bytes=readFileSync(new URL(file,assets));
  assert.equal(bytes.toString('ascii',0,3),'ID3',file);
  // 64 kbps mono, with encoder delay, metadata and last-frame padding.
  assert.ok(Math.abs(bytes.length/8000-cue.duration)<.20,file);
}
assert.equal(files.size,0);
for (const [pilot,special] of [['VEGA','barrage'],['NOVA','volley'],['KIT','loopbomb']]) {
  for (const key of ['ambient','kill','bombRun','danger','rescued','retreat','rejoin',special]) {
    const pool=COMMS[key][pilot];
    assert.ok(pool.length>=3);
    for (const text of pool) assert.equal(radio.get(text).who,pilot);
  }
}
const game=readFileSync(new URL('../../src/game/game.js',import.meta.url),'utf8');
for (const [,who,text] of game.matchAll(/\.say\('(VEGA|NOVA|KIT)', '([^']+)'/g))
  assert.equal(radio.get(text)?.who,who,text);

const tactics=new Set();
let spawns=0,samples=0;
for (let wave=1;wave<=26;wave++) {
  const source=({19:15,21:16,22:1,23:4,24:7,25:20,26:16})[wave]??wave;
  assert.ok(briefings[wave].id.endsWith('-wave'+source));
  assert.equal(radio.get(briefings[wave].text),briefings[wave]);
  const boss=[3,6,9,12,14,16,18,21,26].includes(wave);
  for (const sequence of (boss?[0]:[0,1,2])) {
    for (const [fps,speed] of [[20,CRUISE*BOOST],[30,46],[60,CRUISE*BRAKE]]) {
      const c=makeCourse(wave,sequence,boss), plan=c.intercept;
      tactics.add([plan.type,plan.motion,plan.gap,plan.lead].join('/'));
      let s=boss?-138:-248, elapsed=0;
      const airborne=[], offset={},f={},hit={};
      while(s<c.last+30) {
        s+=speed/fps;
        elapsed+=1/fps;
        animateCourse(c,elapsed);
        const run=releaseInterceptor(c,s);
        if (run) {
          const trigger=c.first-plan.lead+plan.gap*run.rank;
          assert.ok(s>=trigger && s-trigger<speed/fps+.001);
          assert.equal(releaseInterceptor(c,s),null);
          airborne.push({run,age:0,z:-218});
          spawns++;
        }
        for (const e of airborne) {
          e.age+=1/fps;
          e.z+=(speed*.74+42+Math.min(wave,16)*1.2)/fps;
          const d=s-20-e.z;
          if (e.z>24 || d<c.first || d>c.last) continue;
          flightLine(c,d,f);
          attackOffset(e.run,e.age,e.z,offset);
          const x=f.x+(f.w-11)*offset.x;
          const y=f.y+(f.h-11)*offset.y;
          assert.ok(!courseContact(c,d,x,y,9,hit),c.name+' blocked the patrol');
          assert.ok(Number.isFinite(x+y));
          samples++;
        }
      }
      assert.equal(plan.released,plan.count);
    }
  }
}
assert.equal(tactics.size,26);
console.log('Checked '+radio.size+' radio clips, 16 control lessons, 26 briefings, '+spawns+' intercepts and '+samples+' flight positions.');
