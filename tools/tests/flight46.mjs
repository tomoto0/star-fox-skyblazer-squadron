import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import {
  bombGroup, restoreShield, supportDamage, targetCost, underPursuit
} from '../../src/game/support.mjs';
import { foreplane, noseAssembly, scanner, splitFin } from '../../src/refit/wingEquipment.mjs';

const pilot=role=>({def:{role},x:0,y:38,z:-65,hidden:0,danger:0,hp:72,maxHp:100});
const ship=(x,y,z,hp=8)=>({alive:true,hp,mesh:{position:new Vector3(x,y,z)}});

test('VEGA finishes low targets, NOVA protects a wing, KIT covers the high route',()=>{
  const v=pilot('point'),n=pilot('escort'),k=pilot('cover');
  const low=ship(0,25,-120,3),high=ship(0,51,-120);
  assert(targetCost(v,low)<targetCost(v,high));
  assert(targetCost(v,low)<targetCost(v,{...low,hp:7}));
  assert(targetCost(k,high)<targetCost(k,low));
  const threat=ship(65,11,-146);
  assert.equal(targetCost(k,threat),Infinity);
  assert(targetCost(n,threat)>targetCost(n,low));
  v.danger=6;
  threat.allyTarget=v;
  assert(targetCost(n,threat)<targetCost(n,low));
  assert(Number.isFinite(targetCost(k,threat)));
  v.hidden=8;
  assert(targetCost(n,threat)>targetCost(n,low));
});

test('A departed or dying pursuit pair does not keep its victim in danger',()=>{
  const v=pilot('point'),n=pilot('escort');
  const pair=[{forcedWingmate:v,alive:true},{forcedWingmate:v,alive:true}];
  assert(underPursuit(v,pair));
  assert(!underPursuit(n,pair));
  pair[0].alive=false;
  assert(underPursuit(v,pair));
  pair[1].dying=true;
  assert(!underPursuit(v,pair));
  assert(!underPursuit(v,[]));
});

test('Damage follows the projectile and shield recharge waits for a clear window',()=>{
  assert.deepEqual([supportDamage('bolt',.7),supportDamage('homing',1),
    supportDamage('heavy',1.9),supportDamage('rail',.85)],[7,10,12,15]);
  for(const hz of [20,30,60,120]){
    const w=pilot('escort');
    for(const k of ['danger','targetedBy','recharge']){
      w[k]=1;
      restoreShield(w,.5);
      assert.equal(w.hp,72);
      w[k]=0;
    }
    for(let i=0;i<hz*10;i++)restoreShield(w,1/hz);
    assert(Math.abs(w.hp-78.5)<1e-8);
    w.hidden=4;w.recharge=2;
    restoreShield(w,1);
    assert.equal(Math.round(w.hp*10),895);
    restoreShield(w,2);
    assert.equal(w.hp,100);
  }
});

test('A bomb run picks a real formation and ignores decoys, corpses and contacts behind the pilot',()=>{
  const origin=new Vector3(4,51,-90),aim=new Vector3();
  const left=[ship(-75,17,-190),ship(-84,25,-186),ship(-81,24,-200)];
  const right=[ship(62,20,-156),ship(65,20,-150),ship(68,20,-144)];
  const others=[ship(6,4,-280),ship(6,4,-81),ship(6,4,-99),ship(8,5,-94)];
  assert.equal(bombGroup(others,origin,aim),null);
  assert.equal(bombGroup([...others,...left,...right],origin,aim),aim);
  assert.deepEqual(aim.toArray(),[65,20,-150]);
  right[2].dying=true;
  assert.deepEqual(bombGroup([...right,...left],origin,aim).toArray(),[-80,22,-192]);
  left[0].alive=false;
  assert.equal(bombGroup([...right,...left],origin,aim),null);
});

test('Rigid fittings share their buffers and articulating units retain independent transforms',()=>{
  const paint=0x37ba74;
  const parts=[()=>foreplane(paint),()=>scanner(paint),()=>splitFin(paint,0x175849),
    ()=>noseAssembly(3.86,0xebebeb,paint,0x77ffde)];
  for(const make of parts){
    const a=make(),b=make();
    assert.notEqual(a,b);
    assert.equal(a.geometry,b.geometry);
    const {position,color,normal}=a.geometry.attributes;
    assert(position.count>=180 && position.count<5000);
    for(const attr of [position,color,normal]) assert(attr.array.every(Number.isFinite));
    a.rotation.y=1.75;
    assert.equal(b.rotation.y,0);
    const box=new Box3().setFromObject(b,true);
    assert(!box.isEmpty());
  }
});
