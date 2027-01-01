// Deterministic regression pilot. It observes both positions and steers
// every third of a second. Its win rate is not a human difficulty estimate.
import {Vector3} from 'three';
import {DuelMatch} from '../src/duel/match.mjs';
import {pointAt,terrainAhead} from '../src/duel/flight.mjs';
import {atoll,arenas,levels} from '../src/duel/arenas.mjs';
import {paidArena} from '../server/arenas.mjs';
import {SHIPS} from '../src/game/career.mjs';

const direction=new Vector3(),aim=new Vector3();
function chase(m,i){
  const p=m.pilot,e=m.ace,distance=p.pos.distanceTo(e.pos);
  aim.copy(e.pos).addScaledVector(e.vel,distance/520+.15);
  aim.x+=Math.sin(i*.04)*8;
  aim.y+=Math.cos(i*.072)*11;
  const input=pointAt(p,aim,{});
  const facing=p.forward.dot(direction.subVectors(e.pos,p.pos).normalize());
  input.shoot=true;
  input.lock=p.lock<1&&distance>68;
  input.boosting=distance>400&&p.meter>12;
  input.braking=facing<0&&p.meter>20;
  if(!p.rollCd&&p.flash>0)input.roll=i%20?1:-1;
  if(terrainAhead(p,m.map,1.8,13)<=1){
    input.y=1;input.x=.51;input.braking=true;input.boosting=false;
  }
  return input;
}

function simulate(arena,id,level){
  const m=new DuelMatch(arena==='atoll'?atoll():paidArena(arena),id,level);
  const p=m.pilot,e=m.ace;
  let input,first=0,lost=0,longest=0,radius=0,quiet=0,stalemate=0;
  for(let i=0;i<=211*30&&!m.result;i++){
    if(i%10===0)input=chase(m,i);
    const shields=p.hp+e.hp;
    m.advance(1/30,input);
    input.roll=0;
    if(!first&&p.hp+e.hp<shields)first=m.time;
    quiet=shields===p.hp+e.hp?quiet+1/30:0;
    stalemate=Math.max(stalemate,quiet);
    lost=m.sight?0:lost+1/30;
    longest=Math.max(lost,longest);
    for(const s of [p,e]){
      const r=m.map.base==='space'?s.pos.length():Math.hypot(s.pos.x,s.pos.z);
      radius=Math.max(radius,r/m.map.radius);
      if(![s.hp,s.meter,s.pos.y,r,s.q.length()].every(Number.isFinite))throw Error('Invalid flight state');
    }
  }
  if(!m.result||radius>1.01)throw Error([arena,id,level,m.result,radius].join(' '));
  return {arena,ship:id,level:levels[level],result:m.result,seconds:+m.time.toFixed(1),
    firstHit:+first.toFixed(1),longestBreak:+stalemate.toFixed(1),lostSight:+longest.toFixed(1),
    playerCrashes:p.crashes,rivalCrashes:e.crashes,playerHits:p.hits,rivalHits:e.hits};
}

const results=[];
for(const arena of arenas)for(const ship of SHIPS)for(const level of levels.keys()){
  results.push(simulate(arena.id,ship.id,level));
}
if(process.argv.includes('--json'))console.log(JSON.stringify(results));
else{
  console.table(results);
  console.table(levels.map(level=>{
    const rows=results.filter(row=>row.level===level);
    return {level,duels:rows.length,wins:rows.filter(row=>row.result==='VICTORY').length,
      meanSeconds:+(rows.reduce((sum,row)=>sum+row.seconds,0)/rows.length).toFixed(1),
      timeouts:rows.filter(row=>row.seconds>=180).length};
  }));
}
