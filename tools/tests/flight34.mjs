import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {WAVES,FINAL_WAVE} from '../../src/game/waves.js';
import {BRAKE,BOOST,CRUISE} from '../../src/game/drive.mjs';
import {sectionType,makeCourse} from '../../src/world/course.mjs';
import {crossing,crossingLane,crossingPose,crossesSphere,wildDirection} from '../../src/world/migration.mjs';
import {Visitor,animalGeometry} from '../../src/world/wildlife.mjs';
import {HazardField} from '../../src/world/hazards.mjs';
import {Currents} from '../../src/world/currents.js';
import {tree,scatter} from '../../src/world/ecology.mjs';
import {Landscape} from '../../src/world/frontier.mjs';
import {DamageEffects} from '../../src/refit/damageEffects.mjs';
import {collapseCuts,DamageAudio} from '../../src/core/damageAudio.mjs';
import {buildGame} from '../../server/bundles.mjs';
import {frontier} from '../../src/refit/wildlifeData.mjs';

const noop=()=>{};
const all=[];
for(let w=1;w<=FINAL_WAVE;w++){
  for(let n=0;n<13;n++){
    const a=crossing(w,n);
    if(a)all.push({w,n,a});
  }
}

test('All 26 routes have open crossings with recovery room before gates and boss entry',()=>{
  assert.equal(all.length,43);
  assert.equal(new Set(all.map(v=>v.a.kind)).size,5);
  for(let w=1;w<=FINAL_WAVE;w++){
    const spec=WAVES[w],visits=all.filter(v=>v.w===w);
    assert.equal(visits.length,spec.boss?1:2);
    for(const {n,a} of visits){
      assert.equal(sectionType(n,!!spec.boss),'scenery');
      assert(a.shape.wild&&a.shape.damage>=8&&a.shape.damage<=14);
      const d=300*n+a.s-20-(spec.boss?142:32);
      assert(d/CRUISE<(spec.bossAt??spec.length));
      if(!spec.boss && n%3===w%3 && w<17){
        const near=crossing(w,n,{z:-225});
        assert(225-near.s>=90);
        if(sectionType(n-1,false)==='course'){
          const exit=makeCourse(w,Math.floor((n-1)/3)).last+6;
          assert((300-exit+near.s)/(CRUISE*BOOST)>1.4);
        }
      }
    }
  }
});

test('Only the full bundle contains later flight plans and their unique meshes',async()=>{
  for(const full of [false,true]){
    const s=await buildGame(full);
    for(const v of ['VOID EYE','FROSTVEIL',...Object.values(frontier)])assert.equal(s.includes(v),full);
    assert(s.includes('CRESTWING'));
  }
});

test('Shared wildlife has finite positions, normals and both travelling morph modes',()=>{
  for(const kind of new Set(['Tern',...all.map(v=>v.a.kind)])){
    const g=animalGeometry(kind);
    assert.equal(animalGeometry(kind),g);
    assert(g.index.count>=(kind==='Tern'?900:6000)*3);
    for(const key of ['position','normal']){
      const morph=g.morphAttributes[key]??[];
      assert.equal(morph.length,kind==='Tern'?0:2);
      for(const buffer of [g.attributes[key],...morph]){
        assert.equal(buffer.count,g.attributes.position.count);
        assert(buffer.array.every(Number.isFinite));
      }
    }
  }
});

test('Swept contacts follow animated bodies through every crossing at brake, cruise and boost',()=>{
  const rig=new Visitor(new T.Group()),pose={};
  for(const {a,w} of all){
    const {x,y}=a;
    for(const [speed,fps] of [[BRAKE,60],[1,120],[BOOST,20]]){
      rig.show(a);
      let hit=false;
      const dt=1/fps,step=speed*CRUISE*dt;
      const safe=x>0?-62:62;
      assert.equal(wildDirection(a,safe,y),'◎');
      assert.notEqual(wildDirection(a,x,y),'◎');
      for(let d=51,t=w*.413;d>=-43;d-=step,t+=dt){
        rig.animate(a,crossingPose(a,d,pose),t);
        hit ||= rig.contact(x,y,-20,x,y,-20);
        assert(!rig.contact(safe,y,-20,safe,y,-20),a.kind);
      }
      assert(hit,'missed '+a.kind+' in wave '+w);
      rig.hide();
      assert(!rig.contact(x,y,-20,x,y,-20));
    }
  }
  assert(crossesSphere({x:0,y:0,z:-40},{x:0,y:0,z:0},-8,0,-20,8,0,-20,1));
  assert(!crossesSphere({x:0,y:0,z:-40},{x:0,y:0,z:0},-8,2,-20,8,2,-20,1));
});

test('The HUD never marks an occupied wingtip, tail or tendril as clear',()=>{
  const rig=new Visitor(new T.Group()),pose={};
  for(const {a} of all){
    rig.show(a);
    for(let j=0;j<8;j++)for(let d=40;d>=-42;d-=2){
      rig.animate(a,crossingPose(a,d,pose),.261*j-d/CRUISE);
      for(const {now:p,r} of rig.active.samples){
        const reach=(2.3+r*rig.scale)**2-(p.z+20)**2;
        if(reach<=0)continue;
        const edge=Math.sqrt(reach);
        for(const s of [-edge,edge]){
          assert.notEqual(wildDirection(a,p.x+s,p.y),'◎',a.kind);
          assert.notEqual(wildDirection(a,p.x,p.y+s),'◎',a.kind);
        }
      }
    }
  }
});

test('Both ends of a nearby ring chain lead around the creature',()=>{
  for(const {a} of all){
    const lane=crossingLane(a,a.x,a.y);
    assert(lane.y>=8&&lane.y<114&&Math.abs(lane.x)<87);
    for(const dx of [-8,0,8])for(const dy of [-4,0,4]){
      assert.equal(wildDirection(a,lane.x+dx,lane.y+dy),'◎');
    }
    assert.equal(crossingLane(a,0,111),null);
  }
  const fish=crossing(1,2);
  const lane=crossingLane(fish,0,12);
  assert(lane.x>fish.x&&lane.y===12);
});

test('Once per pilot, no stale sweeps after restart, and no wing hit after a lethal collision',()=>{
  const f=new HazardField(new T.Scene());
  const a=crossing(1,2),{x,y}=a;
  const wing={x,y,z:-20,previous:{x,y,z:-20},hidden:0,takeDamage(d){wingHits.push(d);return true;}};
  const chunk={userData:{virtualZ:-600},position:{z:a.s-20-195}};
  const game={wave:1,player:{x,y},_startX:x,_startY:y,wingmates:{list:[wing]},waveTimer:0,hp:100,
    particles:{impact:noop,ring:noop,splash:noop,emit:noop},hud:{callout:noop},
    terrain:{chunks:[chunk],_scrollStep:3},damagePlayer(d){this.hp-=d;if(this.hp<=0)f.clear();}};
  const sound={hazard:(...v)=>signals.push(v)},wingHits=[],signals=[];
  for(const hp of [100,100,6]){
    f.clear();
    game.hp=hp;
    chunk.position.z=a.s-20-195;
    for(let i=0;i<84;i++){
      game.waveTimer+=1/30;chunk.position.z+=3;
      f.update(game,sound,90);
      if(i===35){
        assert.equal(f.evade(x,-20,1,x,true),x);
        assert.notEqual(f.evade(x,-20,1,x,false),x);
      }
      f.collide(game);
      if(game.hp<=0)break;
    }
    assert.equal(game.hp,hp-a.shape.damage);
  }
  assert.deepEqual(wingHits,[5,5]);
  assert.deepEqual(signals.map(v=>v[1]),[false,true,false,true,false,true]);
  assert(f.slots.every(s=>!s.event&&!s.visitor.active));
});

test('Terns bank in one instanced flock and rooted trees bend progressively at both detail levels',()=>{
  const birds=new Currents(new T.Scene());
  birds.reset('sea',1);birds.update(1/60,46,1);
  const before=birds.flock.instanceMatrix.array.slice();
  assert.equal(birds.flock.count,24);
  birds.detail(false);birds.update(1/60,46,1.1);
  assert.equal(birds.flock.count,8);
  assert.notDeepEqual(birds.flock.instanceMatrix.array,before);
  birds.reset('belt',25);
  assert.equal(birds.flock.visible,false);
  for(const w of [6,22]){
    const land=new Landscape(w),group=new T.Group();
    tree(land,scatter(10),2,7,-15,18,w);
    land.finish(group,new T.MeshBasicMaterial());
    const {bend,position}=group.children[0].geometry.attributes;
    assert(bend.normalized&&bend.count===position.count);
    let roots=0,tips=0;
    for(let i=0;i<position.count;i++){
      assert.equal(bend.getY(i),bend.getY(0));
      if(position.getY(i)<7.25){
        roots++;assert.equal(bend.getX(i),0);
      }
      if(position.getY(i)>24){
        tips++;assert(bend.getX(i)>.3);
      }
    }
    assert(roots>0&&tips>0);
  }
});

test('Pooled warnings remove the jet and mist when reassigned to a breaching animal',()=>{
  const f=new HazardField(new T.Scene()),slot=f.slots[0];
  const chunk={position:{z:154-20-145},userData:{virtualZ:-600}};
  const game={wave:4,player:{x:0},waveTimer:1,terrain:{chunks:[chunk],_scrollStep:0},particles:{}};
  f.update(game,{hazard:noop});
  assert.equal(slot.event.kind,'geyser');
  slot.draw(54,1.5);
  assert(slot.stream.visible&&slot.crown.visible&&slot.drops.visible);
  assert(slot.crown.children[1].isInstancedMesh);
  slot.hide();slot.show(crossing(7,4));slot.draw(54,2);
  assert(!slot.crown.visible&&!slot.stream.visible&&!slot.tail.visible);
  assert(slot.drops.visible&&slot.u.hot.value===1);
  slot.hide();slot.show(crossing(1,2));slot.draw(54,2);
  assert(slot.drops.visible&&slot.u.hot.value===0);
  slot.hide();slot.show(crossing(4,4));slot.draw(54,2);
  assert(!slot.drops.visible);
});

test('Every boss has one timed reactor rupture, a salvo on either side and one release at both budgets',()=>{
  for(const [wave,spec] of WAVES.entries()){
    if(!spec?.boss)continue;
    for(const budgetScale of [.55,1]){
      const queue=[],charges=[],sounds=[],rings=[],released=[];
      let t=0;
      const fx={budgetScale,_after:(at,fire)=>queue.push({at,fire}),ring:(x,y,z,o)=>rings.push(o),
        flash:noop,ejecta:{launch:noop},combustion:{ignite:(x,y,z,r)=>charges.push({t,x,r})}};
      const game={wave,particles:fx,player:{x:3},zone:spec.zone,shake:0,_flashLight:noop,debris:{burst:noop}};
      const p=new T.Vector3(10,21,-126);
      const boss={bodyRadius:38,pos:()=>p,weakpoints:[-13,19,22,8,1].map(x=>({worldPos:v=>v.set(x,25,-124)}))};
      new DamageEffects(game,{detonate:k=>sounds.push(k)},-20).collapse(boss,()=>released.push(t));
      p.x=300;boss.weakpoints=[];
      for(const {at,fire} of queue.sort((a,b)=>a.at-b.at)){t=at;fire();}
      assert.deepEqual(released,[1.44]);
      assert.equal(sounds.filter(k=>k==='reactor').length,1);
      assert(sounds.includes('fuel')&&sounds.includes('fracture'));
      assert.equal(charges.filter(c=>c.r>46).length,1);
      assert.equal(charges.find(c=>c.r>46).x,10);
      assert(charges.filter(c=>c.t<1.44).length>=8&&charges.filter(c=>c.t>1.44).length>=3);
      assert(t<3.05&&Number.isFinite(game.shake));
      assert.equal(rings.length,2);
      assert(rings[0].horizontal&&rings[0].radius>144&&rings[1].shell);
    }
  }
});

test('Audio clips contain PCM signal, respect mute, and fall back while the bank loads',async()=>{
  const wav=await readFile(new URL('../../assets/audio/flight/collapse-34.wav',import.meta.url));
  const rate=wav.readUInt32LE(24),data=wav.indexOf('data')+8;
  assert.equal(wav.readUInt16LE(22),1);
  assert.equal(wav.readUInt16LE(34),16);
  let end=0;
  for(const [offset,duration] of Object.values(collapseCuts)){
    const start=data+2*Math.round(offset*rate/1000);
    assert(start>=end);
    end=start+2*Math.round(duration*rate/1000);
    assert(end<=wav.length);
    let peak=0;
    for(let j=start;j<end;j+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(j)));
    assert(peak>1200);
  }
  const calls=[];
  const a=new DamageAudio({ctx:{currentTime:0},enabled:false,_playSample:k=>calls.push(k),_osc:noop});
  a.detonate('reactor',{pitch:1},0,-120,0);
  assert(!calls.length);
  a.engine.enabled=true;
  a.detonate('reactor',{pitch:1},0,-120,0);
  assert.deepEqual(calls,['explosionBig']);
});
