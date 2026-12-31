import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Scene, Vector3, MeshBasicMaterial } from 'three';
import { WAVES, FINAL_WAVE } from '../../src/game/waves.js';
import { clipWorldShot } from '../../src/game/ordnance.mjs';
import { sectionType } from '../../src/world/course.mjs';
import { Outposts } from '../../src/world/outposts.mjs';
import { facilities, outpostPlan, clearSight, locateOutpost } from '../../src/world/outpostPlan.mjs';

const still={enemyFire(){}};
function stage(n) {
  const spec=WAVES[n], events=[], field=new Outposts();
  const ref={position:{z:spec.boss?142:32},userData:{virtualZ:0}};
  const game={
    scene:new Scene(),waveSpec:spec,zone:spec.zone,waveTimer:0,
    terrain:{chunks:[ref],traceCourse:()=>null,_scrollStep:0,vistaMat:new MeshBasicMaterial()},
    player:{x:0,y:25,muzzle(out){return out.set(this.x,this.y,-25.5);}},
    forEachWorldObstacle(...args){field.forEachObstacle(...args);},
    proj:{fireEnemy(p,v,type){events.push([type,p.clone(),v.clone()]);}},
    particles:{weaponTelegraph(){events.push(['warn']);},muzzle(){},structureHit(){events.push(['contact']);},
      ring(...args){events.push(['ring',args[3].radius]);},fireball(){events.push(['fire']);},sparks(){},smoke(){}},
    debris:{burst(){events.push(['debris']);}},hud:{hitConfirm(){},killPop(...args){events.push(['pop',args[1],args[2]]);}},
    stats:{kills:0},waveStats:{kills:0},score:0,addScore(value){this.score+=value;},
    _onKill(){events.push(['combo']);},_toScreen(){return {};},
    explodeAt(p,big,opts){events.push(['boom',big,opts.scaleMul]);},
  };
  field.begin(n,spec);
  return {field,ref,game,events,step(dt=0){game.waveTimer+=dt;field.update(game,dt,still);}};
}

test('Every route has scattered, optional, high-value targets on both banks, outside gates and forks',()=>{
  const totals={relay:0,battery:0,depot:0};
  for(let n=1;n<=FINAL_WAVE;n++){
    const spec=WAVES[n], plan=outpostPlan(n,spec);
    assert.deepEqual(plan,outpostPlan(n,spec));
    assert.deepEqual(new Set(plan.map(p=>p.side)),new Set([-1,1]));
    if(!spec.boss)assert.equal(new Set(plan.map(p=>p.type)).size,3);
    const {field,game,ref,step}=stage(n);
    const seen=new Set();
    for(let travel=0;travel<46*(spec.bossAt??spec.length);travel+=26){
      ref.position.z=(spec.boss?142:32)+travel;
      step();
      for(const s of field.active){
        seen.add(s);
        const p=s.mesh.position;
        assert.equal(Math.sign(p.x),s.side);
        assert(Math.abs(p.x)<155);
        assert(!['course','fork'].includes(sectionType(s.section,!!spec.boss)));
        // Even the largest regular ship has a base score of 1,500.
        assert(s.score>Math.round(1500*(1+(n-1)*.08)));
        const collided=[];
        field.forEachObstacle((cx,y,z,r)=>{if(Math.abs(cx)-r<45)collided.push(cx);},-800,100);
        assert.deepEqual(collided,[]);
        assert.equal(p.z,ref.position.z-s.depth);
      }
      assert(field.active.length<=3);
    }
    assert.equal(seen.size,plan.length);
    for(const s of seen)totals[s.type]++;
    field.clear();
    assert.equal(game.scene.children.length,0);
    for(const s of seen)assert(!s.alive);
  }
  assert.deepEqual(totals,{relay:42,battery:41,depot:42});
});

test('A solid site at the preferred slot shifts the new base within the same bank',()=>{
  const {game,field}=stage(1),slot=field.plan[0];
  const first=locateOutpost(game,slot,32);
  game.forEachWorldObstacle=cb=>cb(first.x,first.y,first.z,18,38);
  const next=locateOutpost(game,slot,32);
  assert.equal(Math.sign(next.x),slot.side);
  assert(Math.hypot(next.x-first.x,next.z-first.z)>30);
});

test('Cover clips shots, suppresses locks and blocks splash. Destruction opens the firing line and never pays twice',()=>{
  const {game,field,step,events}=stage(1);
  step();
  const s=field.active[0], p=s.mesh.position, from=p.clone().setZ(-25.5);
  const candidates=[];
  field.targets(candidates,game.player);
  assert.equal(candidates.length,0);
  game.player.x=p.x;
  game.player.y=p.y;
  const ray={previous:from,mesh:{position:p.clone()}};
  assert.equal(clipWorldShot(game,ray),2);
  assert.equal(ray.outpost,s);
  const emit=game.forEachWorldObstacle;
  game.forEachWorldObstacle=(cb,...range)=>{emit(cb,...range);cb(p.x,p.y,p.z+20,4,22);};
  ray.mesh.position.copy(p);
  assert.equal(clipWorldShot(game,ray),1);
  assert.equal(ray.outpost,null);
  step();field.targets(candidates,game.player);
  assert.equal(candidates.length,0);
  field.blast(game,p.clone().setZ(p.z+34),152,20);
  assert.equal(s.hp,s.maxHp);
  game.forEachWorldObstacle=emit;
  game.terrain.traceCourse=()=>({metal:true});
  assert.equal(clipWorldShot(game,ray),2);
  assert.equal(ray.outpost,null);
  assert(!clearSight(game,from,s));
  game.terrain.traceCourse=()=>null;
  step();field.targets(candidates,game.player);
  assert.equal(candidates[0].ref,s);
  game.build={scoreMul:1.5};
  field.hit(game,s,1,p);
  assert.equal(s.hp,s.maxHp-1);
  field.blast(game,p,27,5);
  field.hit(game,s,5,p);
  field.blast(game,p,190,20);
  assert.equal(s.alive,false);
  assert(!s.hull.visible && s.rock.visible);
  assert.equal(game.score,2700);
  assert.equal(game.stats.kills,1);
  assert.equal(game.waveStats.kills,1);
  assert.deepEqual(events.filter(e=>e[0]==='pop'),[['pop',2700,'RADAR RELAY']]);
  ray.mesh.position.copy(p);
  assert.equal(clipWorldShot(game,ray),0);
  assert.equal(ray.outpost,null);
  ray.mesh.position.set(p.x,p.y-11,p.z);
  assert(clipWorldShot(game,ray));
  assert.equal(ray.outpost,null);
});

test('The battery gives advance warning and fires from two real muzzles. Hiding it cancels fire',()=>{
  const {game,field,events,step}=stage(2);
  game.terrain.traceCourse=()=>({metal:true});
  step();
  const site=field.active[0],p=site.mesh.position;
  assert.equal(site.type,'battery');
  game.player.x=p.x-12;
  game.player.y=p.y;
  step(1.2);
  assert.equal(events.length,0);
  game.terrain.traceCourse=()=>null;
  step(.43);
  assert(events.some(e=>e[0]==='warn'));
  assert(!events.some(e=>e[0]==='heavy'));
  step(.26);step(.8);
  const shells=events.filter(e=>e[0]==='heavy');
  assert.equal(shells.length,2);
  assert(shells[0][1].distanceTo(shells[1][1])>6);
  for(const [,origin,velocity] of shells)assert(origin.z>p.z+12 && velocity.z>.9);
});

test('The three silhouettes use finite shared hardware and leave a delayed chain of larger bursts',()=>{
  for(const n of [1,2,24]){
    const {game,field,step,events}=stage(n);
    step();
    const s=field.active[0],profile=facilities[s.type],p=s.mesh.position;
    s.mesh.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(s.hull,true);
    assert(bounds.containsPoint(p));
    let triangles=0,draws=0;
    s.mesh.traverse(m=>{
      if(!m.isMesh)return;
      draws++;
      const geo=m.geometry;
      assert(geo.attributes.position.array.every(Number.isFinite));
      assert(geo.attributes.normal.array.every(Number.isFinite));
      triangles+=(geo.index?.count??geo.attributes.position.count)/3;
    });
    assert(triangles>5000 && triangles<24000);
    assert(draws<=6);
    const initial=s.head.rotation.y;
    if(s.type==='relay'){step(.31);assert.notEqual(s.head.rotation.y,initial);}
    field.blast(game,p.clone().setZ(p.z+102),190,18);
    assert(s.alive);
    field.blast(game,p.clone().setZ(p.z+22),152,14);
    assert(!s.alive);
    assert(events.some(e=>e[0]==='pop' && e[2]===profile.name));
    assert(events.some(e=>e[0]==='boom' && e[1] && e[2]>1.4));
    assert(events.some(e=>e[0]==='ring'&&e[1]>100));
    step(.1);
    assert.equal(s.blast,0);
    step(.58);
    assert.equal(events.filter(e=>e[0]==='fire').length,s.type==='depot'?5:3);
    assert.equal(events.filter(e=>e[0]==='debris').length,1);
    const geo=s.head.geometry;
    field.begin(n,game.waveSpec);
    step();
    assert.equal(field.active[0].head.geometry,geo);
    assert(field.active[0].hull.visible);
    assert.equal(s.mesh.parent,null);
    field.clear();
  }
});
