import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import { BOOST, BRAKE, CRUISE } from '../../src/game/drive.mjs';
import { clipWorldShot, coverPoint, coverCandidate, DRIFT, SUPPORT_SPEED } from '../../src/game/ordnance.mjs';
import { hazardPlan } from '../../src/world/hazardPath.mjs';
import { clearWingProbe, rimSegments } from '../../src/game/contact.mjs';
import { carrierAltitude, crossfireRate } from '../../src/game/balance.mjs';
import { carvePass, passPlan, squadLane } from '../../src/world/passes.mjs';
import { emplacement, DECK_HEIGHT } from '../../src/refit/emplacement.mjs';
import { Fragments, strata, alloy } from '../../src/refit/fragments.mjs';

const vec=(...args)=>new Vector3(...args);
const zones=Object.keys(strata);
const scrolls=[BRAKE*CRUISE,CRUISE,BOOST*CRUISE];

test('Heavy carriers leave both fork channels open underneath on their final pass',()=>{
  for(const station of [30,42,62,74,80,82]) {
    assert.equal(carrierAltitude(-280,station),station);
    // Lowest hull position incl. roll, collider, and cockpit clearance.
    for(let z=-92;z<=0;z+=.5) {
      const h=carrierAltitude(z,station);
      assert(h-5-14.8*1.04-1.8>61);
      assert.equal(h,carrierAltitude(-92,station));
    }
  }
});

test('A narrow shot cannot slip between adjacent ring proxies',()=>{
  for(const radius of [30,38,42,48]) {
    const r=4.2, count=rimSegments(radius,2*Math.PI,r);
    for(let i=0;i<720;i++) {
      const a=i*Math.PI/360, nearest=Math.round(i*count/720)*2*Math.PI/count;
      for(const beamRadius of [radius-3.1,radius,radius+3.1]){
        const dx=beamRadius*Math.cos(a)-radius*Math.cos(nearest);
        const dy=beamRadius*Math.sin(a)-radius*Math.sin(nearest);
        assert(Math.hypot(dx,dy)<r);
      }
    }
  }
});

test('Banked wing and nose contacts slide off the pier, including the low Wave 4 ledge',()=>{
  const p={x:-98,y:9,z:-53,vx:-53,vy:-17};
  const tip=vec(-6,2,4);
  clearWingProbe(p,tip,8.5,-135,32,-42,32,55);
  assert(Math.hypot(p.x+tip.x+135,p.z+tip.z+42)>32);
  assert.equal(p.vx,0);
  assert.equal(p.y,9);
  const nose=vec(0,0,-8);
  clearWingProbe(p,nose,8.5,p.x,4,-61,8,6);
  assert(p.y>10 && p.y<12 && p.vy===0);
  const clean={...p};
  clearWingProbe(p,nose,8.5,p.x,4,-61,8,6);
  assert.deepEqual(p,clean);
});

test('The nearest wall clips lasers, charges and bombs even beyond the old combat band',()=>{
  // A narrow strut moves into the path between ticks. Neither endpoint
  // overlaps it. The farther pillar is deliberately returned first.
  for (const scroll of scrolls) for (const hz of [20,30,60,120]) {
    for (const [pad,speed] of [[0,520],[2,350],[3,145]]) {
      const dz=scroll/hz, length=speed/hz;
      const shot={previous:vec(0,5,-272),mesh:{position:vec(0,5,-272-length)}};
      const wall=-272+(dz-length)*.5;
      const game={
        terrain:{_scrollStep:dz, traceCourse(){return null;}},
        forEachWorldObstacle(cb,lo,hi) {
          assert(lo<=wall && hi>=wall);
          cb(0,5,wall-4,.28,10,5,null,false);
          cb(0,5,wall,.28,10,5,null,true);
        }
      };
      const t=Math.max(0,.5-(pad+.28)/(dz+length));
      assert.equal(clipWorldShot(game,shot,pad),2);
      assert(Math.abs(shot.mesh.position.z+272+length*t)<1e-7);
      shot.mesh.position.set(0,5,-272-length);
      game.terrain.traceCourse=(a,b,r,projectile,limit)=>{
        assert(projectile && r===pad && Math.abs(t-limit)<1e-7);
        b.lerpVectors(a,b,limit/2);
        return {metal:false};
      };
      assert.equal(clipWorldShot(game,shot,pad),1);
      assert(Math.abs(shot.mesh.position.z+272+length*t/2)<1e-7);
    }
  }
});

test('A vent or rock cannot occupy the same flight plane as a ring or gantry',()=>{
  const portal={x:32,z:-150};
  for (const wave of [5,8,11]) {
    const [event]=hazardPlan(wave,2,portal);
    assert((-portal.z-event.s)/(CRUISE*BOOST)>.9);
    assert(Math.abs(event.x-portal.x)>event.radius+12);
    assert.equal(hazardPlan(wave,2)[0].s,154);
  }
});

test('NOVA intercepts an oblique missile at its moving position during boost and brake',()=>{
  const origin=vec(-29,48,-53), aim=vec();
  for(const scroll of scrolls) {
    const b={mesh:{position:vec(47,58,-163)},vel:vec(-45,-22,68)};
    const t=coverPoint(origin,b,scroll,aim);
    assert(t>0 && t<.4);
    const missile=b.mesh.position.clone().addScaledVector(b.vel,t);
    missile.z+=DRIFT*scroll*t;
    assert(missile.distanceTo(aim)<1e-6);
    assert(Math.abs(origin.distanceTo(aim)-SUPPORT_SPEED*t)<1e-6);
    b.mesh.position.z=-52;
    assert.equal(coverPoint(origin,b,scroll,aim),Infinity);
  }
});

test('NOVA can defend a pilot on red shields before a shell breaks apart',()=>{
  const origin=vec(-25,50,-55), aim=vec();
  const shell={active:true,shootable:true,mesh:{position:vec(10,50,-164)},vel:vec(-8,-5,78),splitT:.65};
  assert.equal(coverCandidate(shell,false,false),false);
  assert(coverCandidate(shell,false,true));
  assert(coverCandidate(shell,true,false));
  assert(coverPoint(origin,shell,CRUISE,aim)<shell.splitT);
  shell.splitT=.05;
  assert.equal(coverPoint(origin,shell,CRUISE,aim),Infinity);
  shell.splitT=.6;
  shell.mesh.position.z=-96;
  assert.equal(coverPoint(origin,shell,CRUISE*BOOST,aim),Infinity);
  shell.splitT=0;
  assert.equal(coverCandidate(shell,false,true),false);
  shell.homing=true;
  assert(coverCandidate(shell,false,true));
  shell.targetWingmate={};
  assert(coverCandidate(shell,false,false));
  shell.deflected=true;
  assert.equal(coverCandidate(shell,true,true),false);
});

test('New reloads ease during converging salvos, excluding missed and reflected rounds',()=>{
  const pilot={x:4,y:30}, drift=16;
  const round=()=>({active:true,mesh:{position:vec(4,30,-87)},vel:vec(0,0,95),gravity:0,curveX:0});
  const pool=[round(),round(),round()];
  assert.equal(crossfireRate(pool,pilot,drift,false),1);
  assert(crossfireRate(pool,pilot,drift,true)<1);
  pool.push(round(),round());
  assert(crossfireRate(pool,pilot,drift,false)<1);
  pool[0].deflected=true;
  pool[1].targetWingmate={};
  pool[2].mesh.position.x=60;
  assert.equal(crossfireRate(pool,pilot,drift,true),1);
});

test('All three squad stations clear both sides of the split at full wingspan',()=>{
  for (let wave=1;wave<=26;wave++) for (const index of [0,1,2]) {
    const pass=passPlan(zones[wave%zones.length],wave,index,(wave-13)*2.1);
    const {geo,volumes}=carvePass(pass,{base:0x223344,top:0xaa9988});
    for (const role of ['point','escort','cover']) {
      const {x,y}=squadLane(pass,role,{});
      for (const c of volumes) {
        if (Math.abs(c.z-pass.z)>c.r+56 || Math.abs(c.y-y)>c.hy+5) continue;
        assert(Math.abs(x-c.x)>c.r+10,'wave '+wave+' '+role);
      }
    }
    geo.dispose();
  }
});

test('Two- and four-barrel mounts share buffers, track elevation and recoil independently',()=>{
  for(const flak of [true,false]) {
    const gun=emplacement(flak), mate=emplacement(flak);
    const rig=gun.userData.gunnery;
    assert.equal(gun.children[1].geometry,mate.children[1].geometry);
    const swivel=new Object3D();
    swivel.position.set(2,DECK_HEIGHT,-120);
    swivel.add(gun);
    const idle=mate.userData.gunnery.sight().clone();
    const start=rig.sight().clone();
    const n=flak?4:2, ports=[];
    for(let i=0;i<n;i++) {
      const coord=rig.sight().clone();
      assert(ports.every(p=>p.distanceTo(coord)>1));
      ports.push(coord);
      rig.recoil();
    }
    assert(rig.sight().equals(start));
    rig.track(.01,vec(0,0,110),1);
    assert(rig.sight().z<start.z);
    for(let i=0;i<60;i++)rig.track(1/60,vec(100,55,135),.5);
    assert(rig.sight().x>start.x && rig.sight().y>start.y);
    assert(mate.userData.gunnery.sight().equals(idle));
    gun.traverse(o=>{
      if (!o.isMesh) return;
      assert(o.geometry.userData.shared);
      for (const k of ['position','normal','color']) assert(o.geometry.attributes[k].array.every(Number.isFinite));
    });
  }
});

test('Impact fragments stay within a fixed draw pool and disappear after their lifetime',()=>{
  const fx=new Fragments();
  assert.equal(zones.length,10);
  const buffer=fx.instanceMatrix;
  for(const surface of [...Object.values(strata),alloy]) {
    for(let i=0;i<4;i++) fx.burst(12,21,-175,surface,1);
  }
  fx.advance(.02,CRUISE);
  assert.equal(fx.count,128);
  assert(fx.visible && fx.instanceMatrix===buffer);
  assert(fx.instanceMatrix.array.every(Number.isFinite) && fx.instanceColor.array.every(Number.isFinite));
  fx.advance(.8,CRUISE);
  assert(!fx.visible && fx.count===0);
});
