import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { database,saveProgress } from '../../server/store.mjs';
import { careerAction,worldBoard } from '../../server/career.mjs';
import { captureFlight } from '../../src/game/checkpoints.js';
import { WAVES } from '../../src/game/waves.js';

const uri=process.env.SKY_TEST_DATABASE_URL;
if (!uri || uri===process.env.DATABASE_URL) throw new Error('Set a separate SKY_TEST_DATABASE_URL.');
const day=86400000;
const isolated=async(t,count=1)=>{
  const db=await database(uri,{migrate:true});
  const pilots=Array.from({length:count},()=>({id:randomUUID(),username:randomUUID().slice(0,12),revision:0}));
  t.after(async()=>{
    try {
      for (const table of ['sky_world','sky_careers','sky_pilots'])
        await db.query('DELETE FROM '+table+' WHERE '+(table==='sky_pilots'?'id':'pilot')+' IN (?)',[pilots.map(p=>p.id)]);
    } finally { await db.end(); }
  });
  await db.query('INSERT INTO sky_pilots (id,username,password_hash) VALUES ?',[pilots.map(p=>[p.id,p.username,'test-only'])]);
  return {db,pilots};
};

test('concurrent devices share UTC rewards, wallet and one permanent choice from each grant',async t=>{
  const {db,pilots:[p]}=await isolated(t);
  let now=Date.UTC(2028,0,1);
  const act=input=>careerAction(db,p,input,()=>now);
  const login=()=>act({action:'check-in',date:'2077-01-01',sc:100000,paid:true});
  for (let n=1;n<=30;n++) {
    const results=await Promise.all([login(),login(),login()]);
    assert.equal(results.filter(v=>v.granted).length,1);
    assert(results.every(v=>v.career.days===n && !v.paid));
    if (n<30) now+=day;
  }
  const before=(await login()).career.sc;
  const unlock=(id,payment)=>act({action:'unlock',payment,id});
  await assert.rejects(unlock('viper','purchase'),/unavailable/);
  await db.execute('UPDATE sky_pilots SET unlocked=1 WHERE id=?',[p.id]);
  const pair=async (a,b)=>{
    const results=await Promise.allSettled([a,b]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  };
  await pair(unlock('phantom','purchase'),unlock('phantom','purchase'));
  await pair(unlock('titan','day30'),unlock('titan','day30'));
  await pair(unlock('aurora','credits'),unlock('viper','credits'));
  const restored=await login();
  assert.equal(restored.career.sc,before-5000);
  assert.deepEqual(restored.career.spent,['purchase','day30']);
  assert.equal(restored.career.ships.length,4);
  assert.equal(restored.career.ships.at(-1),restored.career.selected);
});

test('26 wave reports, server checkpoints, private callsigns, duplicate delivery and timed boards',async t=>{
  const {db,pilots:[p,q]}=await isolated(t,2);
  let now=Date.UTC(2031,4,9,6);
  const act=(input,pilot=p)=>careerAction(db,pilot,input,()=>now);
  const board=(key,period='day',boss=3,viewer=p)=>worldBoard(db,viewer,{board:key,period,boss},now);
  const alias='ACE'+p.id.slice(0,8).toUpperCase();
  await assert.rejects(act({action:'callsign',name:p.username}),/different/);
  await act({action:'callsign',name:alias});
  await assert.rejects(act({action:'callsign',name:alias.toLowerCase()},q),/taken/);
  const start={action:'start',ship:'skyblazer',mode:'standard'};
  await assert.rejects(act({...start,ship:'titan'}),/changed/);
  await db.execute('UPDATE sky_pilots SET unlocked=1 WHERE id=?',[p.id]);
  p.unlocked=true;
  let {run}=await act(start);
  for(let wave=1;wave<=26;wave++) {
    now+=100000;
    const r={action:'report',wave,run,clear:true,kills:12,score:9000,deflect:10,rescues:2,rings:3,clean:true,
      combo:8,crew:true,durationMs:96000,bossMs:WAVES[wave].boss?11350:0};
    const results=await Promise.all([act(r),act(r)]);
    assert.equal(results[1].career.counts.kills,12*wave);
    assert.equal(results[1].career.counts.score,9000*wave);
    if (wave===1) assert.equal(results.flatMap(x=>x.earned).filter(x=>x==='first').length,1);
    if (wave===5) {
      const checkpoint=captureFlight({state:'waveclear',wave,runMode:'standard',hp:55,lives:1,score:45000,
        _rollHinted:true,_siphonKills:1,maxCombo:8,ringMaxHpBonus:0,upgradeRanks:{},
        stats:{kills:60,shots:180,hits:71,rings:15},player:{meter:32,bombs:1},
        wingmates:{list:['VEGA','KIT','NOVA'].map(name=>({name,hp:64,hidden:0,fireCd:1,bombCd:2,specialCd:3}))}});
      await saveProgress(db,p,{revision:0,checkpoint});
      const resumed=await act({...start,resume:checkpoint.savedAt});
      assert.notEqual(resumed.run,run);
      await assert.rejects(act(r),/superseded/);
      run=resumed.run;
    }
  }
  assert.equal((await board('score')).mine.points,234000);
  assert.equal((await board('rescues')).mine.points,52);
  assert.equal((await board('kills')).mine.points,312);
  assert.equal((await board('boss','week',26)).mine.points,11350);
  assert.equal((await board('clears')).mine.points,1);
  assert.equal((await board('score','all')).mine.callsign,alias);
  const publicRows=await board('score','day',3,null);
  assert.equal(publicRows.mine,null);
  assert.deepEqual(Object.keys(publicRows.entries[0]).sort(),['callsign','mine','points','rank','ship','wave']);
  const flight=await act(start);
  now+=6000;
  const defeat={action:'report',wave:1,run:flight.run,clear:false,kills:1,score:140,deflect:0,rescues:0,rings:0,
    clean:false,crew:true,combo:1,durationMs:6000,bossMs:0};
  await act(defeat);
  await assert.rejects(act({...defeat,wave:2}),/already reported/);
  assert.equal((await board('score')).mine.points,234000);
  now+=day;
  assert.equal((await board('score')).mine,null);
  assert.equal((await board('score','week')).mine.points,234000);
  await act({action:'callsign',name:null});
  assert.equal((await board('score','week')).mine,null);
  assert(!(await board('score','all')).entries.some(r=>r.callsign===alias));
});

test('ties use a stable order, top 50 and own position respect visibility and boss times',async t=>{
  const {db,pilots}=await isolated(t,52);
  const now=Date.UTC(2041,6,14);
  const date='D2041-07-14';
  const names=pilots.map(p=>'Q'+p.id.slice(0,12).toUpperCase());
  await db.query('INSERT INTO sky_careers (pilot,callsign,progress) VALUES ?',
    [pilots.map((p,i)=>[p.id,names[i],'{}'])]);
  await db.query('INSERT INTO sky_world (pilot,period,metric,points,ship,wave) VALUES ?',
    [pilots.flatMap((p,i)=>['score','boss3'].map(metric=>[p.id,date,metric,100000-i*100,'skyblazer',3]))]);
  const me=pilots.at(-1);
  const results=await worldBoard(db,me,{board:'score',period:'day'},now);
  assert.equal(results.entries.length,50);
  assert.equal(results.mine.rank,52);
  const fast=await worldBoard(db,me,{board:'boss',period:'day',boss:3},now);
  assert.equal(fast.mine.rank,1);
  await db.execute("UPDATE sky_world SET points=1 WHERE period=? AND metric='score' AND pilot IN (?,?)",
    [date,me.id,pilots[50].id]);
  const tie=await worldBoard(db,me,{board:'score',period:'day'},now);
  assert.equal(tie.mine.rank,me.id<pilots[50].id?51:52);
  await assert.rejects(worldBoard(db,me,{board:'boss',boss:7},now),/Unknown/);
});
