import { CRUISE } from '../game/drive.mjs';
import { wallTime } from '../game/ordnance.mjs';
import { flightRoute } from './route.mjs';

export const facilities = {
  relay:   { name:'RADAR RELAY',     hp:7,  score:1800, tint:0x85f6ff },
  battery: { name:'CLIFF BATTERY',  hp:10, score:2200, tint:0xff6840 },
  depot:   { name:'ARMS DEPOT',     hp:12, score:2600, tint:0xffba36 },
};
const kinds = Object.keys(facilities);

// Slots are distances down the rail, not timers. Use the open stretches
// between portals and forks. Boss approaches have one short two-bank ambush.
export function outpostPlan(wave, spec) {
  const plan=[];
  function slot(section, s) {
    const i=plan.length, side=(i+wave)%2 ? -1 : 1;
    const type=kinds[(wave-1+i*(wave%2?1:2))%3], f=facilities[type];
    const deck=13+(wave*11+i*7)%10+(spec.zone.id==='belt'||spec.zone.id==='syzygy'?18:0);
    plan.push({wave,side,section,s,type,deck,hp:f.hp+Math.floor((wave-1)/8),
      score:Math.round(f.score*(1+.08*(wave-1)))});
  }
  if (spec.boss) {
    slot(2,86+wave%4*7);
    slot(2,192+wave%4*6);
    if (spec.bossAt>=21) slot(3,140);
  } else {
    slot(0,248+wave%4*7);
    for(let i=2;i*300+200<spec.length*CRUISE;i+=2) slot(i,145+(i*17+wave*41)%74);
  }
  return plan;
}

// Keep the core out of other collision hulls, even when a random set piece
// rolled on the same bank. Prefer an open diagonal from the inside shoulder.
// Resolve once, after the terrain and prop pools have settled for this sector.
export function locateOutpost(game,slot,origin) {
  const {side,section,deck,s}=slot;
  const route=flightRoute(game.zone.id,-section*300-s);
  const edge=Math.max(78,Math.min(132,side*route.center+route.halfWidth+19));
  const blockers=[];
  game.forEachWorldObstacle((x,y,z,r,h)=>blockers.push({x,y,z,r,h}),origin-290,origin+160);
  const search=section===0 || game.waveSpec.boss ? [0,-14,12] : [0,29,-29,52,-58,75];
  let best, loss=Infinity;
  for(const offset of search) {
    const depth=s+offset;
    if(depth>274 || depth<70)continue;
    for(const dx of [0,-14,16,-28,32,-46,46]) {
      const x=side*Math.max(76,Math.min(151,edge+dx));
      const pos={x,y:deck+8,z:origin-depth};
      const lane={x:x*.56,y:pos.y+4,z:pos.z+155};
      let cost=Math.abs(dx)*.07+Math.abs(offset)*.04;
      for(const b of blockers) {
        const d=Math.hypot(b.x-x,b.z-pos.z)-b.r;
        if(d<18 && Math.abs(b.y-pos.y)<b.h+13)cost+=200+(18-d)*10;
        if(d<30 && Math.abs(b.y-pos.y)<b.h+22)cost+=.9;
        if(wallTime(lane,pos,b.x,b.y,b.z,b.r+3,b.h+3,0)<=1)cost+=50;
      }
      if(cost<loss){ best=pos; loss=cost; }
      if(!cost)return pos;
    }
  }
  return best;
}

// A course wall or another installation can screen the target. The base's
// own apron remains solid, only the breakable receiver is excluded.
export function clearSight(game,from,site) {
  const p=site.mesh.position;
  if(game.terrain.traceCourse(from,p,.6))return false;
  let clear=true;
  game.forEachWorldObstacle((x,y,z,r,h,_d,object)=>{
    if(clear && object!==site && wallTime(from,p,x,y,z,r+.6,h+.6,0)<=1)clear=false;
  },Math.min(from.z,p.z),Math.max(from.z,p.z));
  return clear;
}
