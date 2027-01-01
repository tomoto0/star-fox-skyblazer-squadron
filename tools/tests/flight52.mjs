import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { SHIPS } from '../../src/game/career.mjs';
import { computeBuildStats } from '../../src/game/upgrades.js';
import { advanceDrive, resetDrive } from '../../src/game/drive.mjs';
import { laserOrigin, laserReady, laserTint, rocketOrigin } from '../../src/game/flightWeapons.mjs';
import { WingSweep, resolveObstacle } from '../../src/game/contact.mjs';
import { iceReinforcementsBusy, nearbyRounds, patrolDamage, reloadForPressure } from '../../src/game/balance.mjs';
import { assembleAirframe, animateAirframe } from '../../src/refit/vectorFleet.mjs';
import { releaseTree } from '../../src/core/release.mjs';
import { productFor, productBySku, fighterPrices, FULL_SKU } from '../../server/products.mjs';
import { fighterPrice } from '../../src/ui/fighterShop.mjs';

const fleet=SHIPS.slice(1);
const world=node=>node.getWorldPosition(new Vector3());
const stats=id=>computeBuildStats({},0,id);

test('Phantom keeps its rate advantage at 30, 60 and 120 Hz without banking shots',()=>{
  for (const fps of [30,60,120]) {
    for (const id of ['skyblazer','phantom']) {
      const player={laserLevel:1,fireCd:0};
      const rate=stats(id).fireRateMul;
      let shots=0;
      for(let i=0;i<30*fps;i++) if(laserReady(player,1/fps,true,rate)) shots++;
      assert.ok(Math.abs(shots-30*rate/.115)<1,id+' at '+fps+' Hz');
      assert.equal(laserReady(player,4,false,rate),false);
      assert.equal(player.fireCd,0);
      assert.equal(laserReady(player,1/fps,true,rate),true);
      assert.equal(laserReady(player,1/fps,true,rate),false);
    }
  }
});

test('Flight effects track paired guns, nozzle actuators and all eight moving missile ports',()=>{
  assert.equal(new Set(fleet.map(s=>laserTint(s.id,1))).size,5);
  for (const ship of fleet) {
    const model=assembleAirframe(ship), d=model.userData;
    model.position.set(-19,31,-26);
    model.rotation.set(.13,Math.PI+.29,-.71);
    model.scale.setScalar(1.1);
    const signs=d.irises.map(i=>Math.sign(i.scale.x));
    const before=d.rails.map(world);
    assert.equal(d.irises.length,d.enginePlumes.length);
    animateAirframe(d,.6,1,1,0);
    d.irises.forEach((iris,i)=>assert.ok(signs[i]*iris.scale.x>1 && iris.scale.z>1));
    const nose=world(d.noseAnchor);
    const shoot=(offset,count,right)=>laserOrigin(d,nose,offset,count,right,new Vector3());
    for (const [i,pod] of d.weaponPods.entries()) {
      pod.slide.position.z=-.16;
      const side=i?-1:1;
      const muzzle=world(pod.muzzle);
      assert.ok(shoot(0,1,!!i).distanceTo(muzzle)<1e-6);
      assert.ok(shoot(side,2).distanceTo(muzzle)<1e-6);
      const outer=shoot(side*3.4,4), inner=shoot(side*1.15,4);
      assert.ok(outer.distanceTo(inner)>1);
      assert.ok(outer.lerp(inner,.5).distanceTo(muzzle)<1e-6);
    }
    assert.deepEqual(shoot(0,3),nose);
    assert.deepEqual(rocketOrigin(d,8,new Vector3()),nose);
    assert.equal(d.rails.length,ship.id==='viper'?8:0);
    const ports=d.rails.map((port,i)=>{
      const pos=rocketOrigin(d,i,new Vector3());
      assert.deepEqual(pos,world(port));
      assert.ok(before[i].distanceTo(pos)>.01);
      return pos.toArray().join(',');
    });
    assert.equal(new Set(ports).size,ports.length);
    animateAirframe(d,.9,0,0,1);
    d.irises.forEach((iris,i)=>assert.ok(signs[i]*iris.scale.x>0 && Math.abs(iris.scale.x)<1 && iris.scale.z<1));
    releaseTree(model);
  }
});

test('A banked wing edge gives feedback once, while a fast hull crossing is still a collision',()=>{
  for (const ship of fleet) {
    const model=assembleAirframe(ship), rig=model.userData;
    assert.equal(rig.spars.length,2);
    model.rotation.z=.75;
    const sweep=new WingSweep(rig);
    const edge=world(rig.spars[0]);
    sweep.start(1/30);
    model.position.z+=5;
    sweep.end();
    sweep.test(edge.x,edge.y,edge.z+2.5,.05,.05,0,true);
    const player={vx:15,hp:100};
    assert.equal(sweep.react(player),true,ship.id);
    assert.equal(sweep.react(player),false);
    assert.equal(player.hp,100);
    releaseTree(model);
  }
  const p={x:0,y:10,radius:1};
  const from=new Vector3(0,10,-22),to=new Vector3(0,10,-32);
  assert.equal(resolveObstacle(p,from,to,0,0,10,-26,1,1),true);
  assert.equal(resolveObstacle(p,to,from,1,0,10,-26,1,1),true);
  assert.equal(resolveObstacle(p,from,to,0,2,10,-26,1,1),false);
  assert.equal(resolveObstacle(p,from,to,0,0,10,-20,1,1),false);
});

test('Distinct guard, drive, lock and core bonuses retain their intended limits',()=>{
  assert.equal(stats('phantom').shotRadiusMul,.90);
  for (const ship of SHIPS.filter(s=>s.id!=='phantom')) assert.equal(stats(ship.id).shotRadiusMul,undefined);
  const titan=stats('titan'), viper=stats('viper'), eclipse=stats('eclipse');
  assert.deepEqual([titan.maxHp,titan.reflectRadMul],[135,1.2]);
  assert.deepEqual([viper.maxChargeLocks,viper.chargeSpeedMul,viper.chargeDmgMul],[4,1.25,1.3]);
  assert.ok(Math.abs(eclipse.laserDmgMul*eclipse.bossWeakMul-1.311)<1e-6);
  for (const [id,recovered] of [['skyblazer',8],['aurora',12]]) {
    const p={meter:0};
    resetDrive(p);
    for(let i=0;i<60;i++) advanceDrive(p,{},1/60,stats(id).boostRegenMul);
    assert.ok(Math.abs(p.meter-recovered)<1e-6);
    assert.equal(p.speedFactor,1);
  }
});

test('Pressure follows boost depth and eases overlapping ice patrols only',()=>{
  const bolt={active:true,mesh:{position:new Vector3(0,10,-25)},vel:new Vector3(0,0,60),curveX:0,gravity:0};
  const p={x:0,y:10,zShift:0};
  assert.equal(nearbyRounds([bolt],p,5),1);
  p.zShift=-8;
  assert.equal(nearbyRounds([bolt],p,5),0);
  for (const wave of [13,15]) {
    assert.ok(iceReinforcementsBusy(wave,2,1,1));
    assert.ok(iceReinforcementsBusy(wave,0,3,2));
    assert.equal(iceReinforcementsBusy(wave,1,2,2),false);
    assert.ok(reloadForPressure(2,true,wave)<reloadForPressure(2,false,wave));
    assert.equal(reloadForPressure(1,true,wave),1);
    assert.ok(patrolDamage(wave,10)<patrolDamage(wave,10,true));
  }
  assert.equal(reloadForPressure(2,true,14),1);
  assert.equal(iceReinforcementsBusy(14,2,3,2),false);
  assert.equal(patrolDamage(19,10),17);
  assert.equal(patrolDamage(20,10),18);
  assert.equal(patrolDamage(19,10,true),patrolDamage(20,10,true));
});

test('Each one-time fighter product has a separate SKU and server quote in four currencies',()=>{
  assert.deepEqual(Object.keys(fighterPrices).sort(),fleet.map(s=>s.id).sort());
  assert.equal(productFor().sku,FULL_SKU);
  for(const key of [null,'','skyblazer','toString','unknown',[]]) assert.equal(productFor(key),undefined);
  for(const ship of fleet) {
    const product=productFor(ship.id);
    assert.equal(productBySku(product.sku),product);
    assert.notEqual(product.sku,FULL_SKU);
    assert.equal(product.name,ship.name);
    for(const code of ['usd','jpy','gbp','eur']) {
      const amount=product.prices[code];
      assert.ok(Number.isInteger(amount) && amount>0 && amount<productFor().prices[code]);
    }
  }
  assert.equal(fighterPrice('jpy',150),'¥150');
  assert.equal(fighterPrice('eur',119),'€1.19');
  assert.equal(fighterPrice('gbp',179),'£1.79');
  assert.equal(fighterPrice('usd',249),'US$2.49');
});
