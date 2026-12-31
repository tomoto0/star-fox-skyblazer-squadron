import { supportLane } from './ordnance.mjs';
import { routeAt } from '../world/route.mjs';

// The patrol director sees the actual course number. Enemy armour and
// ordinary gun cooldowns still use their independent Wave 16 ceiling.
export function lockChance(wave,ground) {
  const k=Math.min(1,Math.max(0,(wave-2)/21));
  return ground ? .58+.20*k : .38+.12*k;
}

export function availableWing(w) {
  return w && w.hp>0 && w.hidden<=0 && w.danger<=0 && w.mesh.visible;
}

export function lockLimit(w,wave) {
  return wave>=7 && w.hp>w.maxHp*.35 ? 2 : 1;
}

export function pickWing(wings,position,wave,random=Math.random) {
  let best=Infinity,target=null;
  for(const w of wings){
    if(!availableWing(w) || w.targetedBy>=lockLimit(w,wave))continue;
    const dz=w.z-position.z;
    if(dz<62 || dz>244 || Math.abs(w.x-position.x)>190)continue;
    // Spread locks across healthy pilots, favouring a fresh shield.
    // A weak one is still a target if no other approach is available.
    const shield=w.hp/w.maxHp;
    const cost=w.targetedBy*2+(shield<=.35 ? 4 : .65*(1-shield))+random();
    if(cost<best){target=w;best=cost;}
  }
  return target;
}

// Choose an open shoulder. Ground units must ride the same rail as the
// floor and cannot appear inside the apron of an optional outpost.
function clearStation(game,x,y,z) {
  let clear=true;
  game.forEachWorldObstacle((cx,cy,cz,r,h)=>{
    if(Math.abs(y-cy)<h+12 && (x-cx)**2+(z-cz)**2<(r+15)**2)clear=false;
  },z-16,z+16);
  return clear && !game.enemies.list.some(e=>{
    const p=e.mesh.position;
    return e.alive && !e.dying && Math.abs(p.z-z)<32 && Math.hypot(p.x-x,p.y-y)<28;
  });
}

// Add a single destroyable contact in a gap. The next interval starts
// on a successful spawn, so a long tunnel never builds a queue of raids.
export class WingRaids {
  constructor(){this.reset();}
  reset(){this.next=0;this.count=0;}

  update(game) {
    const {wave,waveTimer:t,waveSpec:spec,terrain,zone}=game;
    if(t<this.next || t<(wave<3?13:5) || t>(spec.boss?spec.bossAt:spec.length)-9)return;
    this.next=t+.48;
    if(game.hazards.imminent || game.enemies.list.length>=12 || game.enemies.queue.length>2 ||
        terrain.courseAt(-20,100) || terrain.passChunkAt(-20)?.userData.pass)return;
    const space=zone.id==='belt'||zone.id==='syzygy';
    const ground=!space && this.count%2===0;
    const type=ground ? (zone.id==='sea'?'shorecannon':wave<=4?'turret':
      ['flak','launcher','aabattery'][(wave+this.count)%3])
      : (wave<6?'lancer':(wave+this.count)%3?'fighter':'skytalon');
    const side=(wave+Math.floor(this.count/2))%2?-1:1;
    for(const z of [-258,-219,-291]){
      if(terrain.passChunkAt(z,24))continue;
      const route=routeAt(game,z);
      for(const s of [side,-side]){
        const x=route.center+s*Math.min(64,route.halfWidth*.73);
        const y=ground?0:38+13*s;
        if(!clearStation(game,x,y,z))continue;
        const w=pickWing(game.wingmates.list,{x,z},wave);
        if(!w)continue;
        game.enemies.spawn(type,{x,y,z,side:s,allyTarget:w,wingRaid:true,
          speed:ground?1:.74,fireCd:.93,hpMul:ground ? .84 : .66});
        this.count++;
        this.next=t+Math.max(8.2,15-wave*.33);
        return;
      }
    }
  }
}

// A follow-up belongs to the same shooter and the original target.
// Use the live muzzle, even if the battery has recoiled or switched port.
export function wingLane(game,e,w,muzzle) {
  return !!(e.alive && !e.dying && w===e.allyTarget && availableWing(w) &&
    game.state==='playing' && !game._pendingClear && !game.rival?.active && !game.boss &&
    w.z-muzzle.z>=50 && supportLane(game,w.mesh.position,muzzle,0,0,.65));
}
