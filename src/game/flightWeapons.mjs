// Carry the fraction of a frame missed by a held trigger. A released trigger,
// charging pause or slow frame must never bank a burst of overdue shots.
export function laserReady(player,dt,firing,rate) {
  const time=player.fireCd-dt;
  if (!firing || time>1e-8) {
    player.fireCd=Math.max(0,time);
    return false;
  }
  const level=player.laserLevel;
  const period=Math.max(.042,(level>=4 ? .08 : level===3 ? .085 : level===2 ? .105 : .115)/rate);
  player.fireCd=period+(player.fireCd>0 ? Math.max(-period*.95,time) : 0);
  return true;
}

export const signature={phantom:0x66bfff,titan:0xffb445,viper:0xa8ff64,aurora:0x62ffe5,eclipse:0xcd87ff};
export function laserTint(style,level) {
  if (style==='overdrive') return 0xffe466;
  if (style==='crimson') return 0xff4e76;
  if (style==='violet') return 0xb573ff;
  return signature[style] ?? (level>=4?0xffc844:level>=3?0x59c6ff:0x54ff9e);
}

// A single pulse alternates barrels. Three shots use a central emitter.
// Divide a four-shot volley into two pairs in the barrel's local frame.
export function laserOrigin(rig,origin,offset,count,side,out) {
  if (!rig.airframe) return out.copy(origin).setX(origin.x+offset);
  if (count===3 && offset===0) return out.copy(origin);
  const right=count===1 ? side : offset<0;
  const socket=rig.weaponPods[right?1:0].muzzle;
  if (count!==4) return socket.getWorldPosition(out);
  const delta=(Math.abs(offset)>2 ? .55 : -.55)*(right?-1:1);
  return socket.parent.localToWorld(out.copy(socket.position).setX(socket.position.x+delta));
}

export function rocketOrigin(rig,index,out) {
  const rail=rig.rails?.[index];
  return rail ? rail.getWorldPosition(out) : rig.noseAnchor.getWorldPosition(out);
}
