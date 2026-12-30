// A resumed flight keeps the difficulty of its current course.
function difficulty(wave) {
  return Math.min(1, Math.max(0, (wave - 1) / 15));
}

// One successful roll always yields exactly one item. Enemy class and squad
// clears affect the choice of item, never the probability of receiving one.
export const dropChance = wave => (31 - Math.min(16, Math.max(1, wave))) / 100;
const premium = new Set([
  'dreadwing', 'siegecarrier', 'frigate', 'skyraider', 'carrier', 'gunboat',
  'mech', 'aabattery', 'quadtank', 'trilobite', 'gunship', 'bomber', 'pod',
]);
const ambush = new Set(['kraken', 'silo', 'wyrm', 'scorpion', 'breacher', 'valkyrie', 'vanguard']);
const fighter = new Set([
  'skate', 'weaver', 'kestrel', 'scarab', 'nautilus',
  'phantom', 'harrier', 'skytalon', 'fighter', 'strafer', 'sniper', 'seeker', 'saucer', 'relaydrone', 'scout',
]);
const battery = new Set(['turret', 'flak', 'hovertank', 'launcher', 'cannon', 'shorecannon']);

export function killReward(wave, type, squadWipe, random = Math.random) {
  if (random() >= dropChance(wave)) return null;
  if (squadWipe || premium.has(type)) return 'premium';
  if (battery.has(type)) return 'tactical';
  if (ambush.has(type)) return random() < .72 ? 'tactical' : 'ring';
  // Preserve the old 46:32 tactical-to-ring split on fighters.
  if (fighter.has(type)) return random() < 46 / 78 ? 'tactical' : 'ring';
  return 'ring';
}

// Supply drops and dialogue can precede an attack on the same beat.
export function formationDue(events,index,now) {
  for (let i=index;i<events?.length;i++) {
    const event=events[i];
    if (event.t-now>=1.35) break;
    if (event.kind==='form' || event.kind==='taskforce') return true;
  }
  return false;
}

export const enemyReloadRate = wave => 1.20 + .16 * difficulty(wave);

// A heavy ship needs a predictable underside to duck below. Establish
// altitude on approach and keep the last part of the pass level.
export function carrierAltitude(z, station) {
  const u=Math.max(0,Math.min(1,(z+250)/158));
  return station+Math.max(0,85-station)*u*u*(3-2*u);
}

// Count only live crossfire on a short approach to the pilot. Spread the
// next reload when several salvos converge, without slowing rounds already
// fired or extending a cue that is visible at a muzzle.
export function nearbyRounds(pool,player,drift) {
  let count=0;
  for (const b of pool) {
    if (!b.active || b.deflected || b.targetWingmate) continue;
    const p=b.mesh.position, v=b.vel;
    const closing=v.z+drift;
    if (closing<=0 || p.z>=-20 || p.z<-20-closing*1.15) continue;
    const t=(-20-p.z)/closing;
    const x=p.x+(v.x+.5*b.curveX*t)*t-player.x;
    const y=p.y+(v.y+.5*b.gravity*t)*t-player.y;
    const width=b.homing ? 48:32;
    if (x*x+y*y>width*width) continue;
    if (++count>=5) break;
  }
  return count;
}

export function crossfireRate(pool,player,drift,constrained) {
  return reloadForPressure(nearbyRounds(pool,player,drift),constrained);
}

export function reloadForPressure(count,constrained) {
  if (count<(constrained?3:5)) return 1;
  return constrained ? .46 : .63;
}

// Aim a little ahead of the target without tracking an evasive turn forever.
export function leadTime(distance, speed, wave, multiplier = 1) {
  const flight = distance / speed;
  return Math.min(flight, (.30 + .08 * difficulty(wave)) * multiplier);
}
