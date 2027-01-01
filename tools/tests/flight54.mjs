import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { WAVES, FINAL_WAVE } from '../../src/game/waves.js';
import { advanceDrive, CRUISE, PLAYER_Z, resetDrive } from '../../src/game/drive.mjs';
import { makeCourse, sectionType } from '../../src/world/course.mjs';
import { HazardField } from '../../src/world/hazards.mjs';
import { hazardPlan } from '../../src/world/hazardPath.mjs';
import { crossing } from '../../src/world/migration.mjs';
import { showerPlan } from '../../src/world/meteorShowers.mjs';

// Match the ring and gantry slots, including spans where rain is excluded.
function spanAt(wave,n) {
  const spec=WAVES[wave];
  if(spec.boss || spec.zone.frontier || spec.zone.id==='ice' ||
      n===0 || n%2 || n%3!==wave%3)return null;
  return {x:0,z:crossing(wave,n) ? -225 : -150};
}

const encounters = [];
for (let wave=1;wave<=FINAL_WAVE;wave++) {
  const spec = WAVES[wave], boss = !!spec.boss;
  const finish = (spec.bossAt ?? spec.length)*CRUISE;
  for (let n=0;n<14;n++) {
    const base = 300*n - (boss ? 142 : 32) + PLAYER_Z;
    const portal = spanAt(wave,n);
    const visitor = crossing(wave,n,portal);
    const traps = visitor ? [visitor] : hazardPlan(wave,n,portal);
    const plan = showerPlan(wave,n,boss,portal,traps);
    if (!plan || base+plan.s-plan.lead >= finish) continue;
    encounters.push({wave,n,boss,plan,portal,traps,base,finish});
  }
}

test('All 26 waves have at least two shower warnings in clear air before the end or boss',()=>{
  assert.equal(FINAL_WAVE,26);
  const counts = [];
  for (let wave=1;wave<=FINAL_WAVE;wave++) {
    const events = encounters.filter(e=>e.wave===wave);
    counts.push(events.length);
    assert.ok(events.length>=2,'Wave '+wave);
    for (const {n,boss,plan,portal,traps,base,finish} of events) {
      const name='Wave '+wave+', section '+n;
      assert(['runway','scenery'].includes(sectionType(n,boss)),name);
      assert(base+plan.s-plan.lead>0,name);
      assert(plan.lead/CRUISE>=1.65,name);
      assert(plan.s+20<300,name);
      if (portal) assert(plan.s-plan.lead > -portal.z+15,name);
      if (sectionType(n+1,boss)==='course') {
        const next=makeCourse(wave,Math.floor((n+1)/3),boss);
        assert(300+next.first-plan.s>=40,name);
      }
      for (const trap of traps) {
        const tail=trap.shape.wild ? 42 : 22;
        assert(plan.s-plan.lead>trap.s+tail,name);
      }
      // At most the end of the final pass may extend a short boss approach.
      assert(base+plan.s<finish+(boss ? CRUISE : 0),name);
    }
  }
  console.log('Shower counts by wave at cruise:',counts.join(','),'total',encounters.length);
});

test('At cruise the live warning and collision windows agree, including short boss approaches',()=>{
  const field = new HazardField(new T.Scene());
  const noop=()=>{}, sound={hazard:noop};
  for (let wave=1;wave<=FINAL_WAVE;wave++) {
    field.clear();
    const waveSpec=WAVES[wave], finish=waveSpec.bossAt ?? waveSpec.length;
    const chunks=Array.from({length:14},(_,n)=>{
      const virtualZ=-300*n;
      const portal=spanAt(wave,n);
      return {position:{z:virtualZ+(waveSpec.boss?142:32)},userData:{virtualZ,portal}};
    });
    const game={wave,waveSpec,player:{x:0,y:20},terrain:{chunks,_scrollStep:CRUISE/15},
      particles:{ring:noop,emit:noop,splash:noop,fireball:noop,smoke:noop}};
    const seen=new Set(), hits=new Set();
    for(let frame=1;frame<=(finish+2)*15;frame++){
      game.waveTimer=frame/15;
      for(const c of chunks)c.position.z+=game.terrain._scrollStep;
      field.update(game,sound,CRUISE,1/15);
      const s=field.shower;
      if(s.event && s.elapsed===0){
        assert.equal(field.warning,s);
        assert(field.imminent);
        assert(!seen.has(s.event));
        seen.add(s.event);
      }
      if(s.contact(0,20,PLAYER_Z,0,20,PLAYER_Z)) {
        assert.equal(field.warning,s);
        hits.add(s.event);
      }
      if(game.waveTimer>=finish && (!waveSpec.boss || !field.imminent))break;
    }
    assert.equal(seen.size,encounters.filter(e=>e.wave===wave).length,'Wave '+wave);
    assert.deepEqual(hits,seen);
  }
});

test('The actual throttle model clears every shower with Boost or Brake after a reaction delay',()=>{
  const field = new HazardField(new T.Scene());
  const shower = field.shower;
  for (const {wave,n,plan} of encounters) for (const fps of [30,60,120]) {
    const dt=1/fps;
    for (const input of ['cruise','boosting','braking','steer']) {
      const p={x:6,y:36,meter:100};
      resetDrive(p);
      let hit=false;
      shower.show(plan,plan.lead-CRUISE*dt,p);
      while(shower.event && shower.elapsed<4) {
        const active=shower.elapsed>=.4 && shower.elapsed<1.05;
        const x=p.x,z=PLAYER_Z+p.zShift;
        advanceDrive(p,{[input]:active},dt);
        p.zShift+=(-(p.speedFactor-1)*6-p.zShift)*(1-Math.exp(-5.5*dt));
        if(input==='steer' && active)p.x+=60*dt;
        shower.advance(dt,CRUISE*p.speedFactor*dt);
        hit ||= shower.contact(x,p.y,z,p.x,p.y,PLAYER_Z+p.zShift);
      }
      assert.equal(hit,input==='cruise',[wave,n,fps,input].join(' / '));
      assert.equal(shower.root.visible,false);
    }
  }
});

test('A shower locks once, sweeps the displayed stones and cannot hit a pilot twice or survive a restart',()=>{
  const field=new HazardField(new T.Scene()), s=field.shower, hits=[], signals=[];
  const chunk={position:{z:89},userData:{virtualZ:0}};
  const p={x:0,y:24,zShift:0,radius:2.3};
  const wing={x:0,y:24,z:-20,previous:{x:0,y:24,z:-20},hidden:0,takeDamage(n){hits.push(n);return true;}};
  const g={wave:1,waveSpec:WAVES[1],waveTimer:0,player:p,hp:100,_startX:0,_startY:24,_startZ:-20,
    wingmates:{list:[wing]},terrain:{chunks:[chunk],_scrollStep:1},particles:{impact(){}},
    damagePlayer(n,kind){assert.equal(kind,'shower');this.hp-=n;},hud:{callout(){}}};
  const sound={hazard:(kind,burst)=>signals.push([kind,burst])};
  for(let i=0;i<160;i++){
    chunk.position.z++;
    field.update(g,sound,CRUISE,1/CRUISE);
    if(i===4) {
      assert.equal(field.warning,s);
      assert(field.imminent);
      assert.notEqual(field.evade(0,-20,1,0),0);
      assert.equal(field.evade(0,-20,1,0,true),0);
      const before=s.stones[0].core.position.clone();
      p.x=80;
      s.advance(0,0);
      assert(before.equals(s.stones[0].core.position));
      p.x=0;
    }
    field.collide(g);
    field.collide(g);
  }
  assert.deepEqual(signals,[['meteor',false],['meteor',true]]);
  assert.equal(g.hp,94);
  assert.deepEqual(hits,[4]);
  field.clear();
  assert.equal(field.warning,null);
  assert.equal(s.event,null);
  chunk.position.z=94;
  field.update(g,sound,CRUISE,1/CRUISE);
  assert(s.event && !s.struck);
  assert.equal(s.elapsed,0);
  for(const rock of s.stones)assert(rock.previous.equals(rock.core.position));
  s.advance(s.duration+.15,s.ahead+8);
  for(const rock of s.stones) {
    const x=rock.cue.position.x;
    assert(s.contact(x,24,-20,x,24,-20));
  }
  assert(!s.contact(90,24,-20,90,24,-20));
  field.clear();
  assert(!s.contact(0,24,-20,0,24,-20));
});
