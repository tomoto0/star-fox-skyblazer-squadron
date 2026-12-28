import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { BOOST, BRAKE, CRUISE } from '../../src/game/drive.mjs';
import { DRIFT, FRAGMENT_SPEED, burstRoom, incomingShot, clusterBurst, advanceArc } from '../../src/game/ordnance.mjs';
import { ramDistance, resolveObstacle, ringPierOffset } from '../../src/game/contact.mjs';
import { passPlan, carvePass } from '../../src/world/passes.mjs';
import { clearFork } from '../../src/world/intercepts.mjs';
import { makeVolley } from '../../src/entities/volley.mjs';

const v=(x,y,z=-20)=>new Vector3(x,y,z);
const pilot=(x,y)=>({x,y,vx:0,vy:0,radius:2.3,bounds:{yMin:3.4,yMax:126,x:215}});
const rates=[20,30,60,120], speeds=[BRAKE,1,BOOST];

test('Burst follow-ups recheck a closing muzzle at the moment of release',()=>{
  // Close passes on Waves 10, 11 and 13 originated at Z -38, -31 and -35.
  for (const factor of speeds) for (const [z,speed] of [[-38,124],[-31,124],[-35,88]]) {
    const drift=CRUISE*factor*DRIFT;
    assert(burstRoom(100,speed,drift));
    assert(!burstRoom(-20-z,speed,drift));
  }
  assert(burstRoom(55,124,BRAKE*CRUISE*DRIFT));
  assert(!burstRoom(55,124,BOOST*CRUISE*DRIFT));
});

test('Close shells do not burst into the cockpit, distant splits allow a roll at full boost',()=>{
  // The late airburst observed on Wave 20 was just eight units in front.
  for(const range of [8,12,24,44,58]) assert(!clusterBurst(range,0,78));
  for(const rate of rates) for (const speed of speeds) {
    const closing=78+DRIFT*CRUISE*speed;
    for (const spawn of [80,98,145,215]) {
      let d=spawn, fuse=.78;
      do {
        d-=closing/rate;
        fuse-=1/rate;
        assert(d>0);
      } while(!clusterBurst(d,fuse,78));
      assert((d-3)/(FRAGMENT_SPEED+DRIFT*CRUISE*BOOST)>=.4);
    }
  }
});

test('Mortar and boomerang crossing markers agree with the swept shot at all tested speeds',()=>{
  for (const rate of rates) for (const speed of speeds) for (const [ax,ay] of [[0,-56],[-68,0],[68,0],[0,0]]) {
    const scroll=speed*CRUISE;
    const p=pilot(-27,47), out=v(0,0);
    const pos=v(p.x-ax*.125,p.y-ay*.125,-20-(96+scroll*DRIFT)*.5);
    const b={mesh:{position:pos},curveX:ax,gravity:ay,vel:v(0,0,96),radius:1.75};
    for (let k=0;k<rate/2;k++) {
      const t=incomingShot(b,p,-20,scroll,out);
      assert(Math.abs(t-(.5-k/rate))<1e-8);
      assert(out.distanceTo(v(p.x,p.y))<1e-8);
      advanceArc(pos,b.vel,ax,ay,1/rate);
      pos.z+=scroll*DRIFT/rate;
    }
    assert(pos.distanceTo(v(p.x,p.y))<1e-8);
    pos.set(25,47,-62);
    assert.equal(incomingShot(b,p,-20,scroll,out),Infinity);
    pos.copy(v(p.x,p.y,-35));
    b.deflected=true;
    assert.equal(incomingShot(b,p,-20,scroll,out),Infinity);
  }
});

test('Boost does not skip a thin pier, moving clear does not drag the player back',()=>{
  const p=pilot(4,26), a=v(-4,26), b=v(4,26);
  // Two clear endpoints with a collision between them.
  assert(resolveObstacle(p,a,b,CRUISE*BOOST/20,0,23,-17.5,.6,12));
  assert.equal(p.x,4);
  assert(!resolveObstacle(p,v(3,26),b,0,0,23,-20,.6,12));
  assert(!resolveObstacle(p,a,b,0,0,48,-20,.6,12));
  for(const side of [-1,1]) {
    const q=pilot(side*.2,26);
    assert(resolveObstacle(q,v(side*3,26),v(q.x,26),2,0,22,-25,6,18));
    assert(side*q.x>8.3);
    assert(!resolveObstacle(q,v(q.x,26),v(q.x,26),5,0,22,-20,6,18));
  }
});

test('A gantry brushes the correct side of the hull without a sideways ejection',()=>{
  for(const side of [-1,1]) {
    const p=pilot(0,75+side*6);
    assert(resolveObstacle(p,v(0,75+side*9),v(p.x,p.y),2,0,75,-20,12,4));
    assert(side*(p.y-75)>6.3 && side*p.vy>0);
    assert.equal(p.x,0);
  }
});

test('The whole footing stays outside the tactical ring opening',()=>{
  for(const radius of [42,45,48]) for(const tube of [2.5,2.8,3.1]) {
    const centre=ringPierOffset(radius,tube);
    const edge=centre+.8*tube-4*tube;
    assert(edge>=radius-tube-1e-8);
    assert(centre-2.1*tube>radius-tube);
  }
});

test('Rams use both moving fuselages and distinguish the narrow wing profile',()=>{
  const e={previous:v(3,30,-25),mesh:{position:v(-3,30,-15)}};
  assert.equal(ramDistance(v(-6,30),v(6,30),e,true),0);
  assert.equal(ramDistance(v(-6,24),v(6,24),e,false),6);
  assert(ramDistance(v(-6,24),v(6,24),e,true)>8);
  assert(ramDistance(v(-6,24),v(6,24),e,true)<9);
});

test('Banking out of either fork clears the marked lane and the actual ridge volumes',()=>{
  const waves={sea:[1,2],gorge:[4,5],ember:[7,8,13],dune:[10,11,15],
    ice:[17,19,20],jade:[22],mesa:[23],rift:[24],belt:[25]};
  for (const [zone,ids] of Object.entries(waves)) for(const wave of ids) for (const sequence of [0,1,2,3]) {
    const pass=passPlan(zone,wave,sequence,-14);
    const {volumes,geo}=carvePass(pass,{base:0x202020,top:0xcccccc});
    for(const lane of pass.lanes) {
      const p=v(lane.x,lane.y,-108),e={mesh:{position:p}};
      for(let z=-108;z<=-20;z+=4) {
        p.z=z;
        clearFork(e,pass);
      }
      assert(Math.hypot(p.x-lane.x,p.y-lane.y)>lane.rx+9);
      for (const o of volumes) {
        if (Math.abs(p.y-o.y)>o.hy+8.5) continue;
        assert(Math.abs(p.x-o.x)>o.r+11.3,'Wave '+wave+' exit at '+p.x+' overlaps shoulder '+o.x);
      }
    }
    geo.dispose();
  }
});

test('Nightjar returns to the locked axis without closing the four diagonal escapes',()=>{
  for (const turn of [0,1]) {
    const early=makeVolley(18,1,turn), late=makeVolley(18,2,turn);
    assert.equal(late.length-early.length,3);
    assert(late.slice(-3).every(s=>s.at>1 && s.y===0));
    for(const x of [-19,19]) for(const y of [-19,19])
      assert(late.every(s=>Math.hypot(s.x-x,s.y-y)>=19));
  }
});
