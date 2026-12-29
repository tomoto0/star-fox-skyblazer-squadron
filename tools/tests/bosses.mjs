import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { BossArsenal } from '../../src/entities/bossArsenal.mjs';
import { specials, makeVolley, weakDamage, firingVector } from '../../src/entities/volley.mjs';
import { intercepts, wallTime } from '../../src/game/ordnance.mjs';
import { passPlan, carvePass } from '../../src/world/passes.mjs';

const v=(x,y,z)=>new Vector3(x,y,z);
for (const fps of [20,30,60,120]) {
  const step=520/fps;
  const a=v(0,0,step/2),b=v(0,0,-step/2);
  assert(intercepts(a,b,v(0,0,-2),v(0,0,2),1));
  assert(!intercepts(a,b,v(0,2,-2),v(0,2,2),1));
  assert(!intercepts(a,b,v(-12,0,0),v(3,0,0),.6)); // paths cross at different times
  const at=wallTime(a,b,0,0,0,1,2,46/fps);
  assert(Math.abs(at-(step/2+46/fps-1)/(step+46/fps))<1e-8);
  assert.equal(wallTime(a,b,0,3,0,1,2,0),Infinity);
  assert.equal(wallTime(a,b,2,0,0,1,2,0),Infinity);
}
assert.equal(wallTime(v(0,5,0),v(0,-5,0),0,0,0,1,1,0),.4);
assert.equal(wallTime(v(0,0,0),v(0,0,0),0,0,0,1,1,0),0);
assert.equal(wallTime(v(0,0,-4),v(0,0,-4),0,0,0,1,1,0),Infinity);

// Upgrades always increase the full burst. A vent rewards precision
// without modifying base armour, drop chances, rate of fire or pilot HP.
let last=0;
for(const [i,d] of [1,1.25,1.75,2.15].entries()){
  const normal=weakDamage(d,i+1,false);
  assert(normal*(i+1)>last);
  assert(Math.abs(weakDamage(d,i+1,true)/normal-1.75)<1e-8);
  last=normal*(i+1);
}

// In the Rift encounter the two rings must leave the same escape lane.
// Check the route in the player's XY plane, including the returning ring.
for(let turn=0;turn<4;turn++){
  const fire=makeVolley(16,3,turn);
  const angle=turn*Math.PI/2;
  for(const [type,rx,ry] of [['bolt',43,37],['wave',21,18]]){
    const spokes=fire.filter(s=>s.type===type);
    assert.equal(spokes.length,10);
    // The closest remaining spoke borders the gap at 30 degrees.
    const nearest=Math.max(...spokes.map(s=>Math.cos(angle)*s.x/rx+Math.sin(angle)*s.y/ry));
    assert(Math.abs(nearest-Math.cos(Math.PI/6))<1e-8);
    assert(spokes.every(s=>Math.abs(Math.hypot(s.x/rx,s.y/ry)-1)<1e-8));
  }
}

const ids=[3,6,9,12,14,16,18,21,26];
assert.deepEqual(Object.keys(specials).map(Number),ids);
let shots=0,triangles=0;
for(const [i,wave] of ids.entries()){
  if(wave>=14) assert(specials[wave].warm>=1.3);
  const zone=['sea','gorge','ember','dune','ember','dune','ice','ice','syzygy'][i];
  const rock={base:0x18191a,top:0xafaeac};
  for(let section=2;section<18;section++){
    const rim=passPlan(zone,wave,section,0);
    rim.arena=true;
    const {volumes,geo}=carvePass(rim,rock,true);
    assert(volumes.length>0 && volumes.every(c=>Math.abs(c.x)-c.r>155));
    geo.dispose();
  }
  for(const phase of [1,2,3]){
    for(const turn of [0,1,2,3]){
      const pattern=makeVolley(wave,phase,turn);
      assert(pattern.length<=24 && pattern.length>=7);
      assert(pattern.some(s=>s.x===0 && s.y===0));
      for(const [k,s] of pattern.entries()){
        assert(s.at>=0 && s.at<1.5);
        if(k)assert(s.at>=pattern[k-1].at);
        for(const scroll of [9.2,18.4,37.72]){
          const a=v(-61,50,-171), b=v(41+s.x,30+s.y,-20);
          const aim=firingVector(new Vector3(),a,b,s.speed,scroll*.35);
          assert(Math.abs(aim.length()-s.speed)<1e-5);
          aim.z+=scroll*.35;
          assert(aim.multiplyScalar((b.z-a.z)/aim.z).add(a).distanceTo(b)<1e-5);
        }
        shots++;
      }
    }
  }
  const group=new Group(), scene=new Scene(), head=new Group();
  group.add(head);scene.add(group);
  const core={active:true,alive:true,radius:5,worldPos:out=>out.set(0,42,-183)};
  const boss={group,scene,core,weakpoints:[core],time:0,phase:3,specialCd:1.6,fireCd:0,
    _broadsideFx(){},...(wave===9?{segs:[head]}:{})};
  const emitted=[];
  const game={player:{x:3,y:30},_bossPhaseNum:3,hud:{setVolley(){}},
    particles:{weaponTelegraph(){}},proj:{fireEnemy(from,dir,type,speed){
      assert(from.z<-58 && Number.isFinite(dir.x+dir.y+dir.z));
      emitted.push({time:boss.time,type,speed});
    }}};
  const gun=new BossArsenal(boss,wave,null);
  boss.spawnCd=0;boss.ringCd=0;
  group.traverse(o=>{
    if(!o.isMesh)return;
    const pos=o.geometry.attributes.position;
    assert(pos.count>100 && pos.array.every(Number.isFinite));
    assert(o.geometry.attributes.normal.array.every(Number.isFinite));
    triangles+=pos.count/3;
  });
  function tick(n){
    for(let j=0;j<n;j++){boss.time+=1/60;gun.update(1/60,game,18.4);}
  }
  tick(78);
  assert(gun.plan && gun.paths.lines.visible);
  assert.equal(emitted.length,0);
  assert(gun.paths.lines.count>0 && gun.paths.lines.count<=24);
  assert(boss.fireCd>=.46);
  if(wave>=14){
    assert(boss.fireCd>=1.3 && boss.spawnCd>=1.9);
    assert(boss.ringCd>boss.fireCd);
  }
  const lock=gun.lock.clone();
  game.player.x=85;
  tick(15);
  assert(gun.lock.equals(lock));
  tick(96);
  assert(gun.vent>0 && !gun.plan);
  assert(gun.fx.visible && gun.vents.visible && gun.vents.count===1);
  assert(gun.vents.instanceMatrix.array.every(Number.isFinite));
  core.active=false;
  gun.update(0,game,18.4);
  assert(!gun.vents.visible);
  core.active=true;
  assert(!gun.paths.lines.visible);
  const opening=({14:2.2,16:2.25,21:2.15,26:2.12})[wave] ?? 1.9;
  assert(Math.abs(gun.vent+boss.time-emitted.at(-1).time-opening)<1e-8);
  if (opening>1.9) {
    assert(boss.fireCd>=opening && boss.spawnCd>opening && boss.ringCd>opening);
  }
  assert.deepEqual(emitted.map(s=>s.type),makeVolley(wave,3,0).map(s=>s.type));
  assert(emitted[0].time>1.58);
  boss.specialCd=.85;
  tick(2);
  assert(gun.plan);
  boss.offscreen=true;
  const total=emitted.length;
  tick(100);
  assert(!gun.fx.visible && !gun.plan && emitted.length===total);
  gun.destroy();
  assert(!scene.children.includes(gun.fx));
}
console.log('Checked nine batteries ('+triangles+' triangles), '+shots+' attack samples, warning, retreat, weak points, arena and projectile sweeps.');
