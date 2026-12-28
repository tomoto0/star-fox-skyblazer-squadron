// Afterburner+ starts at Wave 13, so use the course number, not elapsed waves.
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

export const enemyReloadRate = wave => 1.20 + .16 * difficulty(wave);

// Aim a little ahead of the target without tracking an evasive turn forever.
export function leadTime(distance, speed, wave, multiplier = 1) {
  const flight = distance / speed;
  return Math.min(flight, (.30 + .08 * difficulty(wave)) * multiplier);
}
