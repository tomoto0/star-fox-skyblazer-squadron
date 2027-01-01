import { computeBuildStats } from '../game/upgrades.js';

const stats={
  steering:['roll','Steering speed'], fireRateMul:['bolt','Laser fire rate'],
  shotRadiusMul:['cross','Hit radius vs. enemy fire'], maxHp:['guard','Shield capacity'],
  reflectRadMul:['roll','Deflection radius'], chargeDmgMul:['bolt','Missile damage'],
  chargeSpeedMul:['ring','Lock charge speed'], maxChargeLocks:['cross','Simultaneous locks'],
  boostRegenMul:['bolt','Boost recovery'], laserDmgMul:['bolt','Laser damage'],
  bossWeakMul:['cross','Boss weak-point damage'],
};

export const fighterImage=id=>'./assets/ui/fleet/'+id+'.png';

// Derive the callouts from the same starting loadout used in combat.
// HP and locks are additive. A smaller bullet contact radius is a benefit.
export function fighterReadout(ship) {
  const base=computeBuildStats();
  const current=computeBuildStats({},0,ship.id);
  if (ship.id==='skyblazer') return [
    ['guard','Shield capacity',base.maxHp+' HP'],
    ['cross','Simultaneous locks',String(base.maxChargeLocks)],
    ['bolt','Bomb capacity',String(base.maxBombs)],
  ];
  return Object.keys(ship.mods).map(key=>{
    const [mark,label]=stats[key];
    const flat=key==='maxHp'||key==='maxChargeLocks';
    const diff=flat ? current[key]-base[key] : Math.round(100*(current[key]/(base[key]??1)-1));
    const unit=key==='maxHp'?' HP':flat?'':'%';
    return [mark,label,(diff>0?'+':'−')+Math.abs(diff)+unit];
  });
}
