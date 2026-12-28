import { isCheckpoint, loadCheckpoints, saveCheckpoint } from '../game/checkpoints.js';
import { WAVES } from '../game/waves.js';
import { computeBuildStats } from '../game/upgrades.js';
import { courseName } from '../world/course.mjs';

const $ = id => document.getElementById(id);
const waveLabel = row => 'WAVE ' + String(row.clearedWave + 1).padStart(2, '0');
const veteran = row => row.mode === 'afterburner';

export class SortieMenu {
  constructor(repository) {
    this.repository = repository;
    this.slots = [];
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
    const saving = this.saving = saveCheckpoint(this.repository, game).catch(() => false);
    saving.then(ok => {
      if (this.saving !== saving || game.state !== 'waveclear' || next !== game.wave + 1) return;
      status.classList.toggle('failed', !ok);
      status.textContent = ok ? `✓ CHECKPOINT SAVED  ·  WAVE ${next}` : 'CHECKPOINT NOT SAVED';
    });
  }

  refresh(unlocked) {
    const read = async () => {
      if (this.saving) await this.saving;
      return loadCheckpoints(this.repository);
    };
    const loading = this.loading = read().catch(() => null);
    loading.then(rows => {
      if (loading !== this.loading) return;
      this.loading = null;
      this.slots = (rows ?? []).filter(row => unlocked || !veteran(row));
      this.latest = this.selected = this.slots[0];
      this.slots.sort((a,b) => a.clearedWave - b.clearedWave || veteran(a) - veteran(b));
      const hint = $('title-checkpoint');
      hint.classList.remove('hidden');
      hint.textContent = this.selected ? `CONTINUE AVAILABLE  ·  ${waveLabel(this.selected)}${veteran(this.selected) ? ' +' : ''}`
        : rows ? 'AUTOSAVE AFTER WAVES 5, 10, 15, 20 & 25' : 'SAVE DATA UNAVAILABLE';
    });
  }

  open(unlocked) {
    const slots = $('save-slots');
    slots.replaceChildren();
    slots.classList.toggle('hidden', this.slots.length < 2);
    for (const row of this.slots) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = waveLabel(row) + (veteran(row) ? ' +' : '');
      button.addEventListener('click', () => this.select(row));
      slots.append(button);
    }
    $('mode-continue').classList.toggle('hidden', !this.selected);
    $('mode-ace').classList.toggle('hidden', !unlocked);
    $('mode-screen').classList.toggle('has-save', !!this.selected);
    $('mode-help').textContent = this.slots.length > 1 ? '← / →  OR  LB / RB   ·   CHANGE CHECKPOINT' : '';
    $('title-screen').inert = true;
    $('mode-screen').classList.remove('hidden');
    if (this.selected) this.select(this.selected);
    else $('mode-new').focus({preventScroll:true});
  }

  select(row) {
    this.selected = row;
    const wave = row.clearedWave + 1;
    const button = $('mode-continue');
    const build = computeBuildStats(row.upgradeRanks, row.ringMaxHpBonus);
    button.style.setProperty('--course-art', `url('../assets/concept/zone_${WAVES[wave].zone.id}.jpg')`);
    $('save-course').textContent = `${waveLabel(row)}  ·  ${courseName(wave)}${veteran(row) ? '  ·  Afterburner+' : ''}`;
    $('save-stats').textContent = `${row.score.toLocaleString('en-US')} PTS  ·  SHIELD ${Math.ceil(row.hp)}/${build.maxHp}  ·  LIVES ${row.lives}`;
    this.slots.forEach((s,i) => $('save-slots').children[i].setAttribute('aria-pressed', String(s === row)));
    button.focus({preventScroll:true});
  }

  cycle(step) {
    const n = this.slots.length;
    if (n > 1) this.select(this.slots[(this.slots.indexOf(this.selected) + step + n) % n]);
  }

  close() {
    $('mode-screen').classList.add('hidden');
    $('title-screen').inert = false;
    this.selected = this.latest;
  }
}
