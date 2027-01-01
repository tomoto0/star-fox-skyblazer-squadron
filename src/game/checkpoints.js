import { shipById } from './career.mjs';
import { computeBuildStats, createEmptyRanks, UPGRADE_MAP } from './upgrades.js';
import { FINAL_WAVE, FREE_THROUGH } from './waves.js';

const VERSION = 1;
const PILOTS = ['VEGA', 'NOVA', 'KIT'];
const SLOTS = [];
for (let wave = 5; wave < FINAL_WAVE; wave += 5) {
  SLOTS.push({ mode: 'standard', clearedWave: wave });
  SLOTS.push({ mode: 'afterburner', clearedWave: wave });
}

// The pre-armory save is separate from normal five-wave milestones.
const STORAGE_SLOTS = [...SLOTS, {mode:'standard',clearedWave:FREE_THROUGH},
  {mode:'afterburner',clearedWave:FREE_THROUGH}];

export function isCheckpoint(mode, wave) {
  return SLOTS.some(s => s.mode === mode && s.clearedWave === wave);
}

const key = ({ mode, clearedWave }) => `skyblazer-checkpoint-v${VERSION}:${mode}:${clearedWave}`;

// Guest saves use the same record format as signed-in pilots.
export class LocalCheckpointRepository {
  constructor(storage) {
    // Defer the browser getter until the operation. It can throw
    // when storage access is blocked, even before getItem or setItem.
    this.storage = storage;
  }

  async readAll() {
    const records = [];
    const storage = this.storage ?? globalThis.localStorage;
    for (const slot of STORAGE_SLOTS) {
      const raw = storage.getItem(key(slot));
      if (!raw) continue;
      try {
        const row = JSON.parse(raw);
        if (row?.mode === slot.mode && row.clearedWave === slot.clearedWave) records.push(row);
      } catch { /* Damage to one slot must not hide the others. */ }
    }
    return records;
  }

  // Delete synchronously before navigation can interrupt the game-over frame.
  // Only known save keys belong to this flight. Rankings and unlocks are separate.
  clear() {
    const storage = this.storage ?? globalThis.localStorage;
    for (const slot of STORAGE_SLOTS) storage.removeItem(key(slot));
    return true;
  }

  isCurrent(row) {
    try {
      const storage = this.storage ?? globalThis.localStorage;
      return JSON.parse(storage.getItem(key(row)))?.savedAt === row.savedAt;
    } catch { return false; }
  }

  async write(record) {
    const storage = this.storage ?? globalThis.localStorage;
    storage.setItem(key(record), JSON.stringify(record));
  }
}

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const level = (v, max) => Number.isFinite(v) && v >= 0 && v <= max;

export function validCheckpoint(row) {
  if (!object(row) || row.version !== VERSION || !(row.clearedWave===FREE_THROUGH
        ? row.pendingArmory===true && ['standard','afterburner'].includes(row.mode)
        : !row.pendingArmory && isCheckpoint(row.mode,row.clearedWave)) ||
      !count(row.savedAt, 8640000000000000) || !count(row.score) ||
      !count(row.lives, row.mode === 'standard' ? 3 : 4) || !count(row.ringMaxHpBonus, 80) ||
      !count(row.maxCombo) || !count(row.siphonKills) || typeof row.rollHinted !== 'boolean' ||
      !object(row.stats) || !['kills','shots','hits','rings'].every(k => count(row.stats[k])) ||
      !object(row.upgradeRanks) || !object(row.wingmates)) return false;
  for (const [id, rank] of Object.entries(row.upgradeRanks)) {
    if (!Object.hasOwn(UPGRADE_MAP, id) || !count(rank, UPGRADE_MAP[id].maxRank)) return false;
  }
  if (row.fighter !== undefined && !shipById(row.fighter)) return false;
  const build = computeBuildStats(row.upgradeRanks, row.ringMaxHpBonus, row.fighter);
  if (!level(row.hp, build.maxHp) || row.hp === 0 || !count(row.bombs, build.maxBombs) ||
      !level(row.meter, 100)) return false;
  return PILOTS.every(name => {
    const w = row.wingmates[name];
    return object(w) && level(w.hp, 100) && w.hp > 0 && level(w.hidden, 12) &&
      ['fireCd','bombCd','specialCd'].every(k => level(w[k], 60));
  });
}

export async function loadCheckpoints(repository) {
  const rows = await repository.readAll();
  const slots = new Map();
  for (const row of rows) {
    if (!validCheckpoint(row)) continue;
    const prev = slots.get(key(row));
    if (!prev || prev.savedAt < row.savedAt) slots.set(key(row), row);
  }
  return [...slots.values()].sort((a,b) => b.savedAt - a.savedAt || b.clearedWave - a.clearedWave);
}

// Capture before the first await, after the wave bonus. No live ship,
// projectile, DOM or mutable run objects cross the storage boundary.
export async function saveCheckpoint(repository, game) {
  if (game.state !== 'waveclear' || !isCheckpoint(game.runMode, game.wave)) return false;
  const row = captureFlight(game);
  return row ? (await repository.write(row)) !== false : false;
}

export function captureFlight(game) {
  if (game.state !== 'waveclear') return null;
  const row = {
    ...(game.wave === FREE_THROUGH ? {pendingArmory:true} : {}),
    ...(game.fighter ? {fighter:game.fighter} : {}),
    version: VERSION, mode: game.runMode, clearedWave: game.wave, savedAt: Date.now(),
    score: game.score, lives: game.lives, hp: game.hp,
    bombs: game.player.bombs, meter: game.player.meter,
    stats: { ...game.stats }, maxCombo: game.maxCombo, rollHinted: game._rollHinted,
    siphonKills: game._siphonKills, ringMaxHpBonus: game.ringMaxHpBonus,
    upgradeRanks: { ...game.upgradeRanks },
    wingmates: Object.fromEntries(game.wingmates.list.map(w => [w.name, {
      hp: w.hp, hidden: Math.max(0, w.hidden), fireCd: Math.max(0, w.fireCd),
      bombCd: Math.max(0, w.bombCd), specialCd: Math.max(0, w.specialCd),
    }])),
  };
  return validCheckpoint(row) ? row : null;
}

// Called between resetRun / wingmates.reset and the normal loadWave path.
// Temporary laser levels, overdrive and active combos start fresh per wave.
export function restoreCheckpoint(game, row) {
  if (!validCheckpoint(row) || game.runMode !== row.mode) throw new Error('Invalid checkpoint');
  game.wave = row.clearedWave + 1;
  game.score = row.score;
  game.lives = 1; // Pre-flight-23 saves can contain spare ships.
  game.maxCombo = row.maxCombo;
  game._rollHinted = row.rollHinted;
  game._siphonKills = row.siphonKills;
  game.ringMaxHpBonus = row.ringMaxHpBonus;
  game.upgradeRanks = Object.assign(createEmptyRanks(), row.upgradeRanks);
  game._recomputeBuild();
  game.hp = Math.min(game.maxHp ?? row.hp, row.hp);
  game.player.bombs = row.bombs;
  game.player.meter = row.meter;
  for (const k of ['kills','shots','hits','rings']) game.stats[k] = row.stats[k];
  for (const w of game.wingmates.list) {
    const saved = row.wingmates[w.name];
    for (const k of ['hp','hidden','fireCd','bombCd','specialCd']) w[k] = saved[k];
  }
}
