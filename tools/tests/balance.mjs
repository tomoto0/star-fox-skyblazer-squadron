// node tools/tests/balance.mjs
import assert from 'node:assert/strict';
import { enemyReloadRate, leadTime, dropChance, killReward } from '../../src/game/balance.mjs';

assert.equal(dropChance(1), .30);
assert.equal(dropChance(16), .15);
assert.equal(dropChance(13), .18);
assert.equal(dropChance(20), .15);
assert.equal(leadTime(3, 60, 16), .05);
assert.equal(leadTime(150, 60, 1), .30);
assert.equal(leadTime(150, 60, 16), .38);
for (let wave = 1; wave <= 26; wave++) {
  assert.equal(dropChance(wave), (31 - Math.min(wave,16)) / 100);
  // Use the midpoints of 100 equal intervals to count actual successful
  // kills. No secondary chance, even on a squad wipe or a common drone.
  for (const type of ['drone', 'fighter', 'carrier', 'skate', 'weaver', 'turret', 'kraken', 'pod', 'unknown']) {
    for (const wipe of [false, true]) {
      let drops = 0;
      for (let i = 0; i < 100; i++) {
        const item = killReward(wave, type, wipe, () => (i + .5) / 100);
        if (item) drops++;
        if (item && wipe) assert.equal(item, 'premium');
      }
      assert.equal(drops, 31 - Math.min(wave,16), type);
      assert.equal(killReward(wave, type, wipe, () => dropChance(wave)), null);
    }
  }
  assert.ok(enemyReloadRate(wave) >= 1.2 && enemyReloadRate(wave) <= 1.36);
  if (wave > 16) {
    assert.equal(dropChance(wave), .15);
    assert.equal(enemyReloadRate(wave), enemyReloadRate(16));
  } else if (wave > 1) {
    assert.ok(dropChance(wave) < dropChance(wave - 1));
    assert.ok(enemyReloadRate(wave) > enemyReloadRate(wave - 1));
  }
}
console.log('Verified drop rates, cooldown scaling and aim prediction across Waves 1–26.');
