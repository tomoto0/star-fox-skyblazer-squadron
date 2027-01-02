import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {Scene,Group,Vector3} from 'three';
import {audio} from '../../src/core/audio.js';
import {DuelMatch} from '../../src/duel/match.mjs';
import {field} from '../../src/duel/arenas.mjs';
import {fly} from '../../src/duel/flight.mjs';

// The scenery and default hull require browser texture/GLTF loaders. Use a
// bundled airframe in their place; both pilots below fly the actual Titan rig.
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
const {DuelView}=await import('../../src/duel/view.mjs');
const {Player}=await import('../../src/entities/player.js');

test('Duel uses the campaign roll, Titan shield and deflection cues, without leaking them to a rematch',t=>{
  const ctx={fillRect(){},createRadialGradient:()=>({addColorStop(){}})};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  globalThis.innerWidth=1280;globalThis.innerHeight=720;
  t.after(()=>{delete globalThis.document;delete globalThis.innerWidth;delete globalThis.innerHeight;});
  const duel=()=>new DuelMatch(field('test',1200,2400,'space',25,0),'titan');
  const game={scene:new Scene(),sceneryPool:new Group(),career:{data:{extras:[]}},_dynamicLightEnabled:true,
    renderer:{renderLists:{dispose(){}}},_releaseEnvironment(){},
    particles:{clear(){},update(){},deflectBurst:t.mock.fn(),missileTrail:t.mock.fn(),missileImpact:t.mock.fn()}};
  const player=new Player(game.scene);player.setFighter('titan');
  const m=duel(),p=m.pilot,view=new DuelView(game,m),rig=view.models[0];
  const {group,shellMat,cageMat}=rig.shieldFx;
  const step=(dt,code,roll)=>{
    player.update(dt,{moveX:0,moveY:0,mouse:{active:false},justPressed:(...keys)=>keys.includes(code)});
    fly(p,{roll},dt,m);m.time+=dt;view.update(dt);
    assert.equal(p.rollTime,Math.max(0,player.rollT));assert.equal(p.roll,player.rollDir);
    assert.equal(group.visible,player.shieldFx.group.visible);
    assert.deepEqual(group.scale,player.shieldFx.group.scale);
    assert.equal(shellMat.uniforms.uOpacity.value,player.shieldFx.shellMat.uniforms.uOpacity.value);
    assert.deepEqual(rig.rollArcs.map(a=>a.material.opacity),player.rollArcs.map(a=>a.material.opacity));
  };
  step(.01,'KeyQ',-1);step(.31);
  assert(group.visible);assert.equal(shellMat.uniforms.uColor.value.getHex(),0xffae42);
  assert(group.getWorldPosition(new Vector3()).distanceTo(p.pos)<1e-6);
  step(.24);step(.02,'RollRight',1);step(.05);
  assert.equal(p.roll,1);assert.equal(p.rollTime,.62);
  step(.31);

  const sound=t.mock.method(audio,'deflect');
  const [laser,rocket]=m.rounds;
  for(const [b,kind] of [[laser,'laser'],[rocket,'rocket']]){
    Object.assign(b,{kind,live:true,owner:p,reflected:true});b.vel.copy(p.forward);
  }
  m.fx('reflect',m.ace,laser);assert.equal(sound.mock.callCount(),0);
  m.fx('reflect',p,laser);assert.equal(sound.mock.callCount(),1);
  assert.equal(game.particles.deflectBurst.mock.callCount(),2);
  p.deflectTime=.45;player.triggerDeflect();step(0);
  assert.equal(shellMat.uniforms.uColor.value.getHex(),0xffd465);
  assert.equal(cageMat.color.getHex(),0xffffff);assert.equal(view.reflectLight.intensity,44);
  for(const pool of view.shots.values())assert.equal(pool.list[0].children.at(-1).material.color.getHex(),0x66fff0);
  assert.equal(game.particles.missileTrail.mock.calls.at(-1).arguments[3],0x66fff0);
  m.fx('strike',m.ace,rocket);
  assert.equal(game.particles.missileImpact.mock.calls.at(-1).arguments[2],0x66fff0);
  rocket.reflected=false;
  p.deflectTime=.14;step(.31);
  assert.equal(game.particles.missileTrail.mock.calls.at(-1).arguments[3],0xffab43);
  assert(!group.visible); // The callout lasts longer than the light.
  view.reset(duel());
  assert(!group.visible);assert.equal(view.reflectLight.intensity,0);
  assert(rig.rollArcs.every(a=>a.material.opacity===0));
  for(const pool of view.shots.values())assert(!pool.list[0].visible);
  view.dispose();
});
