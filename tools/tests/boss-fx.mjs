import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { BossArsenal } from '../../src/entities/bossArsenal.mjs';
import { BossSignature } from '../../src/entities/bossSignature.mjs';
import { makeVolley, specials } from '../../src/entities/volley.mjs';
import { PLAYER_Z } from '../../src/game/drive.mjs';
import { releaseTree } from '../../src/core/release.mjs';

const waves=[3,6,9,12,14,16,18,21,26], scroll=46, dt=1/60;
function flight(wave,phase=1,scene=new T.Scene()) {
  const group=new T.Group();
  group.position.set(-8,53,-201);
  scene.add(group);
  const core={alive:true,active:true,radius:6,worldPos:p=>p.copy(group.position)};
  const pod={alive:true,active:true,radius:4,worldPos:p=>group.localToWorld(p.set(25,5,4))};
  const boss={group,scene,core,weakpoints:[core,pod],time:0,phase,fireCd:0,spawnCd:0,
    specialCd:specials[wave].warm,_broadsideFx(){}};
  const gun=new BossArsenal(boss,wave), shots=[], hits=[];
  const game={player:{x:3,y:42,radius:2.3,bounds:{yMin:3,yMax:118}},_bossPhaseNum:phase,
    _qualityIndex:0,input:{touch:{capable:false}},hud:{setVolley(){}},_enemyDamage:()=>15,
    damagePlayer(n,kind,detail){ hits.push(detail.special); },
    particles:{weaponTelegraph(){},ring(){},deflectBurst(){}},
    proj:{fireEnemy(from,velocity,type){
      const v=velocity.clone();
      v.z+=scroll*.35;
      const impact=v.multiplyScalar((PLAYER_Z-from.z)/v.z).add(from);
      shots.push({type,impact,time:boss.time,from:from.clone()});
    }}};
  function step(seconds=dt) {boss.time+=seconds;gun.update(seconds,game,scroll);}
  function until(done) {
    for (let i=0; i<600 && !done(); i++) step();
    assert(done(),'timed out in wave '+wave);
  }
  function close(){gun.destroy();group.removeFromParent();releaseTree(group);}
  return {boss,game,gun,fx:gun.pulse,shots,hits,step,until,close};
}

// Inspect submitted triangles only, not unused capacity, names or tints.
// Quantize the normalized XY silhouette so scaling a single mesh nine
// different ways would not constitute nine distinct signatures.
function silhouette(fx) {
  const {attributes:{position,flow},index,drawRange:{start,count}}=fx.geometry;
  assert(fx.visible && fx.parent.visible && count>0 && start+count<=index.count);
  assert(count/3<=1440 && position.count===flow.count);
  const box=new T.Box3(), p=new T.Vector3(), cells=new Set();
  const ids=new Set(index.array.subarray(start,start+count));
  for (const i of ids) {
    assert(i<position.count);
    p.fromBufferAttribute(position,i);
    assert(Number.isFinite(p.x+p.y+p.z+flow.getW(i)));
    assert(p.z+fx.position.z<PLAYER_Z-22,'decorations encroach on the flight plane');
    box.expandByPoint(p);
  }
  const size=box.getSize(new T.Vector3());
  assert(size.x>20 && size.y>10 && size.z>4,`shallow crest: ${size.toArray()}`);
  for (const i of ids) {
    p.fromBufferAttribute(position,i).sub(box.min).divide(size);
    cells.add(Math.round(16*p.x)+20*Math.round(16*p.y));
  }
  return [...cells].sort((a,b)=>a-b).join(',');
}

test('Nine different moving 3D silhouettes at charge, discharge and cooling keep the authored volley and lock',()=>{
  const stages=[new Set(),new Set(),new Set()];
  for (const wave of waves) {
    const {gun,boss,game,fx,shots,step,until,close}=flight(wave);
    const {warm}=specials[wave], u=fx.material.uniforms;
    assert(!fx.visible && fx.geometry.drawRange.count===0);
    assert(!fx.material.depthWrite && fx.material.depthTest && fx.material.forceSinglePass);
    assert(fx.renderOrder<gun.paths.lines.renderOrder && fx.renderOrder<gun.vents.renderOrder);
    until(()=>boss.time>=warm*.3);
    const dim=u.power.value, first=silhouette(fx), lock=gun.lock.clone();
    game.player.x+=33;
    until(()=>boss.time>=warm*.84);
    assert(u.power.value>dim && u.fire.value===0 && gun.paths.lines.visible && !shots.length);
    const charge=silhouette(fx);
    assert.notEqual(charge,first);
    stages[0].add(charge);
    until(()=>shots.length);
    const fired=new Set(shots.map(s=>s.from.toArray().join(',')));
    const jets=fx.jets.filter(j=>j.active);
    assert.equal(jets.length,fired.size);
    for(const jet of jets) assert(fired.has(jet.origin.toArray().join(',')));
    until(()=>boss.time>=warm+.12);
    assert(u.fire.value>.8 && !u.cool.value);
    const release=silhouette(fx);
    assert.notEqual(release,charge);
    stages[1].add(release);
    until(()=>gun.vent>0);
    assert(gun.vents.visible && !gun.paths.lines.visible && gun.lock.equals(lock));
    const expected=makeVolley(wave,1,0);
    assert.equal(shots.length,expected.length);
    for (const [i,s] of expected.entries()) {
      const fired=shots[i];
      assert.equal(fired.type,s.type);
      assert(Math.abs(fired.time-(warm+s.at))<=dt+1e-8);
      assert(fired.impact.distanceTo(new T.Vector3(lock.x+s.x,lock.y+s.y,lock.z))<1e-5);
    }
    const peak=u.power.value;
    until(()=>gun.vent<gun.ventDuration-.4);
    const tail=silhouette(fx);
    assert.notEqual(tail,release);
    assert(u.cool.value>0 && u.power.value<peak);
    stages[2].add(tail);
    until(()=>!fx.visible);
    assert(gun.vent>.7 && gun.vents.visible && fx.geometry.drawRange.count===0);
    close();
  }
  for (const stage of stages) assert.equal(stage.size,9);
});

test('Sweep collars follow the actual rays, pressure fronts keep their guide, and touch/FAST reuse smaller draws',()=>{
  for (const wave of waves) {
    const {gun,boss,game,fx,hits,step,until,close}=flight(wave,3);
    const {sweep,front}=gun;
    gun.sweepDue=true;
    gun.index=1;
    boss.specialCd=sweep.spec.warm;
    until(()=>sweep.live && sweep.progress<.64);
    assert(fx.renderOrder<sweep.guide.renderOrder && sweep.guide.visible);
    const {geometry:g,material}=fx, full=g.drawRange.count;
    const high=silhouette(fx);
    const beam=sweep.rig.beam, data=beam.instanceMatrix.array.slice();
    const a=new T.Matrix4(), start=new T.Vector3(), axis=new T.Vector3(), p=new T.Vector3();
    // Each trailing helix starts around the matching muzzle and advances
    // only a short distance along the beam, even in the three-ray finale.
    const ids=g.index.array.subarray(0,full), end=Math.max(...ids)+1;
    const rows=fx.n+1, attr=g.attributes.position;
    for (let k=0; k<beam.count; k++) {
      beam.getMatrixAt(k,a);
      start.setFromMatrixPosition(a);
      axis.setFromMatrixColumn(a,2).normalize();
      let prev=-1;
      for (let i=0; i<rows; i++) {
        const j=end-3*rows*(beam.count-k)+3*i;
        p.fromBufferAttribute(attr,j).lerp(new T.Vector3().fromBufferAttribute(attr,j+2),.5);
        const depth=p.add(fx.position).sub(start).dot(axis);
        assert(depth>prev && depth<22);
        prev=depth;
      }
    }
    game.input.touch.capable=true;
    step(0);silhouette(fx);
    assert(g.drawRange.count<=full/2);
    game.input.touch.capable=false;game._qualityIndex=2;
    step(0);assert(g.drawRange.count<=full/2);
    game._qualityIndex=0;step(0);
    assert.equal(silhouette(fx),high);
    assert.deepEqual(beam.instanceMatrix.array,data);
    assert.equal(fx.geometry,g);assert.equal(fx.material,material);
    until(()=>gun.plan===front);
    assert(!front.launched && front.mesh.visible && fx.visible);
    until(()=>front.launched && front.travel>.4);
    assert(front.guide.visible && fx.renderOrder<front.guide.renderOrder);
    assert.equal(fx.run,front.travel);
    until(()=>!gun.plan);
    assert.deepEqual(hits,[sweep.spec.name,front.spec.name]);
    assert(gun.vents.visible && fx.visible && !front.guide.visible);
    close();
  }
});

test('Weak points track the live model, and cancellation, phase changes and retries leave no old heat or resources',()=>{
  const scene=new T.Scene();
  for (const wave of waves) {
    const {boss,game,gun,fx,step,until,close}=flight(wave,1,scene);
    const u=fx.material.uniforms;
    until(()=>gun.recoil>0);
    assert.equal(u.exposed.value,2);
    boss.group.rotation.set(.15,.23,-.4);
    boss.group.position.z=-66;
    boss.core.active=false; step();
    assert.equal(u.exposed.value,1);
    const pod=boss.weakpoints[1], world=pod.worldPos(new T.Vector3());
    assert.deepEqual(u.sockets.value[0].toArray(),[...world.toArray(),pod.radius]);
    assert(fx.position.equals(boss.group.position));
    const g=fx.geometry, pos=g.attributes.position;
    for(const i of g.index.array.subarray(0,g.drawRange.count))assert(pos.getZ(i)+fx.position.z<PLAYER_Z-22);
    boss.offscreen=true;step();
    assert(!fx.visible && !gun.fx.visible && !g.drawRange.count && fx.jets.every(j=>!j.active));
    boss.offscreen=false;boss.group.position.z=-198;step();
    assert(!fx.visible && !gun.plan);
    until(()=>gun.plan===gun.sweep);
    pod.alive=false;boss.core.active=true;boss.phase=game._bossPhaseNum=2;step();
    assert(gun.plan===gun.sweep && fx.visible && u.exposed.value===1);
    until(()=>gun.vent>0);
    boss.phase=game._bossPhaseNum=3;step();
    assert(!fx.visible && !g.drawRange.count && gun.vents.visible);
    until(()=>gun.plan===gun.front);
    let geos=0,mats=0;
    g.addEventListener('dispose',()=>geos++);
    fx.material.addEventListener('dispose',()=>mats++);
    close();gun.destroy();step();
    assert.equal(geos,1);assert.equal(mats,1);
    assert(!fx.visible && !gun.fx.parent && !scene.children.length);
  }
});

test('Lethal contact cannot turn the old crest back on during the last update',()=>{
  const {gun,game,fx,until,close}=flight(3);
  gun.index=1;
  game.damagePlayer=()=>{game.state='gameover';gun.fx.visible=false;};
  until(()=>game.state==='gameover');
  assert(!gun.fx.visible && !fx.visible && !fx.geometry.drawRange.count);
  close();
});

test('Building a crest consumes exactly the former single mesh UUIDs and animation consumes no random numbers',()=>{
  const {step,close}=flight(9), original=Math.random;
  let calls=0;
  Math.random=()=>{calls++;return original();};
  try {
    releaseTree(new T.Mesh(new T.RingGeometry(.18,1,96,8),new T.ShaderMaterial()));
    const former=calls;
    for (const wave of waves) {
      calls=0;
      releaseTree(new BossSignature(wave,specials[wave].color,5));
      assert.equal(calls,former);
    }
    calls=0;
    for(let i=0; i<200; i++) step();
    assert.equal(calls,0);
  } finally {
    Math.random=original;
    close();
  }
});
