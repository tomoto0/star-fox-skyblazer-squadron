import { meadow, cataract } from '../../src/world/ecology.mjs';
import { CRUISE, BOOST, BRAKE } from '../../src/game/drive.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {Box3,Group,Scene,Vector3} from 'three';
import {WAVES,FINAL_WAVE} from '../../src/game/waves.js';
import {WAVE_ZONE} from '../../src/world/palettes.js';
import {makeCourse,courseContact} from '../../src/world/course.mjs';
import {hazardPlan,hazardPose,hazardContact,hazardDirection,clearRailWindow} from '../../src/world/hazardPath.mjs';
import {HazardField} from '../../src/world/hazards.mjs';
import {vistaMaterial,frontierFloor,buildFrontier,distantLandmarks,Landscape} from '../../src/world/frontier.mjs';
import {combatPlates,kestrel,scarab,nautilus,zenithArk} from '../../src/refit/frontierFleet.mjs';
import {makeVolley} from '../../src/entities/volley.mjs';

test('the five frontier zones follow Corona Engine and have matching music and a final save image',async()=>{
  assert.equal(FINAL_WAVE,26);
  assert.equal(new Set(WAVES.slice(1).map(w=>w.zone.id)).size,10);
  assert.equal(WAVES[21].boss,'CoronaEngine');
  assert.deepEqual(WAVES.slice(22).map(s=>s.boss),[null,null,null,null,'ZenithArk']);
  for(let wave=22;wave<=26;wave++){
    const {zone,events,length}=WAVES[wave];
    assert.equal(zone,WAVE_ZONE[wave]);
    assert(zone.frontier);
    assert(events.every((e,i)=>e.t<length&&(!i||e.t>=events[i-1].t)));
    assert(events.some(e=>e.kind==='form' && ['kestrel','scarab','nautilus'].includes(e.args[0])));
    assert.equal(zone.music,wave<24?'canopy':'umbra');
    assert((await stat(new URL('../../assets/audio/music/'+zone.music+'.mp3',import.meta.url))).size>200000);
  }
  assert((await stat(new URL('../../assets/concept/zone_'+WAVES[26].zone.id+'.jpg',import.meta.url))).size>2000);
});

test('a clear lane remains between paired hazards and all terrain entrances',()=>{
  for(let w=1;w<=26;w++)for(let n=0;n<40;n++) {
    const plan=hazardPlan(w,n);
    if(n%2||w<=3||(w===26&&n!==2))assert.equal(plan.length,0);
    if(plan.length===2){
      assert(plan[0].s+90<plan[1].s);
      assert(plan.every(a=>Math.abs(a.x)>a.radius+15));
    }
    for(const a of plan) {
      assert(a.s>=100 && a.s<=226);
      const p=hazardPose(a,0,{});
      assert.equal(p.x,a.x);
      assert.equal(p.y,a.y);
      assert.equal(p.z,-20);
      assert.equal(p.r,a.radius);
    }
  }
  for(const wave of [25,26]){
    const c=makeCourse(wave,0,wave===26);
    const f=c.checks.find(key=>key.y-key.h>20);
    assert(f);
    assert.equal(courseContact(c,f.s,f.x,4,2.3,{}),false,'no invisible pillar');
    assert.equal(courseContact(c,f.s,f.x,f.y-f.h-2,2.3,{}),true,'rim stops the ship');
  }
});

test('the sweep detects a direct hit at each speed, but permits side and high passes',()=>{
  for(const wave of [22,23,24,25]) {
    const [a]=hazardPlan(wave,0);
    const y=a.shape.jet ? 39:a.y;
    for(const speed of [CRUISE*BRAKE,46,CRUISE*BOOST])for(const fps of [20,30,60,120]) {
      let hit=false;
      const step=speed/fps;
      for(let d=35;d> -38;d-=step){
        const cross=(x,y)=>hazardContact(a,d,d-step,x,y,-20,x,y,-20);
        if(cross(0,y))hit=true;
        assert(!cross(66,y));
        assert(!cross(0,106));
      }
      assert(hit);
    }
    // Both endpoint samples miss the core. A sweep through it must hit.
    assert(hazardContact(a,4,-4,-37,y,-20,37,y,-20));
    assert(!hazardContact(a,4,-4,-37,110,-20,37,110,-20));
    if(a.shape.jet) {
      assert(!hazardContact(a,1,-1,0,a.y+2.4,-20,0,a.y+2.4,-20));
      assert(hazardContact(a,1,-1,0,a.y+2.2,-20,0,a.y+2.2,-20));
      assert(!hazardContact(a,140,138,0,15,-160,0,15,-158));
    }
  }
});

test('rail lances leave a reaction window at hazard crossings and cannot fire from behind',()=>{
  assert(!clearRailWindow([],-21,6,46,192));
  assert(!clearRailWindow([],48,0,46,192));
  assert(clearRailWindow([],118,0,46,192));
  const [event]=hazardPlan(22,0);
  for(const scroll of [CRUISE*BRAKE,46,CRUISE*BOOST]){
    const depth=145, side=74;
    const eta=depth/(.35*scroll+192*depth/Math.hypot(depth,side));
    assert(!clearRailWindow([{event,ahead:eta*scroll}],depth,side,scroll,192));
    assert(clearRailWindow([{event,ahead:eta*scroll+62}],depth,side,scroll,192));
  }
});

test('pool reuse, warning, impact and damage are independent per pilot and per wave',()=>{
  const field=new HazardField(new Scene());
  const chunk=new Group();
  chunk.userData.virtualZ=0;
  const noop=()=>{};
  for(const wave of [22,23,24,25,22]){
    field.clear();
    const [a]=hazardPlan(wave,0);
    chunk.position.z=32;
    const hits=[],sounds=[];
    let guided=0;
    const ally={x:0,y:39,z:-20,previous:new Vector3(0,39,-20),hidden:0,
      takeDamage(d,g,kind){hits.push([kind,d]);return true;}};
    const game={wave,waveTimer:0,player:{x:0,y:39},_startX:0,_startY:39,hp:100,
      damagePlayer(d,k){hits.push([k,d]);this.hp-=d;},
      wingmates:{list:[ally,{...ally,hidden:1}]},terrain:{chunks:[chunk],_scrollStep:0},
      hud:{callout:noop},particles:{impact:noop,splash:noop,fireball:noop,emit:noop,ring:noop,smoke:noop}};
    const sound={hazard:(k,emit)=>sounds.push([k,emit])};
    for(let frame=0;frame<121;frame++){
      field.update(game,sound);
      const slot=field.slots[0];
      if(frame===0)assert.equal(slot.event.kind,a.kind);
      if(field.warning){
        assert.equal(field.warning.event.kind,a.kind);
        assert.notEqual(hazardDirection(a,0,39),'◎');
        assert.equal(hazardDirection(a,65,39),'◎');
        guided++;
      }
      if(frame===67){
        assert.equal(slot.ahead,40);
        assert.equal(slot.stream.visible,a.shape.jet);
        assert.equal(slot.boulder.visible,!a.shape.jet);
        assert.equal(slot.chips.visible,!a.shape.jet);
        assert.equal(slot.tail.visible,a.kind==='meteor');
        assert(field.evade(-9,-20,1,50)<-a.radius);
      }
      field.collide(game);
      field.collide(game);
      game.waveTimer+=1/30;
      chunk.position.z+=2;
      game.terrain._scrollStep=2;
    }
    assert.equal(guided,87);
    assert.equal(field.warning,null);
    assert.deepEqual(sounds,[[a.kind,false],[a.kind,true]]);
    assert.deepEqual(hits,[[a.kind,a.shape.damage],[a.kind,Math.ceil(.52*a.shape.damage)]]);
    assert.equal(game.hp,100-a.shape.damage);
    assert(!field.slots.some(s=>s.root.visible));
  }
});

test('new terrain meshes are finite, deterministic and outside the central flight lane',()=>{
  const clock={value:0}, vista=vistaMaterial(clock);
  for(let wave=22;wave<=26;wave++) {
    const zone=WAVES[wave].zone;
    const floor=wave<25?frontierFloor(zone,clock):null;
    const sample=()=>{
      const root=new Group(),colliders=[];
      buildFrontier(root,zone,4,wave,(...shape)=>colliders.push(shape),vista,floor);
      assert.equal(root.children.length,wave<25?2:1);
      const g=root.children.at(-1).geometry;
      const pos=g.attributes.position;
      const expected=wave===22?[0,1,2,6,9,13,14]:wave===23?[0,15]:wave===24?[0,3,4,8,16]:[5,17];
      assert.deepEqual(new Set(g.attributes.kind.array),new Set(expected));
      // Cooled lava rides the flow. At the peak of its animated bob the
      // crust must still clear the lowest legal flight altitude.
      if(wave===24)for(let i=0;i<pos.count;i++){
        if(g.attributes.kind.getX(i)===8)assert(pos.getY(i)+.13<1.5);
      }
      assert(pos.count>10000);
      for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
      assert(g.index.array.every(i=>i<pos.count));
      for(const [x,y,z,r,h,d] of colliders)assert(Number.isFinite(x+y+z+r+h+d)&&Math.abs(x)-r>85&&r*h*d>0);
      assert.equal(colliders.length===0,wave===26);
      root.children.forEach(m=>m.geometry.dispose());
      return {points:pos.count,colliders};
    };
    assert.deepEqual(sample(),sample());
    floor?.dispose();
  }
  vista.dispose();
});

test('articulated hulls share immutable buffers, have distinct silhouettes and animate independently',()=>{
  const sizes=new Set();
  for(const build of [kestrel,scarab,nautilus,zenithArk]){
    const rig=build(),o=rig.body??rig,copy=build();
    assert.equal(o.children[0].geometry,(copy.body??copy).children[0].geometry);
    const size=new Box3().setFromObject(o).getSize(new Vector3());
    sizes.add(size.toArray().map(Math.round).join('/'));
    let calls=0,faces=0;
    const pose=()=>{o.updateMatrixWorld();return o.children.map(c=>c.matrixWorld.toArray())};
    const initial=pose();
    if(rig.animate)rig.animate(1,.75,.9);
    else rig.userData.articulate(1,.85);
    assert.notDeepEqual(pose(),initial);
    o.traverse(m=>{
      if(!m.isMesh)return;
      assert(m.geometry.userData.shared && m.material.userData.shared);
      for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite));
      calls++;faces+=m.geometry.attributes.position.count/3;
    });
    assert(calls<=10 && faces>12000 && faces<42000);
  }
  assert.equal(sizes.size,4);
  for(const role of ['agile','tech','heavy']){
    const plates=combatPlates('test'+role,role,0xffc155,18);
    assert.equal(plates.children.length,2);
    assert(new Box3().setFromObject(plates).getSize(new Vector3()).x>10);
  }
});

test('Penumbra preserves a diagonal exit through all three phases',()=>{
  for(let phase=1;phase<=3;phase++)for(let side=0;side<2;side++){
    const volley=makeVolley(26,phase,side);
    assert.equal(volley.length,16+phase*2);
    for(const x of [-25,25])for(const y of [-25,25])assert(volley.every(s=>Math.hypot(s.x-x,s.y-y)>=24));
  }
});

test('meadows, branches and cascades batch together with rooted plants and immersed toes',()=>{
  const root=new Group(), material=vistaMaterial({value:0});
  const g=new Landscape(439);
  meadow(g,g.detail,171,90,-43,21,4,5);
  cataract(g,g.detail,162,90,-43,1,24,41);
  g.finish(root,material);
  assert.equal(root.children.length,1);
  const [mesh]=root.children;
  assert(mesh.userData.noCollide);
  const {position,kind}=mesh.geometry.attributes;
  assert.deepEqual(new Set(kind.array),new Set([0,1,2,6,13,14]));
  let waterLow=Infinity, waterHigh=-Infinity;
  for(let i=0;i<kind.count;i++) {
    assert(position.getX(i)>85);
    if(kind.getX(i)===2) {
      waterLow=Math.min(waterLow,position.getY(i));
      waterHigh=Math.max(waterHigh,position.getY(i));
    }
  }
  assert(waterLow<0 && waterHigh===90);
  assert(mesh.geometry.index.array.every(i=>i<position.count));
  mesh.geometry.dispose();
  material.dispose();
});

test('volcano channels follow the cone, outside the route and repeat on reload',()=>{
  const mat=vistaMaterial({value:0});
  for(const w of [7,8,9,13,14,24]) {
    const zone=WAVES[w].zone;
    const generate=()=>{
      const group=new Group();
      if(w===24)buildFrontier(group,zone,1,w,()=>{},mat,mat);
      else distantLandmarks(group,zone,1,w,mat);
      const geo=group.children.at(-1).geometry;
      const {position,kind}=geo.attributes;
      const types=new Set(kind.array);
      assert(types.has(7) && types.has(3),'missing crater or flow in wave '+w);
      for(const a of Object.values(geo.attributes))assert(a.array.every(Number.isFinite));
      assert(geo.index.array.every(i=>i<position.count));
      for(let i=0;i<kind.count;i++)if(kind.getX(i)===3 || kind.getX(i)===7)
        assert(Math.abs(position.getX(i))>80);
      group.children.forEach(part=>part.geometry.dispose());
      return position.array;
    };
    assert.deepEqual(generate(),generate());
  }
  mat.dispose();
});
