import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LocalCheckpointRepository, isCheckpoint, loadCheckpoints, restoreCheckpoint,
  saveCheckpoint, validCheckpoint,
} from '../../src/game/checkpoints.js';
import { computeBuildStats } from '../../src/game/upgrades.js';
import { WAVES, FINAL_WAVE } from '../../src/game/waves.js';

function run(wave, runMode = 'standard') {
  return {
    state:'waveclear', wave, runMode, lives:0, hp:42, score:12340, maxCombo:6,
    _rollHinted:true, _siphonKills:2, ringMaxHpBonus:10,
    player:{bombs:6, meter:32.75, laserLevel:4}, stats:{kills:87, shots:208, hits:93, rings:17},
    upgradeRanks:{aegis:1, novabomb:1, vampire:1}, overdriveT:3,
    wingmates:{list:['VEGA','NOVA','KIT'].map((name,i) => ({
      name, hp:47.5+i, hidden:i === 0 ? 2.25 : -0.03, fireCd:1.2, bombCd:7, specialCd:4,
    }))},
    _recomputeBuild() { this.build = computeBuildStats(this.upgradeRanks, this.ringMaxHpBonus); },
  };
}

test('only a completed milestone can replace its own save', async () => {
  const records = new Map();
  const storage = {
    getItem:k=>records.get(k) ?? null, setItem:(k,v)=>records.set(k,v),
  };
  const repo = new LocalCheckpointRepository(storage);
  for (let wave = 1; wave <= FINAL_WAVE; wave++) {
    const eligible = [5,10,15,20,25].includes(wave);
    assert.equal(isCheckpoint('standard', wave), eligible);
    assert.equal(isCheckpoint('afterburner', wave), eligible);
    if (eligible) assert.equal(WAVES[wave].boss, null);
    assert.equal(await saveCheckpoint(repo, run(wave)), eligible);
  }
  assert(!await saveCheckpoint(repo, {...run(5), state:'playing'}));
  assert(await saveCheckpoint(repo, run(15,'afterburner')));
  assert(await saveCheckpoint(repo, {...run(5),score:6789}));
  assert(await saveCheckpoint(repo, run(20,'afterburner')));
  assert.equal(records.size,7);
  const list = await loadCheckpoints(new LocalCheckpointRepository(storage));
  assert.equal(list.find(s=>s.clearedWave===5).score,6789);
  assert.equal(list.filter(s=>s.clearedWave===15).length,2);
  const key = [...records.keys()].find(k=>k.endsWith(':standard:5'));
  records.set(key,'invalid JSON');
  assert.equal((await loadCheckpoints(repo)).length,6);
  storage.setItem = () => { throw new Error('quota'); };
  await assert.rejects(saveCheckpoint(repo,run(10)),/quota/);
  assert.equal((await loadCheckpoints(repo)).length,6);
});

test('remote repository round-trip keeps the wave-clear snapshot independent of later play', async () => {
  let stored;
  const remote = {
    async write(row) { await Promise.resolve(); stored = JSON.stringify(row); },
    async readAll() { return [JSON.parse(stored)]; },
  };
  const g = run(10);
  const saving = saveCheckpoint(remote, g);
  g.stats.kills++;
  g.wingmates.list[0].hp = 100;
  g.upgradeRanks.aegis++;
  assert(await saving);
  const [row] = await loadCheckpoints(remote);
  assert(!('laserLevel' in row || 'overdriveT' in row));
  const next = run(1);
  next.stats = {};
  next.lives = 3;
  next.wingmates.list.reverse();
  restoreCheckpoint(next, row);
  assert.equal(next.wave,11);
  assert.equal(next.hp,42);
  assert.equal(next.lives,1);
  assert.equal(next.build.maxHp,135);
  assert.equal(next.player.bombs,6);
  assert.equal(next.player.meter,32.75);
  assert.equal(next.stats.kills,87);
  assert.equal(next.wingmates.list[2].hp,47.5);
  assert.equal(next.wingmates.list[2].hidden,2.25);
  assert.equal(next.wingmates.list[0].hidden,0);
  next.upgradeRanks.aegis++;
  next.stats.kills++;
  assert.equal(row.upgradeRanks.aegis,1);
  assert.equal(row.stats.kills,87);
  assert.throws(()=>restoreCheckpoint(run(13,'afterburner'),row));
});

test('unknown versions and invalid records cannot become a continue option', async () => {
  let saved;
  await saveCheckpoint({write:row=>{saved=row;}},run(5));
  const bad = [{version:2}, {clearedWave:7}, {mode:'unknown'}, {hp:136},
    {lives:-1}, {bombs:7}, {meter:Infinity}, {stats:{}}, {wingmates:{}}, {score:NaN},
    {upgradeRanks:{aegis:4}}, {upgradeRanks:{constructor:1}}, {upgradeRanks:{unknown:1}}]
    .map(patch=>({...saved,...patch}));
  bad.push(null,{});
  for (const row of bad) assert(!validCheckpoint(row));
  const newer = {...saved,savedAt: saved.savedAt+1,score:100};
  const list = await loadCheckpoints({async readAll(){return [newer,...bad,saved];}});
  assert.deepEqual(list,[newer]);
  assert(!await saveCheckpoint({write:async()=>false},run(10)));
});

test('defeat clears both modes immediately, but preserves unrelated storage', async () => {
  const records = new Map([['ranking','kept'], ['settings','on']]);
  const repo = new LocalCheckpointRepository({
    getItem:k=>records.get(k), setItem:(k,v)=>records.set(k,v), removeItem:k=>records.delete(k),
  });
  for (const mode of ['standard','afterburner']) {
    for (const wave of [5,10,15,20,25]) assert(await saveCheckpoint(repo,run(wave,mode)));
  }
  const [row] = await loadCheckpoints(repo);
  assert(repo.isCurrent(row));
  const { SortieMenu } = await import('../../src/ui/sortie.js');
  const menu = new SortieMenu(repo);
  assert(!menu.canResume(null));
  menu.selected = row;
  assert(menu.canResume(row));
  const cleared = menu.discard();
  assert(!menu.selected);
  assert(!menu.canResume(row));
  assert(!repo.isCurrent(row));
  assert.deepEqual([...records], [['ranking','kept'], ['settings','on']]);
  assert(await cleared);
  assert.deepEqual(await loadCheckpoints(repo), []);
});

test('discard follows in-flight cloud writes and precedes a fresh flight', async () => {
  const { SortieMenu } = await import('../../src/ui/sortie.js');
  const events = [];
  const menu = new SortieMenu({ async clear() { events.push('clear'); } });
  let end;
  menu._mutate(() => new Promise(resolve => { end = () => { events.push('old'); resolve(); }; }));
  const discarded = menu.discard();
  const fresh = menu._mutate(() => events.push('new'));
  end();
  assert(await discarded);
  assert(await fresh);
  assert.deepEqual(events,['old', 'clear', 'new']);
  assert(!menu.blocked);
  menu.repository.clear = async () => false;
  assert.equal(await menu.discard(),false);
  assert(menu.blocked);
});
