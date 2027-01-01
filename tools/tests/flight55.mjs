import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { flightEnemy, trimBrakes } from '../../src/refit/squadron.mjs';
import { FlightWake } from '../../src/refit/flightWake.mjs';
import { WingVapour } from '../../src/refit/wingVapour.mjs';
import { plantClock } from '../../src/refit/alloy.mjs';
import { buildCourse } from '../../src/world/courseMesh.mjs';
import { makeCourse } from '../../src/world/course.mjs';
import { MeteorShower } from '../../src/world/meteorShowers.mjs';
import { surface } from '../../src/game/breakup.mjs';
import { BOOST,BRAKE,CRUISE } from '../../src/game/drive.mjs';
import { WAVES } from '../../src/game/waves.js';

const types=['drone','ray','lancer','strafer','fighter','harrier','sniper',
  'bomber','seeker','phantom','skytalon','scout','relaydrone'];
const fighter=type=>flightEnemy(type,{size:20,glow:0xe57839},()=>new T.Sprite());

test('Thirteen airframes keep guns and both air brakes on independent hinges',()=>{
  const panels=new Set();
  for(const type of types){
    const model=fighter(type);
    const door=model.getObjectByName('Deployable covers');
    const geo=door.geometry,base=geo.attributes.position;
    assert.equal(geo.morphAttributes.normal.length,3);
    const moved=[0,0,0];
    for(let i=0;i<base.count;i++){
      let count=0;
      for(const [n,pose] of geo.morphAttributes.position.entries()){
        if(base.getX(i)===pose.getX(i) && base.getY(i)===pose.getY(i) && base.getZ(i)===pose.getZ(i))continue;
        moved[n]++;
        count++;
        if(n)assert.equal(Math.sign(base.getX(i)),n===1?-1:1);
      }
      assert(count<=1,type);
    }
    assert(moved.every(n=>n>0),type);
    assert.equal(moved[1],moved[2]);
    panels.add(moved[1]);
    const clone=door.clone(),weights=door.morphTargetInfluences;
    weights[0]=.72;
    trimBrakes(weights,.8,.72,false,false,.12);
    assert.equal(weights[0],.72);
    assert(weights[1]>weights[2]);
    trimBrakes(weights,-.8,.72,false,false,.2);
    assert(weights[1]<weights[2]);
    assert.deepEqual(clone.morphTargetInfluences,[0,0,0]);
    assert.equal(clone.geometry,geo);
  }
  assert.equal(panels.size,3);
});

test('Intake fan blades counter-rotate on a shared clock, leaving glass and nacelles fixed',()=>{
  for(const type of types.slice(0,11)){
    let hull;
    fighter(type).traverse(m=>{if(m.geometry?.attributes.spindle)hull=m;});
    const {spindle,glassMask,position}=hull.geometry.attributes;
    const vanes=[0,0];
    for(let i=0;i<spindle.count;i++){
      const dir=spindle.getX(i);
      if(!dir)continue;
      assert.equal(Math.sign(position.getX(i)),dir);
      assert.equal(glassMask.getX(i),0);
      vanes[dir<0?0:1]++;
    }
    assert(vanes[0]>=14*3 && vanes[0]===vanes[1],type);
    const s={...T.ShaderLib.standard,uniforms:{}};
    hull.material.clone().onBeforeCompile(s);
    assert.equal(s.uniforms.rotorTime,plantClock);
  }
});

test('Flight wake duration follows simulation seconds at all throttles, across 30–120 Hz',()=>{
  const tip=new T.Group(),wake=new FlightWake(new T.Scene(),tip,-1);
  const storage=wake.points.array;
  for(const speed of [BRAKE,1,BOOST])for(const hz of [30,60,120]){
    wake.reset();
    tip.position.set(0,25,-20);
    wake.update(0,speed,0);
    for(let i=0;i<hz;i++){
      tip.position.x+=6/hz;
      wake.update(1/hz,speed,.25);
    }
    const last=wake.knots.at(-1);
    const elapsed=(wake.knots.length-2)/60;
    assert(Math.abs((last.z+20)/CRUISE/speed-elapsed)<.001);
    assert(Math.abs(last.x-6*(1-elapsed))<.001);
    assert.equal(wake.points.array,storage);
    assert(storage.every(Number.isFinite));
    tip.position.x+=120;
    wake.update(1/60,speed,1);
    assert(wake.knots[1].x>120);
    wake.reset();
    assert.equal(wake.mesh.geometry.drawRange.count,0);
  }
});

test('One enemy trail draw respects the mobile limit and retires its owners',()=>{
  const scene=new T.Scene(),vapour=new WingVapour(scene);
  const list=Array.from({length:10},(_,i)=>{
    const mesh=new T.Group(),wingL=new T.Group(),wingR=new T.Group();
    mesh.add(wingL,wingR);
    wingL.position.x=5;wingR.position.x=-5;
    mesh.position.z=-62-i*6;
    return {mesh,visual:{wingL,wingR}};
  });
  vapour.update(list,1/60,46,false);
  assert(!vapour.mesh.visible);
  for(const e of list)e.mesh.rotation.z=.78;
  vapour.update(list,1/30,46,false);
  // A straight approach must retain a visible cross-section even before
  // the bank produces lateral motion.
  const width=Math.abs(vapour.points.getY(0)-vapour.points.getY(1));
  assert(width>.07 && width<.22);
  for(let i=0;i<12;i++){
    for(const e of list)e.mesh.position.x+=.4;
    vapour.update(list,1/60,46,false);
  }
  assert.equal(scene.children.length,1);
  assert.equal(vapour.count,12);
  assert(vapour.rgba.array.some((v,k)=>k%4===3 && v>.25));
  assert(vapour.points.array.every(Number.isFinite));
  vapour.update(list,1/60,46,true);
  assert.equal(vapour.count,6);
  list[0].dying=true;
  vapour.update(list,1/60,46,true);
  assert(!vapour.slots.some(s=>s.owner===list[0]));
  for(const e of list)e.mesh.rotation.z=0;
  for(let i=0;i<40;i++)vapour.update(list,1/60,46,true);
  assert(!vapour.mesh.visible);
  vapour.clear();
  assert(vapour.slots.every(s=>!s.owner));
});

test('Water and lava sheets share the course clock, with static banks and accelerating streams',()=>{
  for(const wave of [4,5,7,9,22,24]){
    const course=makeCourse(wave);
    const root=buildCourse(course,WAVES[wave].zone.rock,new T.MeshBasicMaterial({vertexColors:true}));
    const mesh=root.getObjectByName('Cascades and shoreline');
    const {uv,swell,position}=mesh.geometry.attributes;
    const layers=new Set();
    for(let i=0;i<uv.count;i++){
      const t=uv.getX(i),layer=uv.getY(i);
      layers.add(layer);
      assert(t>=0 && t<=1);
      if(swell.getX(i)>=0)assert.equal(layer,0);
      if(layer && i%4===0)assert(t>uv.getX(i+2) && position.getY(i)<=position.getY(i+3));
    }
    assert(layers.has(1) && layers.has(2),'Wave '+wave);
    const s={...T.ShaderLib.basic,uniforms:{}};
    mesh.material.onBeforeCompile(s);
    assert.equal(s.uniforms.riverTime,course.clock);
  }
});

test('Braking reveals one local impact per stone, with no false impact in orbit or after Boost',()=>{
  const mat=new T.ShaderMaterial({uniforms:{clock:{value:0}}});
  const shower=new MeteorShower(new T.Scene(),new T.IcosahedronGeometry(),mat);
  for(const hz of [15,60])for(const zone of ['sea','gorge','ice','dune','ember','rift','belt','syzygy']){
    for(const speed of [BRAKE,BOOST]){
      shower.show({side:1,radius:2,spread:10},100,{x:0,y:20});
      let hits=0,water=0;
      const particles={wash:{burst(x,z,key){
        assert(Number.isFinite(x) && z<0);
        assert.equal(key,surface(zone));
        hits++;
      }},splash(){water++;},zoneResidue(){},emit(){}};
      for(let i=0;shower.event && i<hz*6;i++){
        shower.advance(1/hz,CRUISE*speed/hz);
        shower.land(particles,zone,surface(zone));
      }
      const expected=surface(zone)==='orbit'||speed===BOOST?0:3;
      assert.equal(hits,expected,zone);
      assert.equal(water,surface(zone)==='water'?expected:0);
    }
  }
});
