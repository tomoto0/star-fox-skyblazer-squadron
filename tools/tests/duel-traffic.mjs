import test from 'node:test';
import assert from 'node:assert/strict';
import {atoll} from '../../src/duel/arenas.mjs';
import {paidArena} from '../../server/arenas.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';

// Compare the actual schedulers and pilots, not injected warnings or fixed AI orders.
for(const map of [atoll(),...['cascade','ember','drift'].map(paidArena)]){
  test(`${map.id}: traffic shares the clock, leaves attack windows and alternates patterns`,()=>{
    let totalDodges=0,totalLances=0;
    for(const level of [0,1,2]){
      const events=[],shots=[],contacts=new Set();
      const m=new DuelMatch(map,'skyblazer',level,(kind,s,b)=>{
        if(['lane','flyover','shower'].includes(kind)){
          assert.equal(m.lance.active,false);
          if(events.length)assert.ok(m.time>events.at(-1).time+4);
          events.push({kind,time:m.time});
        }
        if(s===m.ace&&['fire','discharge','windup'].includes(kind)){
          assert.ok(!m.ai.order.holdFire&&m.time>=m.ai.resetUntil);
          if(kind==='discharge')totalLances++;
          if(kind!=='windup')shots.push(m.time);
        }
        if(['monster','meteor','contact'].includes(kind)){
          const key=events.length+':'+s.side;
          assert.ok(!contacts.has(key),'one contact per ship per event');contacts.add(key);
        }
      });
      let tail=0,longest=0;
      const v=m.pilot.pos.clone();
      for(let i=0;i<46*90&&!m.result;i++){
        m.step(1/90,{});
        assert.ok(!m.hazards.active||!m.encounters.active,'exclusive patterns');
        const {ace:e,pilot:p,ai}=m,d=v.subVectors(e.pos,p.pos).length();
        const behind=m.sight&&d<364&&v.dot(e.forward)<-.8*d&&v.dot(p.forward)<-.707*d;
        tail=behind?tail+1/90:0;longest=Math.max(tail,longest);
        if(ai.mode==='dodge'||ai.mode==='sidestep')totalDodges++;
        if(m.time<ai.resetUntil)assert.ok(ai.order.holdFire&&!m.lance.active&&!e.lock);
      }
      assert.ok(longest<[3,3.5,4.3][level],`tail: ${level} / ${longest}`);
      assert.ok(shots[0]<6&&shots.some(t=>t>10),'re-engagement with traffic');
      assert.deepEqual(events.slice(0,2).map(e=>e.kind),['lane','lane']);
      assert.ok(contacts.has('1:1')&&contacts.has('2:1'),'flying straight crosses both warnings');
      if(level<2)assert.deepEqual(new Set(events.slice(2,4).map(e=>e.kind)),new Set(['flyover','shower']));
      assert.equal(m.ace.crashes,0);
    }
    assert.ok(totalLances>0,'Lance still fires between events');
    assert.ok(totalDodges>0,'AI responds to real warnings');
  });
}
