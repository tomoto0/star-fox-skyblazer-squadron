import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Group,Scene} from 'three';
import {Sweep,sweeps} from '../../src/entities/sweep.mjs';
import {BossArsenal} from '../../src/entities/bossArsenal.mjs';
import {specials} from '../../src/entities/volley.mjs';
import {DuelMatch} from '../../src/duel/match.mjs';
import {field,solid} from '../../src/duel/arenas.mjs';
import {releaseTree} from '../../src/core/release.mjs';
import {convoy} from '../../src/world/convoy.mjs';

function target(){
  return {
    player:{x:0,y:57,radius:2.3,bounds:{yMin:3,yMax:118}},
    damage:[],_bossPhaseNum:2,
    hud:{setVolley(){}},_enemyDamage:()=>15,
    particles:{deflectBurst(){},ring(){},weaponTelegraph(){}},
    damagePlayer(amount,kind,detail){this.damage.push([amount,detail.special]);},
    proj:{fireEnemy(){}}
  };
}
const core=new Vector3(0,56,-165);
const anchor=()=>core;

test('Each boss and both campaign rivals telegraph a distinct sweep with one hit, a safe lane and roll defence',()=>{
  const moves=Object.values(sweeps);
  assert.equal(moves.length,11);
  assert.equal(new Set(moves.map(s=>JSON.stringify(s.paths))).size,moves.length);
  for(const id in sweeps){
    const shot=new Sweep(id);
    const {warm,duration,axis,paths,name}=shot.spec;
    for(const fps of [20,60,120])for(const action of ['hold','roll','edge','opposite']){
      const g=target(),p=g.player,dt=1/fps;
      let defended=0;
      g.particles.deflectBurst=()=>defended++;
      const side=action==='opposite'?-1:1;
      p.x=side*169;p.y=side>0?113:7;
      shot.start(p);
      assert.equal(shot.spec.cue,axis==='x'?(side>0?'BANK LEFT':'BANK RIGHT'):(side>0?'DIVE':'CLIMB'));
      const lock=shot.lock.clone();
      let done=false;
      for(let tick=0;!done&&tick<fps*5;tick++){
        const elapsed=tick*dt-warm;
        g._startX=p.x;g._startY=p.y;
        if(action==='roll')p.rolling=true;
        if((action==='edge'||action==='opposite')&&tick*dt>.32)
          p[axis]=lock[axis]-side*Math.min(30,(tick*dt-.32)*46);
        done=shot.update(dt,g,anchor,elapsed,tick*dt,4);
        if(elapsed<0)assert.equal(g.damage.length,0);
        if(!done){
          const {beam,wake,u}=shot.rig;
          assert.equal(beam.count,paths.length);
          assert.equal(wake.count,paths.length);
          assert.ok(u.travel.value>=0&&u.travel.value<=1);
          assert.equal(u.live.value,elapsed>=0?1:0);
          for(let j=0;j<paths.length*16;j++)assert.equal(beam.instanceMatrix.array[j],wake.instanceMatrix.array[j]);
        }
      }
      assert(done&&!shot.rig.root.visible&&duration>.8&&warm>1.2);
      assert(shot.lock.equals(lock));
      assert.deepEqual(g.damage,action==='hold'?[[15,name]]:[],name);
      assert.equal(defended,action==='roll'?1:0);
    }
    for(const mesh of shot.rig.root.children){
      assert(mesh.geometry.attributes.position.array.every(Number.isFinite));
      if(mesh.isInstancedMesh)assert(mesh.instanceMatrix.array.every(Number.isFinite));
    }
    releaseTree(shot.rig.root);
  }
});

test('A fast crossing through two rays is sampled even when both frame endpoints miss',()=>{
  const shot=new Sweep(12),g=target();
  shot.start(g.player);
  g._startY=g.player.y-14;g.player.y+=14;
  shot.update(.05,g,anchor,shot.spec.duration*.5+.025,1,3);
  assert.equal(g.damage.length,1);
  releaseTree(shot.rig.root);
});

function rig(wave){
  const port={alive:true,active:true,radius:4,worldPos(out){return out.copy(core);}};
  const boss={scene:new Scene(),group:new Group(),core:port,weakpoints:[port],
    phase:1,time:0,fireCd:0,spawnCd:0,specialCd:specials[wave].warm,_broadsideFx(){}};
  const gun=new BossArsenal(boss,wave),game=target();
  const tick=()=>{boss.time+=1/30;gun.update(1/30,game,18.4);};
  return {gun,boss,game,tick};
}
test('All batteries rotate volley, sweep and pressure front twice, vent after each sweep and retire the entire rig',()=>{
  for(const id of Object.keys(specials)){
    const {gun,tick}=rig(+id),seq=[];
    let last;
    for(let i=0;i<1800&&seq.length<6;i++){
      tick();
      if(gun.plan&&gun.plan!==last){
        seq.push(gun.plan===gun.sweep?'sweep':gun.plan===gun.front?'pulse':'volley');
      }
      if(last===gun.sweep&&!gun.plan)assert(gun.vent>0&&gun.vents.visible);
      last=gun.plan;
    }
    assert.deepEqual(seq,['volley','sweep','pulse','volley','sweep','pulse'],id);
    let released=0;
    gun.sweep.rig.root.traverse(o=>o.geometry?.addEventListener('dispose',()=>released++));
    gun.destroy();
    assert.equal(released,5);assert(!gun.fx.parent);
  }
});
test('Diving mid-volley preserves the next sweep. Breaking its lock restarts the full warning',()=>{
  const {gun,game,boss,tick}=rig(12);
  tick();boss.offscreen=true;tick();
  assert(!gun.plan&&gun.sweepDue);
  boss.offscreen=false;
  for(let i=0;i<120&&!gun.plan;i++)tick();
  assert.equal(gun.plan,gun.sweep);
  boss.offscreen=true;tick();
  assert(!gun.sweep.rig.root.visible);
  game.player.x=44;boss.offscreen=false;
  for(let i=0;i<120&&!gun.plan;i++)tick();
  assert.equal(gun.plan,gun.sweep);
  assert.equal(gun.sweep.lock.x,44);
  assert(boss.specialCd>=gun.sweep.spec.warm-1/30);
  gun.destroy();
});

function duel(level){
  const m=new DuelMatch(field('vacuum',1200,2400,'space',25,0),'skyblazer',level);
  m.ace.pos.set(0,0,-117);
  m.pilot.pos.set(0,0,82);
  m.pilot.vel.set(0,0,0);
  m.time=m.lance.next;
  return m;
}

test('Crimson Lance commits to one pass, respects cover and rolls, and cannot stack damage',()=>{
  for(const level of [0,1,2])for(const response of ['stay','cover','roll','dodge']){
    const m=duel(level),l=m.lance,p=m.pilot;
    let flashes=0;
    m.fx=k=>{if(k==='discharge')flashes++;};
    l.tick(m);
    assert(l.active&&!l.committed);
    while(!l.committed){m.time+=1/90;l.tick(m);}
    const locked=l.aim.clone();
    if(response==='cover')solid(m.map,'wall',0,0,0,45,45,3);
    if(response==='dodge')p.pos.y+=45;
    if(response==='roll')p.rollTime=.6;
    for(let i=0;i<165;i++){
      m.time+=1/90;l.tick(m);
      if(l.firing&&response==='cover')assert(l.end.z<0);
    }
    assert(l.aim.equals(locked)&&!l.active);
    assert.equal(flashes,1);
    assert.equal(p.hp,response==='stay'?100-l.spec.damage:100);
    assert.equal(m.ace.hits,response==='stay'?1:0);
    m.time=l.next;l.tick(m);
    assert(l.active);
  }
});

test('The swivel cannot start without sight, fire after losing a charging lock or transfer to a rematch',()=>{
  const m=duel(1);
  m.sight=false;m.lance.tick(m);
  assert(!m.lance.active);
  m.sight=true;m.lance.tick(m);
  assert(m.lance.active);
  m.sight=false;m.lance.tick(m);
  assert(!m.lance.active&&!m.lance.firing);
  const next=new DuelMatch(m.map);
  assert(!next.lance.active&&next.lance.next===next.lance.spec.first);
});

test('Distant carrier hulls, nacelles and wake lights stay in two finite instanced draws',()=>{
  const {root}=convoy({value:0});
  assert.equal(root.children.length,2);
  for(const m of root.children){
    assert(m.isInstancedMesh&&m.count===3);
    const g=m.geometry;
    assert(g.attributes.position.array.every(Number.isFinite));
    assert(g.index.array.every(i=>i<g.attributes.position.count));
    assert(m.instanceMatrix.array.every(Number.isFinite));
  }
  releaseTree(root);
});
