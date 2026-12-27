// node tools/tests/balance.mjs
import assert from 'node:assert/strict';
import { enemyReloadRate, leadTime, lootRetention } from '../../src/game/balance.mjs';

assert.equal(lootRetention(1), .5);
assert.equal(lootRetention(16), .25);
assert.equal(lootRetention(13), .3);
assert.equal(lootRetention(20), .25);
assert.equal(leadTime(3, 60, 16), .05);
assert.equal(leadTime(150, 60, 1), .30);
assert.equal(leadTime(150, 60, 16), .38);
for (let wave = 1; wave <= 16; wave++) {
  assert.ok(enemyReloadRate(wave) >= 1.2 && enemyReloadRate(wave) <= 1.36);
  if (wave > 1) {
    assert.ok(lootRetention(wave) < lootRetention(wave - 1));
    assert.ok(enemyReloadRate(wave) > enemyReloadRate(wave - 1));
  }
}
console.log('Verified drop rates, cooldown scaling and aim prediction across Waves 1–16.');
