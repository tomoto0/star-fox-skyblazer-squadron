// Afterburner+ starts at Wave 13, so use the course number, not elapsed waves.
function difficulty(wave) {
  return Math.min(1, Math.max(0, (wave - 1) / 15));
}

// One roll per kill covers the entire old reward bundle, including squad
// bonuses. This preserves item weights and halves formerly guaranteed drops.
export const lootRetention = wave => .5 - .25 * difficulty(wave);
export const enemyReloadRate = wave => 1.20 + .16 * difficulty(wave);

// Aim a little ahead of the target without tracking an evasive turn forever.
export function leadTime(distance, speed, wave, multiplier = 1) {
  const flight = distance / speed;
  return Math.min(flight, (.30 + .08 * difficulty(wave)) * multiplier);
}
