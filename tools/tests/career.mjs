import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkIn, choices, configure, dayKey, untilReset, weekKey, freshCareer, reward, recordWave, MEDALS, BOSS_WAVES, SHIPS,
} from '../../src/game/career.mjs';
import { computeBuildStats } from '../../src/game/upgrades.js';
import { captureFlight, restoreCheckpoint,validCheckpoint } from '../../src/game/checkpoints.js';
import { WAVES } from '../../src/game/waves.js';
import { validateReport } from '../../server/career.mjs';

const day=86400000, first=Date.UTC(2026,11,31,23,59,59);
test('daily grants cross UTC midnight, skipped days, month and year boundaries exactly once',()=>{
  const pilot=freshCareer();
  assert.equal(weekKey(first),'2026-12-28');
  assert.equal(weekKey(first+4*day),'2027-01-04');
  assert.equal(dayKey(first+1000),'2027-01-01');
  assert.equal(untilReset(first),1000);
  assert.equal(untilReset(first+999),1);
  assert.equal(untilReset(first+1000),day);
  assert(checkIn(pilot,first));
  assert(!checkIn(pilot,first+999));
  assert(checkIn(pilot,first+1000));
  assert(!checkIn(pilot,first));
  assert.equal(pilot.sc,250);
  assert.match(configure(pilot,false,{action:'extra',id:'ion'}),/locked/);
  for(let i=3;i<=29;i++) assert(checkIn(pilot,first+i*day));
  assert.deepEqual(pilot.extras,[]);
  for (const id of ['violet','solar','ion']) assert(!configure(pilot,false,{action:'extra',id}));
  assert.deepEqual(pilot.extras,['violet','solar','ion']);
  assert.deepEqual(choices(pilot,false),[]);
  assert(checkIn(pilot,first+30*day));
  assert.deepEqual(choices(pilot,true),['purchase','day30']);
  assert.deepEqual(choices(pilot,false),['day30']);
  assert(!configure(pilot,false,{action:'unlock',payment:'day30',id:'aurora'}));
  assert(!configure(pilot,true,{action:'unlock',payment:'purchase',id:'titan'}));
  assert.match(configure(pilot,true,{action:'unlock',payment:'purchase',id:'eclipse'}),/unavailable/);
  for(let i=31;i<=60;i++) assert(checkIn(pilot,first+i*day));
  assert.deepEqual(choices(pilot,true),[]);
  assert.equal(pilot.sc,Array.from({length:60},(_,n)=>reward(n+1).sc||0).reduce((s,n)=>s+n));
});
test('SC and gifts cannot be spent twice, shared finishes are reversible',()=>{
  const pilot=freshCareer();
  const buy={action:'unlock',payment:'credits',id:'viper'};
  assert.match(configure(pilot,false,{...buy,payment:'purchase'}),/unavailable/);
  assert.match(configure(pilot,false,{...buy,action:'equip'}),/first/);
  pilot.sc=4999;
  assert.match(configure(pilot,false,buy),/5,000/);
  pilot.sc++;
  assert(!configure(pilot,true,buy));
  assert.equal(pilot.sc,0);
  assert.equal(pilot.selected,'viper');
  assert.match(configure(pilot,true,{...buy,payment:'purchase'}),/already/);
  assert.deepEqual(choices(pilot,true),['purchase']);
  pilot.days=14;
  for (let i=0;i<2;i++) assert(!configure(pilot,true,{action:'extra',id:'solar'}));
  assert.deepEqual(pilot.extras,[]);
});
test('five performance profiles stack with modules and retain checkpoint compatibility',()=>{
  const stats=Object.fromEntries(SHIPS.map(s=>[s.id,computeBuildStats({aegis:1},0,s.id)]));
  assert.equal(Object.keys(stats).length,6);
  const {skyblazer:b,phantom,titan,viper,aurora,eclipse}=stats;
  assert.equal(phantom.steering,1.16);
  assert(phantom.fireRateMul>b.fireRateMul);
  assert.equal(titan.maxHp,b.maxHp+35); assert(titan.reflectRadMul>b.reflectRadMul);
  assert.equal(viper.maxChargeLocks,b.maxChargeLocks+1);
  assert(viper.chargeDmgMul>b.chargeDmgMul && viper.chargeSpeedMul>b.chargeSpeedMul);
  assert(aurora.boostRegenMul>b.boostRegenMul && aurora.maxHp>b.maxHp);
  assert(eclipse.bossWeakMul>b.bossWeakMul && eclipse.laserDmgMul>b.laserDmgMul);
  const mock={state:'waveclear',wave:5,runMode:'standard',hp:titan.maxHp,lives:1,score:100,
    fighter:'titan',_rollHinted:false,_siphonKills:1,maxCombo:2,ringMaxHpBonus:0,upgradeRanks:{aegis:1},
    stats:{kills:2,shots:10,hits:5,rings:1},player:{meter:32,bombs:1},
    wingmates:{list:['VEGA','KIT','NOVA'].map(name=>({name,hp:64,hidden:0,fireCd:1,bombCd:2,specialCd:3}))}};
  const save=captureFlight(mock);
  assert.ok(save);
  assert(!validCheckpoint({...save,fighter:'unknown'}));
  assert(!validCheckpoint({...save,fighter:'skyblazer'}));
  mock.fighter='skyblazer';
  mock._recomputeBuild=()=>{ mock.maxHp=b.maxHp; };
  restoreCheckpoint(mock,save);
  assert.equal(mock.hp,b.maxHp);
  assert.equal(mock.wave,6);
});
test('all medals have a reachable counter and grant SC only once',()=>{
  const pilot=freshCareer();
  const wave={wave:26,kills:250,combo:20,rings:60,score:1000000,rescues:50,deflect:1000,clean:true,crew:true,clear:true,bossMs:13000};
  assert.deepEqual(recordWave(pilot,wave,first),MEDALS.map(m=>m.id));
  assert.deepEqual(recordWave(pilot,wave,first+day),[]);
  assert.equal(pilot.sc,MEDALS.reduce((sum,m)=>sum+m.sc,0));
  assert.equal(pilot.counts.clears,2);
  assert.deepEqual(BOSS_WAVES,WAVES.flatMap((w,i)=>w?.boss?[i]:[]));
});
test('flight receipts validate the free boundary, elapsed time, boss time and personal statistics',()=>{
  const run='flight', f={run,wave:1,since:0};
  const r={wave:1,run,clear:true,crew:true,clean:true,durationMs:63000,bossMs:0,kills:5,combo:3,score:2500,rings:2,rescues:1,deflect:4};
  validateReport(f,r,63000,false);
  for (const data of [{wave:2},{kills:99999},{score:-1},{score:Infinity},{score:1200000},
    {rescues:10},{combo:8},{durationMs:1},{bossMs:1000},{clean:'yes'}])
    assert.throws(()=>validateReport(f,{...r,...data},63000,true));
  assert.throws(()=>validateReport(f,r,2000,true));
  assert.throws(()=>validateReport({...f,wave:13},{...r,wave:13},95000,false),/Full game/);
  assert.throws(()=>validateReport({...f,wave:3},{...r,wave:3},63000,true),/boss time/);
  assert.throws(()=>validateReport(f,{...r,clear:false,durationMs:0},63000,true));
  validateReport({...f,wave:3},{...r,wave:3,bossMs:15500},63000,true);
});
