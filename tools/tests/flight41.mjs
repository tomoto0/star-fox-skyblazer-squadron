import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ArcVolley, clearArrival, solveArc } from '../../src/entities/arcVolley.mjs';
import { BOOST, BRAKE, CRUISE } from '../../src/game/drive.mjs';
import { WingSweep } from '../../src/game/contact.mjs';
import { DRIFT, SUPPORT_SPEED, advanceArc, supportLane } from '../../src/game/ordnance.mjs';
import { chooseBreak, leadContact } from '../../src/game/support.mjs';
import { bevel, courseContact, courseSlice, makeCourse } from '../../src/world/course.mjs';
import { facility } from '../../src/world/airfield.mjs';
import { dockHoist, heatExchanger } from '../../src/world/utilityWorks.mjs';
import { plantClock } from '../../src/refit/alloy.mjs';
import { Landscape } from '../../src/world/frontier.mjs';
import { breakers, trailingPlants, squall, lavaFountain, meteorTrains } from '../../src/world/flow.mjs';

const v=(x,y,z)=>new T.Vector3(x,y,z);

test('A glancing outer bevel hit clears along the normal on both sides of each tunnel',()=>{
  let contacts=0;
  for (let wave=1;wave<=26;wave++) {
    const course=makeCourse(wave);
    for (const section of course.sections) {
      if (section.open) continue;
      const s=(section.a+section.b)/2;
      const f=courseSlice(section,s,{});
      for(const pad of [0,1.15,2.3]) for(const side of [-1,1]){
        const w=f.w+f.edge, h=f.h+f.edge;
        const cut=.5*bevel(w,h);
        const x=f.x+side*(w-cut+pad/Math.SQRT2-.16);
        const y=f.y+h-cut+pad/Math.SQRT2-.16;
        const out={};
        assert(courseContact(course,s,x,y,pad,out));
        assert(Math.abs((out.x-x)*side-.16)<1e-6,course.name);
        assert(Math.abs(out.y-y-.16)<1e-6,course.name);
        assert(!courseContact(course,s,out.x+side*.01,out.y+.01,pad,{}));
        contacts++;
      }
    }
  }
  assert(contacts>100);
});

test('A fast wing crossing sparks once without a false collision on exit, or a fuselage snap',()=>{
  const tipL=new T.Object3D(),tipR=new T.Object3D();
  tipL.position.set(-10,22,-20); tipR.position.set(10,22,-20);
  const sweep=new WingSweep({tipL,tipR}),pilot={x:0,y:22,vx:14};
  sweep.start(.05);
  tipR.position.y=25;
  sweep.end();
  sweep.test(10,23.5,-18,.18,1.2,4,true);
  sweep.test(10,23.5,-18.3,.18,1.2,4,false);
  assert(sweep.react(pilot));
  assert(sweep.metal);
  assert.equal(sweep.react(pilot),false);
  assert.deepEqual(pilot,{x:0,y:22,vx:14});
  for(const gap of [.05,.65]){
    sweep.start(gap);sweep.end();
    sweep.test(10,25,-17.7,1,1,2.3,true);
    assert(!sweep.react(pilot));
  }
  sweep.start(.1);
  tipR.position.x=11.85;
  sweep.end();
  sweep.test(12,25,-20,.38,1,0,false);
  assert(sweep.react(pilot));
  assert(pilot.vx<14 && pilot.vx>0);
});

test('Both locked patterns meet the warning plane at brake, cruise and boost',()=>{
  for(const ground of [true,false]) for(const drive of [BRAKE,1,BOOST]) {
    const drift=CRUISE*drive*DRIFT;
    const source=v(-46,ground?8:43,-169),lock=v(18,34,-20);
    for(const lane of [-1,0,1])for(const rate of [20,60,120]){
      const at=source.clone(),vel=v(),forces={};
      const duration=solveArc(source,lock,ground,lane,drift,vel,forces);
      const expected=lock.clone().add(ground?v(lane*15,0,0):v(0,lane*13,0));
      for (let t=0;t<duration;t+=1/rate) {
        const dt=Math.min(1/rate,duration-t);
        advanceArc(at,vel,forces.curveX,forces.gravity,dt);
        at.z+=drift*dt;
      }
      assert(at.distanceTo(expected)<1e-6);
    }
  }
});

test('Warnings neither stack nor home, and cancel when a shooter, line of sight or reaction window is lost',()=>{
  for(const cause of ['killed','covered','too close','fork','wave change','released']){
    const arc=new ArcVolley(new T.Scene());
    const e={mesh:new T.Object3D(),ground:false,alive:true};
    const pilot=v(3,27,-20), shots=[];
    let blocked=false;
    const game={terrain:{traceCourse(){return blocked;}},particles:{weaponTelegraph(){}}};
    const proj={fireEnemy(...args){shots.push(args);return true;}};
    e.mesh.position.set(17,36,-188);
    assert(!arc.begin(e,pilot,5,true,game));
    assert(!arc.begin(e,pilot,6,false,game));
    assert(arc.begin(e,pilot,6,true,game));
    assert(!arc.begin(e,pilot,6,true,game));
    arc.update(.34,true,16,game,proj);
    assert.equal(shots.length,0);
    assert(arc.sight.visible);
    assert(arc.sight.geometry.attributes.position.array.every(Number.isFinite));
    pilot.x=84;
    assert.equal(arc.lock.x,3);
    if(cause==='killed')e.dying=true;
    if(cause==='covered')blocked=true;
    if(cause==='too close')e.mesh.position.z=-82;
    if(cause==='wave change')arc.clear();
    arc.update(.23,cause!=='fork',16,game,proj);
    assert.equal(shots.length,cause==='released'?3:0,cause);
    assert(!arc.sight.visible && !arc.owner);
  }
});

test('Follow-up fire reacquires a crossing target and respects scrolling steel and rock cover',()=>{
  const from=v(0,20,-40), aim=v();
  const e={alive:true,mesh:{position:v(0,20,-124)},previous:v(-1,20,-125)};
  assert(leadContact(from,e,1/60,aim));
  assert(Math.abs(aim.x-60*aim.distanceTo(from)/SUPPORT_SPEED)<1e-6);
  e.previous.copy(e.mesh.position);
  e.mesh.position.x=-1;
  assert(leadContact(from,e,1/60,aim) && aim.x<-1);
  e.dying=true;
  assert(!leadContact(from,e,1/60,aim));
  e.dying=false; e.mesh.position.z=-32;
  assert(!leadContact(from,e,1/60,aim));
  const end=v(0,20,-121);
  let blocked=false,solid=false;
  const game={terrain:{traceCourse(a,b){return blocked&&b.z<=-130;}},
    forEachWorldObstacle(cb){if(solid)cb(0,20,-128,2,5);}};
  assert(supportLane(game,from,end,.2,46));
  blocked=true;
  assert(!supportLane(game,from,end,.2,46));
  blocked=false;solid=true;
  assert(!supportLane(game,from,end,.2,46));
  assert(supportLane(game,from,end,.2,0));
  assert.equal(end.z,-121);
});

test('A break uses the earliest threatening shot, with altitude preference for KIT',()=>{
  const w={def:{role:'point'},x:0,y:16,z:-60,vx:0,vy:0,vz:0};
  const round={targetWingmate:w,active:true,vel:v(0,0,100),curveX:0,gravity:0,radius:1};
  const near={...round,mesh:{position:v(3,14,-94)}}, far={...round,mesh:{position:v(-2,12,-115)}};
  const plan={};
  assert(chooseBreak(w,[near,far],0,8.5,plan));
  assert(plan.x<0 && plan.y>w.y);
  const first={...plan}; w.def.role='cover';
  assert(chooseBreak(w,[far,near],0,8.5,plan));
  assert(plan.y>first.y && Math.abs(plan.x)<Math.abs(first.x));
  near.deflected=true; far.targetWingmate={};
  assert(!chooseBreak(w,[near,far],0,8.5,plan));
});

test('Local motors keep static panels still and leave the site draw budget unchanged',()=>{
  for (const [id,speeds] of [['scifi_bridge',[-4.27,1.38]],['hangar_largea',[-4.8,5.3]],['scifi_machine',[3.41]]]) {
    const site=facility(id);
    const skin=site.children[0],geo=skin.geometry;
    assert.equal(geo,facility(id).children[0].geometry);
    assert.equal(site.children.length,2);
    const {position,drive}=geo.attributes;
    assert.equal(position.count,drive.count);
    assert(position.count/3<25000);
    const rates=new Set();
    for(let i=0;i<drive.count;i++) rates.add(+drive.getZ(i).toFixed(2));
    assert.deepEqual(rates,new Set([0,...speeds]));
    const shader={...T.ShaderLib.standard,uniforms:{}};
    skin.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.plantClock,plantClock);
    assert(shader.vertexShader.includes('rotor*objectNormal.xz'));
    assert(shader.vertexShader.includes('rotor*(position.xz-drive.xy)'));
  }
  const a=dockHoist().geometry.attributes, b=heatExchanger().geometry.attributes;
  assert(a.drive.count===a.position.count && b.drive.count===b.position.count);
  assert(a.drive.array.some(value=>value>8));
  assert(a.drive.array.every(Number.isFinite) && b.drive.array.every(Number.isFinite));
});

test('Whitewater, moving plants, weather, ejecta and meteor trains leave the route RNG untouched',()=>{
  const g=new Landscape(742),ref=new Landscape(742);
  const rand=()=>.719;
  breakers(g,172,-64,1,18,.32,true);
  trailingPlants(g,188,72,-68,13,rand);
  squall(g,254,2,-148,false,.6);
  squall(g,-260,66,-152,true,.8);
  lavaFountain(g,123,-112,3.8);
  meteorTrains(g,-1,rand);
  assert.equal(g.rand(),ref.rand());
  assert.equal(g.detail(),ref.detail());
  const scene=new T.Group();
  g.finish(scene,new T.MeshBasicMaterial());
  assert.equal(scene.children.length,1);
  const m=scene.children[0],{kind,position}=m.geometry.attributes;
  assert(m.userData.noCollide);
  assert.deepEqual(new Set(kind.array),new Set([13,14,15,16,17]));
  for(let i=0;i<position.count;i++)assert(Math.abs(position.getX(i))>85);
  const ids=m.geometry.index.array;
  assert(ids.length/3<5000);
  for(const attr of Object.values(m.geometry.attributes))assert(attr.array.every(Number.isFinite));
  for(let i=0;i<ids.length;i+=3){
    assert(ids[i]<position.count);
    assert.equal(kind.getX(ids[i]),kind.getX(ids[i+1]));
    assert.equal(kind.getX(ids[i]),kind.getX(ids[i+2]));
  }
});

test('A warning across the valley does not suppress a safe volley or allow a simultaneous crossing',()=>{
  const slot={event:{radius:10,shape:{wild:true}},ahead:175};
  const field={slots:[slot],scroll:46};
  assert(clearArrival(field,1.6));
  assert(!clearArrival(field,3.5));
  slot.ahead=6;
  assert(!clearArrival(field,1.6));
  slot.ahead=-33;
  assert(clearArrival(field,1.6));
});
