import { LocalCheckpointRepository, isCheckpoint, loadCheckpoints, saveCheckpoint } from '../game/checkpoints.js';
import { WAVE_ZONE } from '../world/palettes.js';
import { computeBuildStats } from '../game/upgrades.js';
import { courseName } from '../world/course.mjs';

const $ = id => document.getElementById(id);
const waveLabel = row => 'WAVE ' + String(row.clearedWave + 1).padStart(2, '0');
const veteran = row => row.mode === 'afterburner';

export class SortieMenu {
  constructor(repository) {
    this.repository = repository;
    this.selected = null;
    this.blocked = false;
  }

  // The local repository performs mutations before returning a promise.
  // Serialize asynchronous stores so a late write cannot revive a dead run.
  _mutate(action) {
    const run = async () => {
      try { return (await action()) !== false; }
      catch { return false; }
    };
    const result = this.saving = this.saving && !(this.repository instanceof LocalCheckpointRepository)
      ? this.saving.then(run) : run();
    result.then(() => { if (this.saving === result) this.saving = null; });
    return result;
  }

  canResume(row) {
    return !!row && row === this.selected && !this.blocked && this.repository.isCurrent?.(row) !== false;
  }

  discard() {
    this.loading = this.selected = this.receipt = null;
    this.blocked = false;
    // Local storage must be empty even if the page closes in this same tick.
    const clearing = this._mutate(() => this.repository.clear());
    clearing.then(ok => { if (this.lastClear === clearing) this.blocked = !ok; });
    this.lastClear = clearing;
    return clearing;
  }

  // A remote write can outlive the results screen. Only its own results
  // panel may show the receipt, and a new title read waits for that write.
  onClear(game) {
    const status = $('res-checkpoint');
    const eligible = isCheckpoint(game.runMode, game.wave);
    status.classList.toggle('hidden', !eligible);
    if (!eligible) return;
    status.classList.remove('failed');
    status.textContent = 'SAVING CHECKPOINT…';
    const next = game.wave + 1;
    const saving = this.receipt = saveCheckpoint({
      write: row => this._mutate(() => !this.blocked && this.repository.write(row)),
    }, game).catch(() => false);
    saving.then(ok => {
      if (this.receipt !== saving || game.state !== 'waveclear' || next !== game.wave + 1) return;
      status.classList.toggle('failed', !ok);
      status.textContent = ok ? `✓ CHECKPOINT SAVED  ·  WAVE ${next}` : 'CHECKPOINT NOT SAVED';
    });
  }

  refresh(unlocked) {
    const read = async () => {
      if (this.saving) await this.saving;
      return this.blocked ? null : loadCheckpoints(this.repository);
    };
    const loading = this.loading = read().catch(() => null);
    loading.then(rows => {
      if (loading !== this.loading) return;
      this.loading = null;
      this.selected = rows?.find(row => unlocked || !veteran(row));
      const hint = $('title-checkpoint');
      hint.classList.remove('hidden');
      hint.textContent = this.selected ? `CONTINUE AVAILABLE  ·  ${waveLabel(this.selected)}${veteran(this.selected) ? ' +' : ''}`
        : rows ? 'ONE LIFE  ·  AUTOSAVE EVERY 5 WAVES' : 'SAVE DATA UNAVAILABLE';
    });
  }

  open(unlocked) {
    $('mode-continue').classList.toggle('hidden', !this.selected);
    $('mode-ace').classList.toggle('hidden', !unlocked);
    $('mode-screen').classList.toggle('has-save', !!this.selected);
    $('mode-help').textContent = this.selected
      ? 'NEW GAME OR CAMPAIGN DEFEAT ERASES THIS SAVE · AIR DUEL KEEPS IT'
      : 'CAMPAIGN · ONE LIFE · DEFEAT SENDS YOU BACK TO WAVE 1';
    $('title-screen').inert = true;
    $('mode-screen').classList.remove('hidden');
    if (this.selected) this._showSavedFlight(this.selected);
    else $('mode-new').focus({preventScroll:true});
  }

  _showSavedFlight(row) {
    this.describeSave(row);
    $('mode-continue').focus({preventScroll:true});
  }

  describeSave(row) {
    const wave = row.clearedWave + 1;
    const button = $('mode-continue');
    const build = computeBuildStats(row.upgradeRanks, row.ringMaxHpBonus, this.fighter ?? row.fighter);
    const zone = WAVE_ZONE[wave];
    const art = zone && ['sea','gorge','ember','dune','ice','syzygy'].includes(zone.id)
      ? 'zone_'+zone.id : 'menu_sortie';
    button.style.setProperty('--course-art', "url('../assets/concept/"+art+".jpg')");
    $('save-course').textContent = `${waveLabel(row)}  ·  ${zone ? courseName(wave) : 'FULL GAME'}${veteran(row) ? '  ·  Afterburner+' : ''}`;
    $('save-stats').textContent = `${row.score.toLocaleString('en-US')} PTS  ·  SHIELD ${Math.ceil(Math.min(row.hp,build.maxHp))}/${build.maxHp}  ·  ONE LIFE`;
  }

  close() {
    $('mode-screen').classList.add('hidden');
    $('title-screen').inert = false;
  }
}
