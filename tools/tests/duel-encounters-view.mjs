import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {Group,Scene,Vector3} from 'three';
import {audio} from '../../src/core/audio.js';
import {paidArena} from '../../server/arenas.mjs';

// Leave out browser-only sky textures and the GLTF loader, not the actual
// camera, wildlife, effect batches, UI, match, pause or rematch controller.
register('data:text/javascript,'+encodeURIComponent(`
  export function load(url,ctx,next){
    if(url.endsWith('/duel/landscape.mjs'))return {shortCircuit:true,format:'module',
      source:'export class ArenaWorld {update(){} dispose(){}}'};
    if(url.endsWith('/entities/shipFactory.js'))return {shortCircuit:true,format:'module',source:\`
      import {assembleAirframe} from '../refit/vectorFleet.mjs';
      import {shipById} from '../game/career.mjs';
      export function buildArwing(){return assembleAirframe(shipById('phantom'));}
    \`};
    return next(url,ctx);
  }
`));
const {AirDuel}=await import('../../src/duel/controller.mjs');
const noop=()=>{};
const node=(ui='')=>({dataset:{ui},hidden:true,style:{},classList:{toggle:noop},setAttribute:noop,
  removeAttribute:noop,replaceChildren:noop,querySelector:noop});
async function start(t,id,w,h){
  const root=node(),modal=node();
  root.querySelectorAll=()=>Array.from(root.innerHTML.matchAll(/data-ui="(\w+)"/g),m=>node(m[1]));
  const ctx={fillRect:noop,createRadialGradient:()=>({addColorStop:noop})};
  globalThis.document={getElementById:key=>key==='air-duel'?root:modal,createElement:()=>({getContext:()=>ctx})};
  globalThis.innerWidth=w;globalThis.innerHeight=h;
  t.after(()=>{delete globalThis.document;delete globalThis.innerWidth;delete globalThis.innerHeight;});
  const input={keys:new Set(),touch:{capable:true},mouse:{},resetRollTap:noop,endFrame:noop,
    deactivateMouse:noop,setTouchEnabled:noop,justPressed:()=>false,moveX:0,moveY:0,firing:true};
  const g={input,scene:new Scene(),sceneryPool:new Group(),settings:{},career:{data:{ships:['skyblazer'],extras:[]}},
    renderer:{render:noop,renderLists:{dispose:noop}},_qualityIndex:2,_releaseEnvironment:noop,
    access:{account:{arenas:{[id]:{state:'paid'}}},arenaShop:{map:paidArena}},particles:new Proxy({},{get:()=>noop})};
  const d=new AirDuel(g);d.arena=id;d.ship='skyblazer';await d.start();
  assert.equal(d.phase,'ready');d.update(3);
  return d;
}

for(const id of ['atoll','cascade','ember','drift'])test(`${id}: both visible in portrait and landscape with sound and independent HUD`,async t=>{
  const cue=t.mock.method(audio,'hazard');
  for(const [w,h] of [[360,812],[812,375]]){
    cue.mock.resetCalls();
    const d=await start(t,id,w,h),m=d.match,rig=d.view.encounters;
    const visible={meteor:0,monster:0},pos=new Vector3();
    const seen=new Set();
    assert.doesNotMatch(d.root.innerHTML,/data-throttle|<kbd>|WASD|⌘|⌥/);
    for(let i=0;i<315;i++){
      d.update(1/30);
      const e=m.hazards.active;
      if(!e||!e.hit.has(m.pilot))assert.equal(rig.root.visible,!!e);
      else if(e.pos.distanceTo(d.view.camera.position)<20)assert.equal(rig.root.visible,false);
      if(!e||m.time>e.passAt-.45)continue;
      assert.equal(d.hud.hazard.hidden,false);
      assert.ok(d.hud.risk.textContent.includes(e.kind.toUpperCase()));
      assert.match(d.hud.risk.textContent,/(LEFT|RIGHT|HIGH|LOW|AHEAD|AFT)  (NOW|\d\.\ds)/);
      assert.ok(rig.marks.count<=6);
      const mesh=e.meteor?rig.rock.root:m.hazards.visitor.active.mesh;
      assert.equal(rig.rock.root.visible,e.meteor);assert.equal(rig.beast.visible,!e.meteor);
      if(e.meteor){
        assert.equal(rig.rock.chips.count,7);
        assert.equal(rig.rock.fire.uniforms.age.value,m.time-e.born);
      }else{
        assert.ok(mesh.getWorldDirection(pos).dot(e.vel.clone().normalize())>.9999);
      }
      assert.ok(mesh.getWorldPosition(pos).distanceTo(e.pos)<1e-5);
      pos.project(d.view.camera);
      if(Math.max(Math.abs(pos.x),Math.abs(pos.y))<.95&&pos.z<1&&pos.z>0&&rig.marks.count)visible[e.kind]++;
      if(!seen.has(e.kind)){
        seen.add(e.kind);
        assert.ok(cue.mock.calls.at(-1).arguments[1]===false);
        assert.ok(Math.abs(cue.mock.calls.at(-1).arguments[2])>.15);
        assert.ok(!d.hud.throttle);
      }
    }
    assert.ok(visible.monster>=40&&visible.meteor>=40,JSON.stringify(visible));
    assert.deepEqual(cue.mock.calls.map(c=>c.arguments[1]),[false,true,false,true]);
    d.dispose();
  }
});

test('Pause freezes body, wing phase, cues and warning; rematch and exit release owned resources',async t=>{
  const d=await start(t,'atoll',390,844),m=d.match,rig=d.view.encounters;
  const cue=t.mock.method(audio,'hazard');
  const mesh=m.hazards.visitor.active.mesh;
  let skin=0,shared=0,fire=0,arrows=0;
  mesh.material.addEventListener('dispose',()=>skin++);
  mesh.geometry.addEventListener('dispose',()=>shared++);
  rig.rock.fire.addEventListener('dispose',()=>fire++);
  rig.marks.addEventListener('dispose',()=>arrows++);
  d.update(3);
  const p=m.pilot,origin=mesh.position.clone(),wings=mesh.morphTargetInfluences.slice();
  const label=d.hud.risk.textContent,time=m.time;
  m.lance.active=true;m.lance.committed=false;p.deflectTime=.4;d.hud.update(d);
  assert.equal(d.hud.warning.textContent,'LANCE CHARGING');assert.equal(d.hud.call.textContent,'DEFLECT!');
  assert.equal(d.hud.risk.textContent,label);assert.ok(!d.hud.hazard.hidden);
  m.lance.active=false;
  d.pause();d.update(9);d.view.draw();
  assert.equal(m.time,time);assert.deepEqual(mesh.position,origin);
  assert.deepEqual(mesh.morphTargetInfluences,wings);assert.equal(d.hud.risk.textContent,label);
  assert.equal(cue.mock.callCount(),1);
  d.resume();d.update(.15);
  assert.notDeepEqual(mesh.position,origin);assert.notDeepEqual(mesh.morphTargetInfluences,wings);
  await d.start(true);
  assert.equal(m.hazards.active,null);
  assert.equal(d.view.encounters,rig);assert.equal(d.match.hazards.active,null);
  assert.ok(!rig.root.visible&&d.hud.hazard.hidden);
  assert.deepEqual([skin,shared,fire,arrows],[1,0,0,0]);
  d.update(3);d.update(2.5);assert.equal(cue.mock.callCount(),2);
  assert.equal(d.match.hazards.active.hit.size,0);
  const replay=d.match;
  d.dispose();assert.equal(replay.hazards.active,null);
  assert.deepEqual([skin,shared,fire,arrows],[1,0,1,1]);
});
