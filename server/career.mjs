import { randomUUID } from 'node:crypto';
import { fighterOrders } from './products.mjs';
import { RequestError, transaction } from './store.mjs';
import { WAVES, FREE_THROUGH, FINAL_WAVE } from '../src/game/waves.js';
import { checkIn, configure, freshCareer, dayKey, weekKey, recordWave, BOARDS, BOSS_WAVES } from '../src/game/career.mjs';

const read = value => typeof value === 'string' ? JSON.parse(value) : value;
const fail = (message,status=400) => { throw new RequestError(status,message); };
const integer = (value,limit) => Number.isSafeInteger(value) && value>=0 && value<=limit;

// The browser simulates combat. Accept only the next wave of a server-issued
// flight, with elapsed-time and per-wave bounds. No client wallet or rank input.
export function validateReport(flight, r, now, paid) {
  if (!flight || r.run!==flight.run || r.wave!==flight.wave || flight.closed)
    fail('Flight already reported or superseded on another device.',409);
  if (!paid && r.wave>FREE_THROUGH) fail('Full game required.',403);
  const spec=WAVES[r.wave];
  const elapsed=(now-flight.since)/1000;
  const seconds=r.durationMs/1000;
  if (!spec || !integer(r.durationMs,86400000) || seconds>elapsed+4 ||
      !['clear','clean','crew'].every(k=>typeof r[k]==='boolean') ||
      !integer(r.kills,Math.min(800,seconds*10)) || !integer(r.rings,Math.min(120,3+seconds*3)) ||
      !integer(r.combo,r.kills) || !integer(r.deflect,Math.min(4000,12+seconds*50)) ||
      !integer(r.rescues,Math.min(r.kills,2+seconds/5)) || !integer(r.bossMs,r.durationMs) ||
      !integer(r.score, Math.min(1500000, seconds*4800, 22000+r.kills*3600+r.rings*1000+r.deflect*400)))
    fail('Flight values outside the expected range.');
  const minimum=spec.boss ? spec.bossAt : spec.length;
  if (r.clear && (seconds+.1<minimum || elapsed+3<minimum)) fail('Wave time is too short.');
  if (r.clear && spec.boss) {
    if (r.bossMs<300 || seconds+.1<minimum+r.bossMs/1000) fail('Invalid boss time.');
  } else if (r.bossMs!==0) fail('Unexpected boss time.');
}

const periods = now => ({all:'all', week:'W'+weekKey(now), day:'D'+dayKey(now)});
async function putRecords(conn,id,flight,r,now) {
  const entries=[['score',flight.score], ['kills',flight.kills], ['rescues',flight.rescues]];
  if (r.bossMs) entries.push(['boss'+r.wave,r.bossMs]);
  if (r.clear && r.wave===FINAL_WAVE && flight.rankClear) entries.push(['clears',1]);
  const rows=[];
  for (const period of Object.values(periods(now))) {
    for (const [metric,value] of entries) {
      if (value>0) rows.push([id,period,metric,value,flight.ship,r.wave]);
    }
  }
  if (!rows.length) return;
  const better="IF(metric LIKE 'boss%',VALUES(points)<points,VALUES(points)>points)";
  // MySQL assigns columns left-to-right. Compare against the previous points first.
  await conn.query(`INSERT INTO sky_world (pilot,period,metric,points,ship,wave) VALUES ?
    ON DUPLICATE KEY UPDATE ship=IF(${better},VALUES(ship),ship), wave=IF(${better},VALUES(wave),wave),
    points=IF(metric='clears',points+1,IF(${better},VALUES(points),points))`,[rows]);
}

export async function careerAction(db,pilot,input,clock=Date.now) {
  return transaction(db,async conn=>{
    const [[account]]=await conn.execute('SELECT unlocked,username,checkpoint FROM sky_pilots WHERE id=? FOR UPDATE',[pilot.id]);
    if (!account) fail('Please sign in again.',401);
    const paid=!!account.unlocked;
    const [[row]]=await conn.execute('SELECT * FROM sky_careers WHERE pilot=? FOR UPDATE',[pilot.id]);
    const career=read(row?.progress) ?? freshCareer();
    let callsign=row?.callsign ?? null, flight=read(row?.flight), anchor=read(row?.anchor);
    const now=clock(), granted=checkIn(career,now);
    const response={granted,earned:[]};
    if (input.action==='check-in' || input.action==='unlock') {
      response.orders=await fighterOrders(conn,pilot.id);
      if (input.action==='unlock' && Object.hasOwn(response.orders,input.id))
        fail('Finish or cancel the existing checkout for this fighter first.',409);
    }
    switch(input.action) {
      case 'check-in': break;
      case 'unlock': case 'equip': case 'extra': {
        const error=configure(career,paid,input);
        if (error) fail(error,409);
        break;
      }
      case 'callsign': {
        if (input.name===null) callsign=null;
        else {
          if (typeof input.name!=='string'||!/^[A-Za-z0-9_-]{3,14}$/.test(input.name))
            fail('Use 3–14 letters, numbers, dashes or underscores.');
          if (account.username.toUpperCase()===input.name.toUpperCase()) fail('Choose a callsign different from your login.');
          callsign=input.name.toUpperCase();
        }
        break;
      }
      case 'start': {
        const save=input.resume ? read(account.checkpoint) : null;
        if (input.resume && (!save || save.savedAt!==input.resume)) fail('Checkpoint changed. Reload to sync.',409);
        const wave=save ? save.clearedWave+1 : 1;
        if ((!paid && (wave>FREE_THROUGH || input.mode==='afterburner')) || wave>FINAL_WAVE)
          fail('Full game required.',403);
        if (input.ship!==career.selected || !career.ships.includes(input.ship)) fail('Your active fighter changed. Reload to sync.',409);
        // Only scores previously accepted here can seed a resumed ranked run.
        // A legacy or imported save remains playable with a fresh ranking tally.
        const prior=save && anchor?.wave===save.clearedWave && anchor.mode===save.mode && (anchor.displayScore??anchor.score)===save.score ? anchor : null;
        if (!save) anchor=null;
        flight={run:randomUUID(),since:now,ship:career.selected,wave,mode:save?.mode ?? (input.mode==='afterburner'?'afterburner':'standard'),
          // Guest pilots may sign in at the paywall. A late imported save
          // can earn medals but cannot supply a campaign-clear record.
          rankClear:prior?.rankClear ?? (wave<=FREE_THROUGH+1),
          displayScore:save?.score??0,score:prior?.score??0,kills:prior?.kills??0,rescues:prior?.rescues??0};
        response.run=flight.run;
        break;
      }
      case 'report': {
        if (flight && flight.run===input.run && flight.received===input.wave) break;
        validateReport(flight,input,now,paid);
        response.earned=recordWave(career,input,now);
        for (const key of ['score','kills','rescues']) flight[key]+=input[key];
        flight.displayScore+=input.score;
        await putRecords(conn,pilot.id,flight,input,now);
        flight.received=input.wave;
        flight.closed=!input.clear || input.wave===FINAL_WAVE;
        if (flight.closed) anchor=null;
        else if (input.wave%5===0 || input.wave===FREE_THROUGH)
          anchor={wave:input.wave,mode:flight.mode,score:flight.score,displayScore:flight.displayScore,
            rankClear:flight.rankClear,kills:flight.kills,rescues:flight.rescues};
        flight.wave++;
        flight.since=now;
        break;
      }
      default: fail('Unknown pilot request.');
    }
    const values=[callsign,JSON.stringify(career),flight?JSON.stringify(flight):null,anchor?JSON.stringify(anchor):null,pilot.id];
    try {
      if (row) await conn.execute('UPDATE sky_careers SET callsign=?,progress=?,flight=?,anchor=? WHERE pilot=?',values);
      else await conn.execute('INSERT INTO sky_careers (callsign,progress,flight,anchor,pilot) VALUES (?,?,?,?,?)',values);
    } catch (err) {
      if (err.code==='ER_DUP_ENTRY') fail('This callsign is taken. Try another.',409);
      throw err;
    }
    return {...response,career,paid,callsign,now};
  });
}

export async function worldBoard(db,pilot,params,now=Date.now()) {
  if (!db) fail('World rankings are offline.',503);
  const {board='score',period='all',boss='3'}=params;
  const dates=periods(now);
  if (!Object.hasOwn(dates,period) || !Object.hasOwn(BOARDS,board) ||
      (board==='boss' && !BOSS_WAVES.includes(Number(boss)))) fail('Unknown leaderboard.');
  const keys=[dates[period],board==='boss'?'boss'+Number(boss):board];
  const faster=board==='boss';
  const source=`FROM sky_world w JOIN sky_careers c ON c.pilot=w.pilot
    WHERE w.period=? AND w.metric=? AND c.callsign IS NOT NULL`;
  const query='SELECT c.callsign,w.points,w.ship,w.wave,w.pilot '+source;
  const [rows]=await db.execute(query+' ORDER BY w.points '+(faster?'ASC':'DESC')+',w.pilot ASC LIMIT 50',keys);
  const show=({pilot:id,...r},index)=>({...r,rank:index+1,mine:id===pilot?.id});
  const entries=rows.map(show);
  let mine=entries.find(e=>e.mine)??null;
  if (pilot && !mine) {
    const [[self]]=await db.execute(query+' AND w.pilot=?',[...keys,pilot.id]);
    if (self) {
      const [[{ahead}]]=await db.execute('SELECT COUNT(*) AS ahead '+source+
        ' AND (w.points '+(faster?'<':'>')+' ? OR (w.points=? AND w.pilot<?))',[...keys,self.points,self.points,pilot.id]);
      mine=show(self,Number(ahead));
    }
  }
  return {entries,mine,period:dates[period]};
}
