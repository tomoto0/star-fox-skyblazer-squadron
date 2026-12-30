import { crossingPose, wildDirection } from './migration.mjs';

// Hazard positions are keyed to distance, not the formation clock. Only
// even sections contain a geological trap. Wildlife also uses the open
// third section of the final boss approach.
// "ahead" is the distance between the encounter plane and the pilot.
export const hazards={
  geyser: {label:'GEYSER', hint:'CLIMB OR BANK', radius:13, damage:12, tint:0x7bfffc, jet:true},
  rock:   {label:'ROCKFALL', hint:'MOVE SIDEWAYS', radius:15, damage:17, jet:false, tint:0xffbd64},
  magma:  {label:'MAGMA VENT', hint:'CLEAR THE PLUME', radius:16, damage:19, tint:0xff6b26, jet:true},
  meteor: {label:'METEOR', hint:'DODGE THE CORE', radius:13, damage:18, jet:false, tint:0xff8d53},
};
const stages={
  4:'geyser',5:'geyser',7:'magma',8:'magma',10:'rock',11:'rock',
};
fullGame: Object.assign(stages,{
  13:'magma',15:'meteor',17:'geyser',19:'rock',20:'meteor',
  22:'geyser',23:'rock',24:'magma',25:'meteor',26:'meteor',
});
const lanes=[0,24,-18,9,-37,31,-8,14,-28,20];
const levels=[39,57,26,51,24,42,64,32];

// The first warning has at least 155 units (~1.65 s at maximum boost).
// Earlier zones introduce a single hazard at a time in the open reaches.
export function hazardPlan(wave,ordinal,portal=null) {
  if(ordinal<0 || ordinal%2 || !stages[wave])return [];
  const j=ordinal/2;
  if(wave<22 && j%3!==1 || wave===26 && j!==1)return [];
  const kind=stages[wave];
  const shape=hazards[kind];
  const x=lanes[j%lanes.length];
  const y=shape.jet ? (kind==='magma'?80:60)+j%3*7 : levels[j%levels.length];
  const s=j===0?226:154;
  const radius=shape.radius*(wave<22?.81:1);
  const a={kind,shape,s,x,y,radius,side:j%2?-1:1};
  // Keep plumes and falling rocks away from the rim of a live gate.
  // The original encounter plane was only four units from the ring.
  // Leave a clear shoulder on the inside of the next turn, with at
  // least 0.9 seconds to line up even at maximum boost.
  if (portal) {
    a.s=-portal.z-96;
    a.x=portal.x+(x<portal.x?-1:1)*(radius+18);
  }
  if(wave<22 || wave===26 || j%3!==2)return [a];
  // Alternating pairs leave a lane in the middle at both heights.
  return [{...a,x:-39,s:103},{...a,x:39,y:shape.jet?y-14:87-y,s:211,side:-a.side}];
}

const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(n){const x=clamp(n);return x*x*(3-2*x);}

// z remains local to the parent section. The cinder and rock follow
// parabolas, crossing their marked point exactly at the encounter plane.
export function hazardPose(a,ahead,out) {
  if(a.shape.wild)return crossingPose(a,ahead,out);
  const {kind,x,y,radius,side}=a;
  out.x=x;out.y=y;out.r=radius;out.z=-20-ahead;
  if(a.shape.jet){
    const power=smooth((129-ahead)/83)*(1-smooth((-ahead-31)/44));
    out.y=power*y;
    out.r=radius*(.48+.52*power);
  }else if(kind==='rock'){
    const t=Math.max(0,1-ahead/127);
    out.y=150-(150-y)*t*t;
    out.x=x+side*9*(1-t);
  }else{
    out.y=y+.79*ahead-.00068*ahead*ahead;
    out.x=x+side*1.02*ahead;
  }
  return out;
}

// Rail shots are fast and do more damage than an ordinary bolt. Check the
// projected arrival, including the same forward drift as Projectiles.update.
export function clearRailWindow(slots,depth,lateral,scroll,speed){
  if(depth<52)return false;
  const arrival=depth/(speed*depth/Math.hypot(depth,lateral)+scroll*.35);
  // Even at maximum boost allow a roll input after the muzzle flash.
  if (arrival<.37) return false;
  for(const {event,ahead} of slots){
    if(event && Math.abs(ahead-scroll*arrival)<event.radius+3+scroll*.22)return false;
  }
  return true;
}

// Do not light CLEAR just as the pilot is banking into a jet. Predict a
// short coast, capped at the time remaining before the impact plane.
export function approachDirection(slot,player) {
  const a=slot.event;
  const now=hazardDirection(a,player.x,player.y);
  if (now!=='◎' || slot.ahead<=0) return now;
  const lead=Math.min(.23,slot.ahead/Math.max(1,slot.scroll));
  const x=player.x+(player.vx??0)*lead, y=player.y+(player.vy??0)*lead;
  const future=hazardDirection(a,x,y);
  if (future==='◎') return now;
  if (a.shape.wild)return future;
  if (a.shape.jet && player.y>a.y+7) return '↑';
  return player.x>a.x?'→':'←';
}

// Allow for the lateral travel of a meteor across the contact interval.
export function hazardDirection(a,x,y){
  if(a.shape.wild)return wildDirection(a,x,y);
  const dx=x-a.x, dy=y-a.y;
  const width=a.radius+(a.kind==='meteor'?13:7);
  if(Math.abs(dx)>width)return '◎';
  if(a.shape.jet){
    if(dy>7)return '◎';
    if(dy> -12 && Math.abs(dx)<width*.55)return '↑';
  }else if(Math.abs(dy)>a.radius+27)return '◎';
  return (dx===0 ? a.side : dx)>0?'→':'←';
}

// A convex cylinder clips a time interval in XZ and in Y independently.
// The full jet is open from 46 units ahead to 31 behind. A reachable
// pilot never enters the smaller, growing stem before this interval.
const start={},end={};
export function hazardContact(a,before,after,x0,y0,z0,x1,y1,z1,pad=2.3) {
  const r=a.radius+pad;
  if(Math.min(z0+20+before,z1+20+after)>r||Math.max(z0+20+before,z1+20+after)<-r)return false;
  hazardPose(a,before,start);hazardPose(a,after,end);
  const x=x0-start.x, y=y0-start.y, z=z0-start.z;
  const dx=x1-end.x-x,dy=y1-end.y-y,dz=z1-end.z-z;
  if(!a.shape.jet) {
    const t=clamp(-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1));
    return Math.hypot(x+dx*t,y+dy*t,z+dz*t)<=r;
  }
  // Include the changing top and radius when a wingmate arrives early.
  let lo=0,hi=1;
  if(dy>0)hi=Math.min(hi,(pad-y)/dy);
  else if(dy<0)lo=Math.max(lo,(pad-y)/dy);
  else if(y>pad)return false;
  if(hi<lo || Math.max(y0,y1)<-pad || Math.max(start.y,end.y)<1)return false;
  const sr=start.r+pad, dr=end.r-start.r;
  const a2=dx*dx+dz*dz-dr*dr, b=x*dx+z*dz-sr*dr, c=x*x+z*z-sr*sr;
  const t=a2>0?Math.max(lo,Math.min(hi,-b/a2)):b*2+a2*(hi+lo)>0?lo:hi;
  return (a2*t+2*b)*t+c<=0;
}
