import { laserReady, laserOrigin, rocketOrigin, laserTint } from './flightWeapons.mjs';
import { CRUISE as BASE_SCROLL, advanceDrive, resetDrive } from './drive.mjs';
import { ramDistance, resolveObstacle, WingSweep } from './contact.mjs';
import { supportDamage } from './support.mjs';
import { incomingShot, closestSquared, intercepts, clipWorldShot, detonateCharge } from './ordnance.mjs';
import { DEFLECTION } from './deflection.mjs';
import { briefings, radio, lossCall, lessons, lessonHint, lessonCue } from '../core/radio.mjs';
import { FlightRadio } from '../core/flightRadio.mjs';
import { DamageEffects } from '../refit/damageEffects.mjs';
import { locateStrike, surface } from './breakup.mjs';
import { WaterMirror } from '../world/waterMirror.mjs';
import { courseName } from '../world/course.mjs';
import { killReward, patrolDamage } from './balance.mjs';
import { EndingMovie } from '../ui/endingMovie.js';
import { weakDamage } from '../entities/volley.mjs';
import { BossArsenal } from '../entities/bossArsenal.mjs';
import { sweptContact } from '../core/util.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { Input } from '../core/input.js';
import { audio } from '../core/audio.js';
import { Particles } from '../core/particles.js';
import { Debris } from '../core/debris.js';
import { clamp, damp, rand, pick, _v1, _v2, _v3 } from '../core/util.js';
import { Sky } from '../world/sky.js';
import { Terrain } from '../world/terrain.js';
import { Props } from '../world/props.js';
import { Atmosphere } from '../world/atmosphere.js';
import { WAVE_ZONE, ZONES } from '../world/palettes.js';
import { Player, PLAYER_Z } from '../entities/player.js';
import { Projectiles } from '../entities/projectiles.js';
import { Enemies } from '../entities/enemies.js';
import { Pickups } from '../entities/pickups.js';
import { Wingmates } from '../entities/wingmates.js';
import { RivalDuel } from '../entities/rival.js';
import { BOSS_BY_WAVE } from '../entities/bosses.js';
import { Outposts } from '../world/outposts.mjs';
import { HazardField } from '../world/hazards.mjs';
import { WAVES, FINAL_WAVE, FREE_THROUGH } from './waves.js';
import { createEmptyRanks, computeBuildStats, rollUpgradeChoices, formatUpgradeBadges } from './upgrades.js';
import { Hud } from '../ui/hud.js';
import { LeaderboardStore, formatRankScore, sanitizePilotName } from '../core/leaderboard.js';
import { LocalCheckpointRepository, restoreCheckpoint, captureFlight } from './checkpoints.js';
import { SortieMenu } from '../ui/sortie.js';

const CLEAR_DATA_KEY = 'skyblazer-squadron-clear-data-v1';
const SETTINGS_KEY = 'skyblazer-settings-v1';
const $ = (id) => document.getElementById(id);

export class Game {
  constructor(canvas, { checkpointRepository = new LocalCheckpointRepository(), access = null } = {}) {
    this.access = access;
    /* ---------- renderer ---------- */
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Post-processing scales with pixel count. 1.5 remains crisp on Retina
    // displays yet avoids the 36% extra fill cost of the previous 1.75 cap.
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x8f4a5e, 260, 1150);
    this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 3400);
    this.camera.position.set(0, 12, 14);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // The offscreen scene bypasses the default framebuffer's MSAA. Resolve
    // thin silhouettes in display space, leaving the HTML HUD unaffected.
    this.fxaa = new ShaderPass(FXAAShader);
    this.fxaa.setSize = (w, h) => this.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
    this.composer.addPass(this.fxaa);
    // Bloom is intentionally softer than the main scene. Its internal targets
    // can run below native resolution with no loss of HUD or geometry sharpness.
    this._bloomScale = 0.72;
    this._resizeBloom = () => {
      this._pausedFrame = false;
      const s = this.renderer.getPixelRatio() * this._bloomScale;
      this.bloom.setSize(Math.max(1, Math.round(innerWidth * s)), Math.max(1, Math.round(innerHeight * s)));
    };
    this._resizeBloom();

    /* ---------- lights ---------- */
    this.hemi = new THREE.HemisphereLight(0xffb08a, 0x1c2a55, 0.85);
    this.scene.add(this.hemi);
    this.dirLight = new THREE.DirectionalLight(0xffd9a0, 1.6);
    this.dirLight.position.set(30, 60, -40);
    this.scene.add(this.dirLight);
    // soft fill from behind the camera so the player ship reads clearly
    this.fillLight = new THREE.DirectionalLight(0xbfd4ff, 0.55);
    this.fillLight.position.set(0, 26, 80);
    this.scene.add(this.fillLight);
    // enemy-only fill (layer 1): keeps dark hulls readable in dusky zones —
    // every enemy/boss mesh enables layer 1, scenery stays untouched
    this.enemyFill = new THREE.DirectionalLight(0xfff0dc, 0.3);
    this.enemyFill.position.set(0, 50, 70);
    this.enemyFill.layers.set(1);
    this.scene.add(this.enemyFill);
    // dynamic combat point light: casts fiery orange / cyan explosion flashes onto hulls & canyon walls
    this.fxLight = new THREE.PointLight(0xff9c44, 0, 210, 1.35);
    this.scene.add(this.fxLight);
    this._fxLightDecay = 10;

    /* ---------- systems ---------- */
    this.input = new Input(canvas);
    // Reparent these shared pools as a unit for free flight. They contain
    // no campaign actors, checkpoints or scroll state.
    this.sceneryPool=new THREE.Group();
    this.scene.add(this.sceneryPool);
    this.sky = new Sky(this.sceneryPool);
    this.terrain = new Terrain(this.scene);
    this.waterMirror = new WaterMirror();
    this.terrain.reflectSky(this.sky.uniforms);
    this.hazards = new HazardField(this.scene);
    this.outposts = new Outposts();
    this.props = new Props(this.scene, this);
    this.atmosphere = new Atmosphere(this.scene);
    this.particles = new Particles(this.sceneryPool);
    this.debris = new Debris(this.scene);
    this.damageFX = new DamageEffects(this,audio.damage,PLAYER_Z);
    this.player = new Player(this.scene);
    this.wingSweep=new WingSweep(this.player.mesh.userData);
    this.proj = new Projectiles(this.scene);
    this.enemies = new Enemies(this.scene,this.terrain);
    this.pickups = new Pickups(this.scene, this.terrain);
    this.wingmates = new Wingmates(this.scene, this);
    this.wingmates.setVisible(false);
    this.rival = new RivalDuel(this.scene, this);
    this.hud = new Hud();
    this.flightRadio=new FlightRadio(this,cue=>audio.prepareSpeech(cue));
    this.hud.selectRecording=cue=>cue.id==='kit-roll' ? this.flightRadio.field.roll(cue) : cue;
    this.hud.onTransmissionEnd=cue=>{
      if (cue.event!=='loss') this.flightRadio.heard(cue);
      else if (this.state==='gameover') this._offerRankEntry('failed');
    };
    this.settings = this._loadSettings();
    fullGame: this.movie = new EndingMovie(this.settings, () => this._toggleMute());
    this._applySettings();
    this._deflectPopCd = 0;
    this._wasBoosting = false;
    this._wasBraking = false;

    // image-based sky reflections for the metal CC0 props/ships/debris
    // (MeshStandard); the cel-shaded world uses MeshToon and is unaffected.
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    this.scene.environmentIntensity = 0.65;
    this._envTarget = null;
    this._envKey = null;

    /* ---------- state ---------- */
    this.state = 'title';
    this.paused = false;
    this.timeScale = 1;
    this.shake = 0;
    this.camKick = 0;
    this.wave = 1;
    this.boss = null;
    this._chargeLock = null;
    this._chargeLocks = [];
    this._candidatesCache = [];
    this._aimTargets = new WeakMap();
    this._candidatesFrame = -1;
    this._frameNum = 0;
    this._waveClearTimer = null;
    this._waveClearFinish = null;
    this._waveClearElapsed = 0;
    this._fogTarget = { color: new THREE.Color(0x8f4a5e), near: 260, far: 1150 };
    this.runMode = 'standard';
    this.progress = this._loadProgress();
    if (access?.account.pilot?.checkpoint?.mode === 'afterburner') this.progress.afterburnerUnlocked = true;
    this.sortie = new SortieMenu(checkpointRepository);
    this.sortie.refresh(this.progress.afterburnerUnlocked);
    this.leaderboard = new LeaderboardStore();
    this._pendingRankRun = null;
    this._rankEntryOffered = false;
    this._lastRankedEntryId = null;

    // 4-tier graphics quality system with fast anti-freeze auto-guard.
    // Gameplay simulation always stays full-rate; visual budgets scale smoothly.
    this._qualityPresets = [
      { id: 'high',     name: 'HIGH',     pixelCap: 1.50, bloomScale: 0.66, post: true,  ambientHz: 30, drawDistance: 1500, fxBudget: 1.00, hazeCount: 26, motes: true,  fineWaves: true,  showProps: true,  dynamicLight: true },
      { id: 'balanced', name: 'BALANCED', pixelCap: 1.20, bloomScale: 0.52, post: true,  ambientHz: 24, drawDistance: 1320, fxBudget: 0.85, hazeCount: 16, motes: true,  fineWaves: true,  showProps: true,  dynamicLight: true },
      { id: 'fast',     name: 'FAST',     pixelCap: 1.00, bloomScale: 0.40, post: false, ambientHz: 18, drawDistance: 1080, fxBudget: 0.60, hazeCount: 8,  motes: true,  fineWaves: false, showProps: true,  dynamicLight: true },
      { id: 'lite',     name: 'LITE',     pixelCap: 0.85, bloomScale: 0.35, post: false, ambientHz: 12, drawDistance: 840,  fxBudget: 0.38, hazeCount: 0,  motes: false, fineWaves: false, showProps: true,  dynamicLight: false },
    ];
    // Modest CPU/mobile devices start at FAST (Bloom OFF) in Auto mode so frame 1 is silky-smooth.
    const modestHw = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || this.input.touch.capable;
    this._autoDefaultIndex = modestHw ? 2 : 1;
    this._qualityIndex = this._autoDefaultIndex;
    this._dynamicLightEnabled = true;
    this.performance = { emaMs: 16.7, highFor: 0, lowFor: 0, spikes: 0, cooldown: 0, changes: 0, perfUiCd: 0 };
    this._syncGraphicsMode(true);

    this.fighter = 'skyblazer';
    this.resetRun();
    this._refreshUnlockUI();
    // The initial menu is HTML. Build the requested course only on launch.
    this.zone = null;
    this._bindKeys();

    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
      this._resizeBloom();
    });
  }

  /* ================= performance quality & anti-freeze guard ================= */
  _syncGraphicsMode(initial = false) {
    if (!this._qualityPresets) return;
    const mode = this.settings?.graphicsMode ?? 'auto';
    if (mode === 'auto') {
      this._applyQuality(initial ? this._autoDefaultIndex : this._qualityIndex, true);
    } else {
      const idx = this._qualityPresets.findIndex((p) => p.id === mode);
      this._applyQuality(idx >= 0 ? idx : this._autoDefaultIndex, true);
    }
  }

  _applyQuality(index, initial = false) {
    this._qualityIndex = clamp(index | 0, 0, this._qualityPresets.length - 1);
    const q = this._qualityPresets[this._qualityIndex];
    this._bloomScale = q.bloomScale;
    this._dynamicLightEnabled = !!q.dynamicLight;
    if (!this._dynamicLightEnabled && this.fxLight) this.fxLight.intensity = 0;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixelCap));
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.fxaa.enabled = q.id === 'high';
    this.bloom.enabled = q.post;
    this._resizeBloom();
    this.terrain?.setAmbientRate(q.ambientHz);
    this.terrain?.setDrawDistance(q.drawDistance);
    this.terrain?.setWaterDetail(q.fineWaves);
    this.props?.setDrawDistance(q.drawDistance);
    this.props?.setEnabled(q.showProps);
    this.atmosphere?.setAmbientRate(q.ambientHz);
    this.atmosphere?.setDetail({ hazeCount: q.hazeCount, motesEnabled: q.motes });
    this.particles?.setBudget(q.fxBudget);
    this.debris?.setBudget(q.fxBudget);
    if (!initial && this.state === 'playing') {
      this.hud.alert(`LIGHTWEIGHT GUARD // ${q.name}`, 1.6);
      this.performance.changes++;
    }
  }

  _updatePerformance(rawDt) {
    const p = this.performance;
    const ms = clamp(rawDt * 1000, 1, 120);
    p.emaMs += (ms - p.emaMs) * 0.10;
    p.perfUiCd -= rawDt;
    if (p.perfUiCd <= 0) {
      p.perfUiCd = 0.25;
      const q = this._qualityPresets[this._qualityIndex];
      const fps = clamp(1000 / Math.max(8, p.emaMs), 1, 144);
      const isAuto = (this.settings?.graphicsMode ?? 'auto') === 'auto';
      this.hud.setPerf(fps, q.name, isAuto, !!this.settings?.showPerf);
    }
    if ((this.settings?.graphicsMode ?? 'auto') !== 'auto') return;

    p.cooldown = Math.max(0, p.cooldown - rawDt);
    if (p.cooldown > 0) return;

    // Anti-freeze spike detector: 3 consecutive severe frame stalls drop quality immediately
    if (ms > 55) p.spikes++;
    else p.spikes = Math.max(0, p.spikes - 1);

    if (p.emaMs > 28) { p.highFor += rawDt; p.lowFor = 0; }
    else if (p.emaMs < 18.5) { p.lowFor += rawDt; p.highFor = 0; }
    else { p.highFor = Math.max(0, p.highFor - rawDt * 0.5); p.lowFor = 0; }

    if ((p.spikes >= 3 || p.highFor > 0.65) && this._qualityIndex < this._qualityPresets.length - 1) {
      this._applyQuality(this._qualityIndex + 1);
      p.highFor = 0; p.lowFor = 0; p.spikes = 0; p.cooldown = 2.0;
    } else if (p.lowFor > 6.0 && this._qualityIndex > this._autoDefaultIndex - 1 && this._qualityIndex > 0) {
      this._applyQuality(this._qualityIndex - 1);
      p.highFor = 0; p.lowFor = 0; p.spikes = 0; p.cooldown = 5.0;
    }
  }

  /** Auto-pause active gameplay if the player switches browser tabs */
  onTabHidden() {
    if(this.state==='duel')this.duel.pause();
    if (this.state === 'playing' && !this.paused) this._togglePause();
  }
  onContextLost() {
    if(this.state==='duel')this.duel.pause();
    this.hud.setContextLost(true);
    if (this.state === 'playing' && !this.paused) this._togglePause();
  }
  onContextRestored() {
    this.hud.setContextLost(false);
    this._releaseEnvironment();
    if(this.duel?.view){
      const view=this.duel.view,base=view.match.map.base;
      this._applyEnv(ZONES[base==='space'?'dune':base]);
      view.scene.environment=this.scene.environment;
    }else if (this.zone) this._applyEnv(this.zone);
    this._syncGraphicsMode(true);
  }

  /* ================= clear data / run management ================= */
  _loadProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLEAR_DATA_KEY) || '{}');
      return { afterburnerUnlocked: !!saved.afterburnerUnlocked, clears: Math.max(0, saved.clears | 0), bestScore: Math.max(0, saved.bestScore | 0), bestAccuracy: Math.max(0, saved.bestAccuracy | 0) };
    } catch { return { afterburnerUnlocked: false, clears: 0, bestScore: 0, bestAccuracy: 0 }; }
  }
  _saveProgress() {
    try { localStorage.setItem(CLEAR_DATA_KEY, JSON.stringify(this.progress)); } catch { /* private browsing may disable storage; the run still works */ }
  }
  _refreshUnlockUI() {
    const unlocked = !!this.progress?.afterburnerUnlocked;
    $('title-unlock')?.classList.toggle('hidden', !unlocked);
    if ($('title-foot')) $('title-foot').textContent = this.access && !this.access.full
      ? 'WAVES 1–12 FREE  ·  WAVES 13–26 IN THE FULL GAME'
      : unlocked
      ? 'WAVE 1 – 26  ·  10 COMBAT ZONES  ·  9 BOSSES  ·  AFTERBURNER+'
      : 'WAVE 1 – 26  ·  10 COMBAT ZONES  ·  9 BOSSES';
  }
  _showModeSelect(fromOpening = false) {
    if (this.sortie.loading) {
      this.sortie.loading.then(() => { if (this.state === 'title') this._showModeSelect(fromOpening); });
      return;
    }
    // Air Duel remains selectable even on a fresh profile.
    this.state = 'mode';
    this.sortie.open(this.progress.afterburnerUnlocked);
    audio.ui();
  }
  async _chooseMode(mode) {
    if (this.state !== 'mode') return;
    if(mode==='duel')return this.duel.open();
    const save = mode === 'continue' ? this.sortie.selected : null;
    if (!save && mode !== 'standard' &&
        !(mode === 'afterburner' && this.progress.afterburnerUnlocked)) return;
    // Another tab may have ended this flight while the selection was open.
    if (save && this.sortie.repository.verify) {
      if (this._verifyingSave) return;
      this._verifyingSave = true;
      const current = await this.sortie.repository.verify(save).catch(()=>false);
      this._verifyingSave = false;
      if (this.state !== 'mode' || this.sortie.selected !== save) return;
      if (!current) {
        this._cancelMode();
        this.sortie.refresh(this.progress.afterburnerUnlocked);
        return;
      }
    }
    if (save && !this.sortie.canResume(save)) {
      this._cancelMode();
      this.sortie.refresh(this.progress.afterburnerUnlocked);
      return;
    }
    audio.ui();
    this.startGame(save?.mode ?? mode, save);
  }
  _cancelMode() {
    if (this.state !== 'mode') return;
    this.sortie.close();
    this.state = 'title';
    audio.ui();
  }
  _openArchive() {
    if (!this.progress.afterburnerUnlocked || this.state !== 'title') return;
    this.state = 'archive';
    $('archive-record').textContent = `CLEAR RECORD // ${this.progress.clears} SORTIE${this.progress.clears === 1 ? '' : 'S'} // BEST ${String(this.progress.bestScore).padStart(6, '0')}`;
    $('archive-text').textContent = this.progress.clears > 1
      ? 'Echo analysis repeats the same final transmission: “Coast is clear. Bring everyone home.” The signal now carries four distinct wing signatures.'
      : 'A residual rift echo carries four formation signatures into a quiet sky. The final line is addressed to Bowie alone: “Bring everyone home.”';
    $('archive-screen').classList.remove('hidden');
    audio.blip();
  }
  async _openLeaderboard() {
    if (this.state !== 'title') return;
    await this.leaderboard.ready;
    this._lastRankedEntryId = null;
    this._renderLeaderboard();
    $('leaderboard-screen').classList.remove('hidden');
    $('leaderboard-screen').setAttribute('aria-hidden', 'false');
    this.state = 'leaderboard';
    audio.ui();
    setTimeout(() => $('leaderboard-close')?.focus(), 0);
  }

  _closeLeaderboard() {
    if (this.state !== 'leaderboard') return;
    audio.ui();
    this._returnToTitle();
  }

  _renderLeaderboard() {
    const body = $('leaderboard-body');
    const empty = $('leaderboard-empty');
    if (!body || !empty) return;
    body.replaceChildren();
    const entries = this.leaderboard.entries;
    $('leaderboard-count').textContent = `${entries.length} / 30 ENTRIES`;
    empty.classList.toggle('hidden', entries.length > 0);

    entries.forEach((entry, index) => {
      const row = document.createElement('tr');
      row.classList.add(`rank-${index + 1}`);
      if (entry.id === this._lastRankedEntryId) row.classList.add('is-new-record');
      const rank = document.createElement('td');
      const name = document.createElement('td');
      const score = document.createElement('td');
      const run = document.createElement('td');
      rank.textContent = `#${index + 1}`;
      name.textContent = entry.name;
      name.title = entry.name;
      score.textContent = formatRankScore(entry.score);
      run.textContent = entry.mode === 'afterburner' ? 'AFTER+' : entry.outcome === 'complete' ? 'CLEAR' : `W${entry.wave}`;
      row.append(rank, name, score, run);
      body.append(row);
    });
  }

  _makeRankRun(outcome) {
    const accuracy = this.stats.shots ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0;
    return {
      score: this.score,
      mode: this.runMode,
      outcome,
      wave: this.wave,
      kills: this.stats.kills,
      accuracy,
    };
  }

  async _offerRankEntry(outcome) {
    if (this._rankEntryOffered) return false;
    const expectedState = outcome === 'complete' ? 'victory' : 'gameover';
    const runStats = this.stats;
    await this.leaderboard.ready;
    if (this.stats !== runStats || this._rankEntryOffered || this.state !== expectedState) return false;
    const run = this._makeRankRun(outcome);
    if (!this.leaderboard.qualifies(run.score)) return false;

    this._rankEntryOffered = true;
    this._pendingRankRun = run;
    this.state = 'rank-entry';
    this.input.setTouchEnabled(false);
    const projectedRank = this.leaderboard.rankFor(run.score);
    $('rank-entry-score').textContent = String(run.score).padStart(6, '0');
    $('rank-entry-copy').textContent = `Projected local rank #${projectedRank}. Save a callsign on this device.`;
    const input = $('rank-entry-name');
    input.value = '';
    input.removeAttribute('aria-invalid');
    $('rank-entry-screen').classList.remove('hidden');
    $('rank-entry-screen').setAttribute('aria-hidden', 'false');
    audio.ui();
    setTimeout(() => input.focus(), 80);
    return true;
  }

  _dismissRankEntry() {
    if (this.state !== 'rank-entry') return;
    $('rank-entry-screen').classList.add('hidden');
    $('rank-entry-screen').setAttribute('aria-hidden', 'true');
    this._pendingRankRun = null;
    audio.ui();
    this._returnToTitle();
  }

  async _submitRankEntry() {
    if (this.state !== 'rank-entry' || !this._pendingRankRun) return;
    const input = $('rank-entry-name');
    const name = sanitizePilotName(input.value);
    if (!name) {
      input.setAttribute('aria-invalid', 'true');
      $('rank-entry-copy').textContent = 'CALLSIGN REQUIRED // Enter a name before registering the flight record.';
      audio.blip();
      input.focus();
      return;
    }

    const submit = $('rank-entry-submit');
    submit.disabled = true;
    const result = await this.leaderboard.submit(name, this._pendingRankRun);
    submit.disabled = false;
    if (!result) {
      input.setAttribute('aria-invalid', 'true');
      $('rank-entry-copy').textContent = 'RECORD COULD NOT BE SAVED // Storage may be unavailable. Try again or return to title.';
      audio.blip();
      return;
    }

    this._lastRankedEntryId = result.entry.id;
    this._pendingRankRun = null;
    $('rank-entry-screen').classList.add('hidden');
    $('rank-entry-screen').setAttribute('aria-hidden', 'true');
    this._renderLeaderboard();
    $('leaderboard-screen').classList.remove('hidden');
    $('leaderboard-screen').setAttribute('aria-hidden', 'false');
    this.state = 'leaderboard';
    audio.ui();
    setTimeout(() => $('leaderboard-table-wrap')?.focus(), 0);
  }

  _returnToTitle() {
    // The score, game-over and exit screens all converge here. No render
    // follows on the title, so nothing else will evict the last draw list.
    this._clearCombat();
    this.terrain.releaseStage();
    this.props.releaseStage();
    this.sky.releasePhotos();
    this._releaseEnvironment();
    this.waterMirror.releaseTarget();
    // Drop the full-resolution color/depth buffers while the menu is up.
    // Three re-allocates storage on first use, preserving passes and shaders.
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2,
      this.bloom.renderTargetBright, ...this.bloom.renderTargetsHorizontal,
      ...this.bloom.renderTargetsVertical]) target.dispose();
    this.zone = this.waveSpec = null;
    this.events = [];
    this.wingmates.setVisible(false);
    this.hud.setCourse(null);
    this.movie?.reset();
    audio.setMovie(false);
    $('gameover-screen').classList.add('hidden');
    $('victory-screen')?.classList.add('hidden');
    $('ending-screen')?.classList.add('hidden');
    $('pause-screen')?.classList.add('hidden');
    $('pause-screen')?.setAttribute('aria-hidden', 'true');
    $('leaderboard-screen').classList.add('hidden');
    $('leaderboard-screen').setAttribute('aria-hidden', 'true');
    $('rank-entry-screen').classList.add('hidden');
    $('rank-entry-screen').setAttribute('aria-hidden', 'true');
    $('upgrade-screen')?.classList.add('hidden');
    $('upgrade-screen')?.setAttribute('aria-hidden', 'true');
    this.hud.clearDialogue();
    this.hud.hide();
    this.input.setTouchEnabled(false);
    $('title-screen').classList.remove('hidden');
    this._refreshUnlockUI();
    this.sortie.refresh(this.progress.afterburnerUnlocked);
    this.state = 'title';
    audio.updateEngine(1,0,false,false);
    audio.playTrack('title');
  }

  _recomputeBuild() {
    this.build = computeBuildStats(this.upgradeRanks, this.ringMaxHpBonus, this.fighter);
    this.maxHp = this.build.maxHp;
    this.hp = Math.min(this.hp, this.maxHp);
    this.hud?.setUpgrades?.(formatUpgradeBadges(this.upgradeRanks), this.overdriveT);
  }

  resetRun() {
    const veteran = this.runMode === 'afterburner';
    this.score = 0; this.lives = 1;
    this.upgradeRanks = createEmptyRanks();
    this.ringMaxHpBonus = 0;
    this.overdriveT = 0;
    this._siphonKills = 0;
    this._upgradeChoices = [];
    this._upgradeNextWave = null;
    if (veteran) {
      // Veterans retain the higher laser ceiling and piercing module.
      this.upgradeRanks.overcharge = 1;
      this.upgradeRanks.piercer = 1;
    }
    this.build = computeBuildStats(this.upgradeRanks, this.ringMaxHpBonus, this.fighter);
    this.maxHp = this.build.maxHp;
    this.hp = this.maxHp;
    this.stats = { kills: 0, shots: 0, hits: 0, rings: 0 };
    this.waveStats = { kills: 0, shots: 0, hits: 0, rings: 0 };
    this.combo = 0; this.comboTimer = 0; this.maxCombo = 0;
    this._rollHinted = false;
    this._pendingRankRun = null;
    this._rankEntryOffered = false;
    this._lastRankedEntryId = null;
    this.player.laserLevel = 1;
    this.player.bombs = veteran ? 5 : 3;
    this.player.meter = 100;
    resetDrive(this.player);
    this.hud?.setUpgrades?.(formatUpgradeBadges(this.upgradeRanks), 0);
  }

  /** register a scored kill: build the combo chain + bonus + Vampire shield siphon */
  _onKill(pos, e = null) {
    this.combo++;
    if (this.combo===5) this.flightRadio.signal('streak');
    this.comboTimer = this.build?.comboDur ?? 2.6;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (this.combo >= 2) {
      this.addScore(Math.round(this.combo * 5 * (this.build?.scoreMul ?? 1)));
      this.hud.setCombo(this.combo);
    }
    if (this.build?.siphonPerKills > 0) {
      const heavy = e?.tier === 'heavy';
      this._siphonKills++;
      if (heavy || this._siphonKills >= this.build.siphonPerKills) {
        if (!heavy) this._siphonKills = 0;
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + this.build.siphonHeal);
        if (this.hp > before && pos) {
          this.particles.emit(this.player.x, this.player.y, PLAYER_Z, { count: 6, speed: 9, color: 0xff8fb8, life: 0.35, size: 1.8 });
        }
      }
    }
  }
  _breakCombo() {
    if (this.combo >= 2) this.hud.setCombo(0);
    this.combo = 0; this.comboTimer = 0;
  }

  /** Smart tactical drop selector weighted by the player's live needs */
  _pickSmartLoot(preferHigh = false) {
    const P = this.player;
    const lowHp = this.hp < this.maxHp * 0.60;
    const needLaser = P.laserLevel < (this.build?.maxLaserLevel ?? 3);
    const lowBombs = P.bombs < Math.min(3, this.build?.maxBombs ?? 5);
    const pool = [];
    if (lowHp) pool.push('health', 'health', 'health');
    else pool.push('health');
    if (needLaser) pool.push('laser', 'laser', ...(preferHigh ? ['laser'] : []));
    else if (preferHigh) pool.push('laser');
    if (lowBombs) pool.push('bomb', 'bomb');
    else pool.push('bomb');
    return pick(pool);
  }

  _dropLoot(e, squadWipe = false) {
    const reward = killReward(this.wave, e.type, squadWipe);
    if (!reward) return;
    const p = e.mesh.position;
    const kind = reward === 'ring' ? 'ring' : this._pickSmartLoot(reward === 'premium');
    this.pickups.spawn(kind, p.x, p.y + (squadWipe ? 1.5 : 0), p.z);
    if (squadWipe) audio.pickup();
  }

  startGame(mode = 'standard', checkpoint = null) {
    if (checkpoint?.clearedWave >= FREE_THROUGH && this.access && !this.access.full) {
      this.sortie.close();
      return this.access.gate(checkpoint);
    }
    this.movie?.reset();
    audio.setMovie(false);
    audio.unlock();
    this.runMode = mode === 'afterburner' && this.progress.afterburnerUnlocked ? 'afterburner' : 'standard';
    this.fighter=this.career?.data.selected ?? 'skyblazer';
    this.finishes=this.career?.data.extras.slice() ?? [];
    if (this.player.setFighter(this.fighter,this.finishes))
      this.wingSweep=new WingSweep(this.player.mesh.userData);
    this.resetRun();
    this.wave = 1;
    if (!checkpoint) this.sortie.discard();
    $('title-screen').classList.add('hidden');
    this.sortie.close();
    $('archive-screen').classList.add('hidden');
    $('gameover-screen').classList.add('hidden');
    $('victory-screen')?.classList.add('hidden');
    $('ending-screen')?.classList.add('hidden');
    $('leaderboard-screen').classList.add('hidden');
    $('rank-entry-screen').classList.add('hidden');
    $('upgrade-screen')?.classList.add('hidden');
    $('upgrade-screen')?.setAttribute('aria-hidden', 'true');
    this.hud.show();
    this.input.setTouchEnabled(true);
    this.paused = false;
    this.state = 'playing';
    this.input.deactivateMouse();
    Object.assign(this.player, {
      x:0, y:12, vx:0, vy:0, steerX:0, steerY:0, pointerReady:false,
      invuln:0, fireCd:0, rollT:0, rollAngle:0,
    });
    this.player.mesh.visible = true;
    this.hud.hideBoss();
    this.wingmates.reset();
    if (checkpoint) restoreCheckpoint(this, checkpoint);
    this.career?.start(this,checkpoint);
    this.wingmates.setVisible(true);
    if (checkpoint?.pendingArmory) {
      this.wave = FREE_THROUGH;
      this._applyZone(WAVE_ZONE[this.wave], 0, this.wave);
      return this._openUpgradeSelect(this.wave+1,{source:'boss'});
    }
    this.loadWave(this.wave);
    if (this.runMode === 'afterburner' && !checkpoint) {
      this.hud.alert('AFTERBURNER+ // VETERAN LOADOUT ONLINE', 2.6);
      this.hud.say('REX', 'Veteran route online. Command resurgence starts now.', 3.0);
    }
  }

  _cancelEncounter() {
    this._wreck?.destroy();
    this._wreck=null;
    this.hazards.clear();
    this.outposts.clear();
    this._pendingClear = null;
    if (this.rival.active) this.rival.end();
  }

  loadWave(n) {
    if (!Number.isInteger(n) || n<1 || n>FINAL_WAVE) return;
    if (n>FREE_THROUGH && this.access) {
      if (!this.access.full) return this.access.gate(this.gateSave);
      fullGame: {
        this.state = 'loading';
        this.input.setTouchEnabled(false);
        return this.access.wave(n).then(spec => {
          if (spec && this.state==='loading') this._beginWave(n,{...spec,zone:WAVE_ZONE[n]});
        });
      }
    } else {
      this._beginWave(n,WAVES[n]);
    }
  }

  _clearCombat() {
    this._cancelEncounter();
    this.player.resetTrails();
    if (this.boss) { this.boss.destroy(); this.boss = null; }
    this.enemies.clear();
    this.pickups.clear();
    this.particles.clear();
    audio.damage.reset();
    this.debris.clear();
    this.proj.clearEnemyBullets();
    this._resetWeapons();
    for (const wing of this.wingmates.list) {
      wing.engaged = wing._burst = null;
      wing._salvoTargets.clear();
    }
    this.waterMirror.reset();
    this.renderer.renderLists.dispose();
  }

  _beginWave(n,spec) {
    this._clearCombat();
    this.wave = n;
    this.player.queuedRoll = 0;
    this.player.laserLevel = 1;
    this.overdriveT = 0;
    this.hud.setLaserLevel(1, this.build.maxLaserLevel);
    this.enemies.setDifficultyWave(n);
    this.gateSave = null;
    this.waveSpec = spec;
    this.waveTimer = 0;
    this.mission = {startScore:this.score,kills:0,combo:0,deflect:0,rescues:0,clean:true,bossMs:0};
    this.events = [...spec.events].sort((a, b) => a.t - b.t);
    this.eventIdx = 0;
    this.bossSpawned = false;
    this.waveStats = { kills: 0, shots: 0, hits: 0, rings: 0 };
    this._breakCombo();
    this._applyZone(spec.zone, n === 1 ? 0 : 3, n);
    this.outposts.begin(n,spec);
    for (const wing of this.wingmates.list) wing.formUp(this);
    this.hud.clearDialogue();
    this.hud.setCourse(null);
    // Clear the opening label before a boosted pilot reaches the first trap.
    this.hud.banner(`WAVE ${n}`, courseName(n).toUpperCase(),1.12);
    this.hud.hideBoss();
    this.input.setTouchEnabled(true);
    this.lessonIndex=0;
    this.flightRadio.begin();
    if (lessons[n]) this._flightLesson();
    else {
      const call=this.flightRadio.field.briefing(briefings[n]);
      this.hud.say(call.who,call.text,Math.max(briefings[n].duration,call.duration)+.20);
    }
    fullGame: if (n===FINAL_WAVE) for (const line of ['All clear!', 'Rift closed.', 'We did it!']) {
      audio.prepareSpeech(radio.get(line));
    }
    audio.playTrack(spec.zone.music);
    this.state = 'playing';
  }

  _resetWeapons() {
    this.proj.podTrace.visible = false;
    this.proj.podShot = null;
    for (const pool of [this.proj.lasers, this.proj.alasers, this.proj.charges, this.proj.bombs]) {
      for (const shot of pool) {
        shot.active = shot.mesh.visible = false;
        if ('target' in shot) shot.target = null;
        shot.outpost = null;
      }
    }
    if (this.player.charging) audio.chargeEnd(false);
    this.player.charging = false;
    this.player.charge = 0;
    this._chargeLock = null;
    this._chargeLocks.length = 0;
    this._candidatesCache.length = 0;
    this._candidatesFrame = -1;
    this.hud.locks([]);
    this.hud.charge(0, 0, 0);
  }

  _releaseEnvironment() {
    this.scene.environment = null;
    this._envTarget?.dispose();
    this._envTarget = this._envKey = null;
  }

  /** Build a 100%-WebGL-safe procedural sky-gradient PMREM reflection map per zone.
   * Gives metallic GLTF ships, bosses, props and debris crisp sunset/sky reflections
   * without FloatType HDR compatibility issues! */
  _applyEnv(zone) {
    const key = zone?.id;
    if (!key || key === this._envKey) return;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    const hex = (v) => '#' + (v >>> 0).toString(16).padStart(6, '0');
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, hex(zone.sky.top));
    grad.addColorStop(0.38, hex(zone.sky.mid));
    grad.addColorStop(0.52, hex(zone.sky.horizon));
    grad.addColorStop(0.62, hex(zone.hemi.ground));
    grad.addColorStop(1.0, hex(zone.rock?.base ?? zone.hemi.ground));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 64);
    // Warm sun reflection hotspot on the horizon band
    const sunGrd = g.createRadialGradient(64, 28, 2, 64, 28, 26);
    sunGrd.addColorStop(0, hex(zone.sky.sun));
    sunGrd.addColorStop(0.45, hex(zone.sky.sunGlow));
    sunGrd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sunGrd;
    g.fillRect(34, 4, 60, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    // All zones use a 128×64 source. Reuse a single render target, including
    // its framebuffer, instead of retaining a texture per visited zone.
    try {
      this._envTarget = this.pmrem.fromEquirectangular(tex, this._envTarget);
      this._envKey = key;
      this.scene.environment = this._envTarget.texture;
    } finally {
      tex.dispose();
    }
  }

  _applyZone(zone, blendDur, wave = this.wave) {
    if (!this.zone) blendDur = 0;
    this.zone = zone;
    this.sky.setZone(zone, blendDur);
    this.sky.setStage(wave);
    this.terrain.setZone(zone);
    this.terrain.setStage(wave, zone, this.waveSpec);
    this.props.setZone(zone);
    this.props.setStage?.(wave, zone);
    this.atmosphere.setStage(wave, zone);
    this._applyEnv(zone);
    // Strong enemy-only rim fill keeps every close-range enemy crisp & vivid
    this.enemyFill.intensity = zone.id === 'ember' ? 1.15 : zone.id === 'sea' ? 0.65 : 0.45;
    this.player.setZoneBounds(zone);
    this._fogTarget = { color: new THREE.Color(zone.fog.color), near: zone.fog.near, far: zone.fog.far };
    if (blendDur === 0) {
      this.scene.fog.color.copy(this._fogTarget.color);
      this.scene.fog.near = zone.fog.near;
      this.scene.fog.far = zone.fog.far;
    }
    this.hemi.color.setHex(zone.hemi.sky);
    this.hemi.groundColor.setHex(zone.hemi.ground);
    this.hemi.intensity = zone.hemi.i;
    this.dirLight.color.setHex(zone.sun.color);
    this.dirLight.intensity = zone.sun.i;
    this.dirLight.position.set(zone.sun.pos[0] * 80, Math.max(zone.sun.pos[1], 0.15) * 90, zone.sun.pos[2] * 60);
  }

  /* ================= pilot settings & tactical pause ================= */
  _loadSettings() {
    const VALID_GFX = ['auto', 'high', 'balanced', 'fast', 'lite'];
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return {
        invertY: !!s.invertY,
        autoFire: !!s.autoFire,
        muted: !!s.muted,
        volume: clamp(Number.isFinite(s.volume) ? s.volume : 1.0, 0, 1),
        sensitivity: clamp(Number.isFinite(s.sensitivity) ? s.sensitivity : 1.0, 0.6, 1.5),
        graphicsMode: VALID_GFX.includes(s.graphicsMode) ? s.graphicsMode : 'auto',
        showPerf: !!s.showPerf,
      };
    } catch {
      return { invertY: false, autoFire: false, muted: false, volume: 1.0, sensitivity: 1.0, graphicsMode: 'auto', showPerf: false };
    }
  }
  _saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore storage restrictions */ }
  }
  _applySettings() {
    const s = this.settings;
    this.input.settings.invertY = s.invertY;
    const autoFire = this.input.touch.capable || s.autoFire;
    this.input.settings.autoFire = s.autoFire;
    this.input.settings.sensitivity = s.sensitivity;
    audio.setMuted(s.muted);
    audio.setVolume(s.volume);
    this.movie?.syncAudio();
    this.hud.setQuickTools({ autoFire, muted: s.muted || !s.volume });

    const setToggle = (id, on) => {
      const btn = $(id);
      if (!btn) return;
      btn.classList.toggle('on', !!on);
      btn.textContent = on ? 'ON' : 'OFF';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    setToggle('opt-invert-y', s.invertY);
    setToggle('opt-autofire', autoFire);
    $('opt-autofire').disabled = this.input.touch.capable;
    setToggle('opt-audio', !s.muted && s.volume > 0);
    setToggle('opt-perf-hud', s.showPerf);
    const volEl = $('opt-volume');
    if (volEl) volEl.value = String(Math.round(s.volume * 100));
    if ($('opt-vol-val')) $('opt-vol-val').textContent = `${Math.round(s.volume * 100)}%`;
    const sensEl = $('opt-sensitivity');
    if (sensEl) sensEl.value = String(Math.round(s.sensitivity * 100));
    if ($('opt-sens-val')) $('opt-sens-val').textContent = `${s.sensitivity.toFixed(2).replace(/0$/, '')}x`;

    const gfxBtn = $('opt-graphics');
    const gfxDesc = $('opt-gfx-desc');
    const GFX_COPY = {
      auto: 'Auto-adjusts to keep smooth 60 FPS',
      high: 'Full Bloom, high-DPI & full effects',
      balanced: 'Crisp Bloom & balanced GPU load',
      fast: 'Bloom OFF — lightweight & super smooth',
      lite: 'Ultra-Light mode for older/mobile GPUs',
    };
    if (gfxBtn) {
      gfxBtn.textContent = s.graphicsMode.toUpperCase();
      gfxBtn.classList.toggle('on', s.graphicsMode === 'auto' || s.graphicsMode === 'fast' || s.graphicsMode === 'lite');
    }
    if (gfxDesc) gfxDesc.textContent = GFX_COPY[s.graphicsMode] ?? GFX_COPY.auto;
    if (this._qualityPresets) this._syncGraphicsMode(false);
    if (!s.showPerf) this.hud.setPerf(60, 'AUTO', true, false);
  }
  _cycleGraphicsMode() {
    const order = ['auto', 'high', 'balanced', 'fast', 'lite'];
    const i = order.indexOf(this.settings.graphicsMode);
    this.settings.graphicsMode = order[(i + 1) % order.length];
    this._saveSettings();
    this._applySettings();
    audio.ui();
  }
  _toggleAutoFire(announce = true) {
    if (this.input.touch.capable) return;
    this.settings.autoFire = !this.settings.autoFire;
    this._saveSettings();
    this._applySettings();
    audio.ui();
    if (announce && this.state === 'playing' && !this.paused) {
      this.hud.callout(this.settings.autoFire ? 'AUTO-FIRE ON' : 'AUTO-FIRE OFF', '⚡', this.settings.autoFire ? '#74ffd0' : '#a8c8f0');
    }
  }
  _toggleMute() {
    this.settings.muted = !this.settings.muted && this.settings.volume > 0;
    if (!this.settings.muted && !this.settings.volume) this.settings.volume = 1;
    this._saveSettings();
    this._applySettings();
    audio.unlock();
  }
  _syncPauseModal(fromTitle = false) {
    if ($('pause-kicker')) $('pause-kicker').textContent = fromTitle ? 'FLIGHT CONFIGURATION' : 'COCKPIT TACTICAL MENU';
    if ($('pause-title')) $('pause-title').textContent = fromTitle ? 'FLIGHT OPTIONS' : 'PAUSED';
    if ($('btn-pause-resume')) $('btn-pause-resume').innerHTML = fromTitle ? 'CLOSE OPTIONS <b>ESC</b>' : 'RESUME FLIGHT <b>ESC</b>';
    $('btn-pause-restart')?.classList.toggle('hidden', fromTitle);
    $('btn-pause-title')?.classList.toggle('hidden', fromTitle);
    if ($('pause-gp-status')) {
      $('pause-gp-status').innerHTML = this.input.gamepad.connected
        ? '<b>GAMEPAD</b> Connected &amp; Active'
        : '<b>GAMEPAD</b> Ready when connected';
    }
  }
  _openOptionsFromTitle() {
    if (this.state !== 'title') return;
    this.state = 'options';
    this._applySettings();
    this._syncPauseModal(true);
    $('pause-screen').classList.remove('hidden');
    $('pause-screen').setAttribute('aria-hidden', 'false');
    audio.ui();
  }
  _closeOptionsFromTitle() {
    if (this.state !== 'options') return;
    $('pause-screen').classList.add('hidden');
    $('pause-screen').setAttribute('aria-hidden', 'true');
    this.state = 'title';
    audio.ui();
  }
  _togglePause() {
    if (this.state === 'options') { this._closeOptionsFromTitle(); return; }
    if (this.state !== 'playing' && !this.paused) return;
    this.paused = !this.paused;
    audio.pauseSpeech(this.paused);
    this._applySettings();
    this._syncPauseModal(false);
    $('pause-screen').classList.toggle('hidden', !this.paused);
    $('pause-screen').setAttribute('aria-hidden', this.paused ? 'false' : 'true');
    this.input.setTouchEnabled(!this.paused);
    audio.ui();
  }
  _restartWave() {
    if (!this.paused) return;
    this.paused = false;
    $('pause-screen').classList.add('hidden');
    $('pause-screen').setAttribute('aria-hidden', 'true');
    this.hp = this.maxHp ?? 100;
    this.player.meter = 100;
    resetDrive(this.player);
    this.player.invuln = 1.5;
    this.player.x = 0; this.player.y = 12;
    this.player.vx = 0; this.player.vy = 0;
    audio.ui();
    const duel = this.rival.active || this._pendingClear?.kind === 'rival';
    const tier = this.rival.tier;
    // A retry replaces this wave's attempt. Do not farm its score by restarting.
    if (this.mission && !duel) this.score=this.mission.startScore;
    const loaded = this.loadWave(this.wave);
    if (duel) Promise.resolve(loaded).then(() => {
      if (this.state==='playing') {
        this.mission.sent=true; // The branch's parent wave has already been recorded.
        this.startRivalDuel(this._rivalReturnWave, tier);
      }
    });
  }
  _requestExit() {
    if (this.state !== 'playing' || this.exitDialog.open) return;
    this._resumeAfterCancel = !this.paused;
    if (!this.paused) this._togglePause();
    $('pause-screen').classList.add('hidden');
    $('exit-error').hidden = true;
    this.exitDialog.showModal();
  }

  _cancelExit() {
    if (this._clearingSave) return;
    this.exitDialog.close();
    if (this._resumeAfterCancel) this._togglePause();
    else $('pause-screen').classList.remove('hidden');
  }

  async _confirmExit() {
    if (this._clearingSave || !this.exitDialog.open) return;
    this._clearingSave = true;
    const buttons = this.exitDialog.querySelectorAll('button');
    for (const button of buttons) button.disabled = true;
    const cleared = await this.sortie.discard();
    this._clearingSave = false;
    for (const button of buttons) button.disabled = false;
    if (!cleared) {
      $('exit-error').hidden = false;
      return;
    }
    this.exitDialog.close();
    this._quitToTitle();
  }

  _quitToTitle() {
    this.paused = false;
    if (this._waveClearTimer) { clearTimeout(this._waveClearTimer); this._waveClearTimer = null; this._waveClearFinish = null; }
    $('wave-results')?.classList.add('hidden');
    $('pause-screen').classList.add('hidden');
    $('pause-screen').setAttribute('aria-hidden', 'true');
    $('upgrade-screen')?.classList.add('hidden');
    $('upgrade-screen')?.setAttribute('aria-hidden', 'true');
    this.hud.hideBoss();
    this.hud.setThreats([]);
    this.hud.incoming(null);
    this.hud.setBombPrompt(false);
    audio.ui();
    this._returnToTitle();
  }

  /* ================= input bindings ================= */
  _bindKeys() {
    // Capture before the touch controls stop propagation. An interrupted
    // iOS audio session may need a fresh gesture beyond the first tap.
    const unlock = () => audio.unlock();
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && audio.enabled) audio.resume();
    });
    window.addEventListener('pageshow', () => { if (audio.enabled) audio.resume(); });
    this.exitDialog = $('exit-flight');
    this.exitDialog.addEventListener('cancel', event => {
      event.preventDefault();
      this._cancelExit();
    });
    this.exitDialog.addEventListener('submit', event => {
      event.preventDefault();
      if (event.submitter?.value === 'leave') this._confirmExit();
      else this._cancelExit();
    });
    addEventListener('keydown', (e) => {
      if (this.exitDialog.open) return;
      if(this.state==='duel')return this.duel.key(e);
      if (this.state === 'access' || this.state === 'loading') return;
      if (this.state === 'movie') {
        if (e.repeat) { e.preventDefault(); return; }
        if (e.code === 'KeyM') this._toggleMute();
        if (e.code === 'Escape') this.movie?.requestSkip();
        return;
      }
      if (this.state === 'branch') {
        if (e.code === 'Digit1' || e.code === 'ArrowLeft') this._chooseBranch('pursue');
        else if (e.code === 'Digit2' || e.code === 'ArrowRight') this._chooseBranch('guard');
        return;
      }
      if (this.state === 'upgrade') {
        if (e.code === 'Digit1' || e.code === 'ArrowLeft') this._chooseUpgrade(0);
        else if (e.code === 'Digit2' || e.code === 'ArrowDown') this._chooseUpgrade(1);
        else if (e.code === 'Digit3' || e.code === 'ArrowRight') this._chooseUpgrade(2);
        return;
      }
      if (this.state === 'mode') {
        if (e.repeat) { e.preventDefault(); return; }
        if (e.code === 'Escape') this._cancelMode();
        else if (e.code === 'Digit1') this._chooseMode('standard');
        else if (e.code === 'Digit2') this._chooseMode('afterburner');
        else if (e.code === 'Digit3') this._chooseMode('duel');
        else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          const cards = [...document.querySelectorAll('#mode-screen .mode-card:not(.hidden)')];
          const step = e.code === 'ArrowLeft' ? -1 : 1;
          cards[(cards.indexOf(document.activeElement) + step + cards.length) % cards.length].focus();
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const focused = $('mode-screen').querySelector('button:focus');
          if (focused) focused.click();
          else if (this.sortie.selected) this._chooseMode('continue');
        }
        return;
      }
      if (this.state === 'options') {
        if (e.code === 'Escape' || e.code === 'KeyO') this._closeOptionsFromTitle();
        return;
      }
      if (this.state === 'archive') {
        if (e.code === 'Enter' || e.code === 'KeyQ' || e.code === 'Escape') { $('archive-screen').classList.add('hidden'); this.state = 'title'; audio.ui(); }
        return;
      }
      if (this.state === 'leaderboard') {
        if (e.code === 'Escape' || e.code === 'KeyR') this._closeLeaderboard();
        return;
      }
      if (this.state === 'rank-entry') {
        if (e.code === 'Enter') this._submitRankEntry();
        else if (e.code === 'Escape') this._dismissRankEntry();
        return;
      }
      if (this.state === 'waveclear' && (e.code === 'Enter' || e.code === 'Space') && this._waveClearElapsed >= 0.85) {
        this._finishWaveClear();
        return;
      }
      if (this.state === 'title' && e.code === 'KeyQ') { this._openArchive(); return; }
      if (this.state === 'title' && e.code === 'KeyR') { this._openLeaderboard(); return; }
      if (this.state === 'title' && e.code === 'KeyO') { this._openOptionsFromTitle(); return; }
      if (e.code === 'Enter' && !this.paused) {
        if (this.state === 'title' && e.target.closest?.('.title-actions')) return;
        e.preventDefault();
        if (!e.repeat) this._confirm();
      }
      if ((e.code === 'KeyP' || e.code === 'Escape') && (this.state === 'playing' || this.paused)) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'Escape' && !this.paused) this._requestExit();
        else this._togglePause();
        return;
      }
      if (e.code === 'KeyF' && (this.state === 'playing' || this.paused)) this._toggleAutoFire(true);
      if (e.code === 'KeyM') this._toggleMute();
    });
    // Opening the menu on pointerup lets a touch's subsequent synthetic
    // click activate a card that just appeared beneath the finger.
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'title') this._confirm();
    });
    $('wave-results').addEventListener('click', () => {
      if (this.state === 'waveclear' && this._waveClearElapsed >= .85) this._finishWaveClear();
    });
    // branch & mode cards are clickable
    for (const card of document.querySelectorAll('#branch-screen .branch-card')) {
      card.addEventListener('click', () => this._chooseBranch(card.dataset.opt));
    }
    for (const card of document.querySelectorAll('#mode-screen .mode-card')) {
      card.addEventListener('click', () => this._chooseMode(card.dataset.mode));
    }
    $('mode-back').addEventListener('click', () => this._cancelMode());
    $('title-ranking-button')?.addEventListener('click', (e) => { e.stopPropagation(); this._openLeaderboard(); });
    $('title-settings-button')?.addEventListener('click', (e) => { e.stopPropagation(); this._openOptionsFromTitle(); });
    $('leaderboard-close')?.addEventListener('click', () => this._closeLeaderboard());
    $('rank-entry-submit')?.addEventListener('click', () => this._submitRankEntry());
    $('rank-entry-skip')?.addEventListener('click', () => this._dismissRankEntry());
    $('rank-entry-name')?.addEventListener('input', (e) => {
      e.target.value = sanitizePilotName(e.target.value);
      e.target.removeAttribute('aria-invalid');
    });

    // HUD quick utility buttons (block pointer propagation so clicking never fires weapons)
    const bindHudBtn = (id, fn) => {
      const btn = $(id);
      if (!btn) return;
      const stop = (e) => e.stopPropagation();
      btn.addEventListener('mousedown', stop);
      btn.addEventListener('pointerdown', stop);
      btn.addEventListener('click', (e) => { e.stopPropagation(); btn.blur(); fn(); });
    };
    bindHudBtn('btn-hud-autofire', () => this._toggleAutoFire(true));
    bindHudBtn('btn-hud-mute', () => this._toggleMute());
    // Open on click so the tap cannot also dismiss the newly visible backdrop.
    bindHudBtn('btn-hud-pause', () => this._togglePause());
    bindHudBtn('btn-hud-exit', () => this._requestExit());

    // Pause & Flight Options modal controls
    $('opt-invert-y')?.addEventListener('click', () => {
      this.settings.invertY = !this.settings.invertY;
      this._saveSettings(); this._applySettings(); audio.ui();
    });
    $('opt-autofire')?.addEventListener('click', () => this._toggleAutoFire(false));
    $('opt-audio')?.addEventListener('click', () => this._toggleMute());
    $('opt-volume')?.addEventListener('input', (e) => {
      this.settings.volume = clamp(Number(e.target.value) / 100, 0, 1);
      if (this.settings.volume > 0 && this.settings.muted) this.settings.muted = false;
      this._saveSettings(); this._applySettings();
      audio.unlock();
    });
    $('opt-sensitivity')?.addEventListener('input', (e) => {
      this.settings.sensitivity = clamp(Number(e.target.value) / 100, 0.6, 1.5);
      this._saveSettings(); this._applySettings();
    });
    $('opt-graphics')?.addEventListener('click', () => this._cycleGraphicsMode());
    $('opt-perf-hud')?.addEventListener('click', () => {
      this.settings.showPerf = !this.settings.showPerf;
      this._saveSettings(); this._applySettings(); audio.ui();
    });
    $('btn-pause-resume')?.addEventListener('click', () => this._togglePause());
    $('btn-pause-restart')?.addEventListener('click', () => this._restartWave());
    $('btn-pause-title')?.addEventListener('click', () => this._requestExit());
    $('pause-screen')?.addEventListener('click', (e) => {
      if (e.target === $('pause-screen')) this._togglePause();
    });

    // Clickable end-screen buttons
    $('btn-go-retry')?.addEventListener('click', () => {
      if (this.state !== 'gameover') return;
      audio.unlock(); audio.ui();
      this.startGame(this.runMode);
    });
    $('btn-go-title')?.addEventListener('click', () => {
      if (this.state !== 'gameover') return;
      audio.ui(); this._returnToTitle();
    });
    $('btn-vic-title')?.addEventListener('click', () => {
      if (this.state !== 'victory') return;
      audio.ui(); this._returnToTitle();
    });
    $('btn-end-title')?.addEventListener('click', () => {
      if (this.state !== 'victory') return;
      audio.ui(); this._returnToTitle();
    });
  }

  _confirm() {
    audio.unlock();
    if (this.state === 'title') { audio.ui(); this._showModeSelect(); }
    else if (this.state === 'gameover') {
      audio.ui();
      this.startGame(this.runMode);
    } else if (this.state === 'victory') {
      audio.ui();
      this._returnToTitle();
    }
  }

  /* ================= combat helpers ================= */
  _flashLight(pos, color = 0xff9a44, intensity = 55, distance = 195, decay = 9.5) {
    if (!this.fxLight || !this._dynamicLightEnabled || !pos) return;
    if (intensity >= this.fxLight.intensity * 0.72) {
      this.fxLight.position.copy(pos);
      this.fxLight.color.setHex(color);
      this.fxLight.intensity = intensity;
      this.fxLight.distance = distance;
      this._fxLightDecay = decay;
    }
  }

  explodeAt(pos, big = false, opts = {}) {
    const scaleMul = opts.scaleMul ?? 1;
    this.particles.explosion(pos.x, pos.y, pos.z, big, scaleMul);
    const floor=surface(this.zone?.id);
    const low=pos.y<=(big?9:4) && floor!=='orbit';
    if(low)this.particles.zoneResidue(pos.x, pos.y, pos.z, this.zone?.id, big);
    this.debris.burst(pos.x, pos.y, pos.z, {
      count: opts.count ?? (big ? 11 : 6),
      scale: (opts.scale ?? (big ? 1.55 : 1.08)) * scaleMul,
      color: opts.color,
      speed: opts.speed ?? (big ? 1.35 : 1.12),
      vzBias: opts.vzBias ?? (pos.z > -140 ? 34 : 18),
      profile: this.zone?.id,
    });
    if(low){
      this.terrain.impactMark(pos, big, opts);
      this.particles.wash.burst(pos.x,pos.z,floor,big);
    }
    if(low && floor==='water')this.particles.splash(pos.x, pos.z);
    audio.explosion(big,pos.x-this.player.x,Math.abs(pos.z-PLAYER_Z));
    const closeFactor = pos.z > -120 ? 1.35 : 1.0;
    this._flashLight(pos, opts.lightColor ?? 0xff943a, (big ? 92 : 48) * closeFactor, big ? 245 : 170, big ? 7.5 : 10.5);
    this.shake = Math.min(this.shake + (big ? 1.05 : 0.48) * closeFactor, 2.0);
    this.camKick = Math.min(this.camKick + (big ? 0.85 : 0.32) * closeFactor, 1.4);
  }

  /** Centralised visceral kill handler: close-kill / counter bonus, score popups, death spiral & scaled blasts */
  _handleEnemyKill(e, fromPlayer = true, instant = false, opts = {}) {
    const pos = e.mesh.position;
    const closeKill = fromPlayer && pos.z > -115;
    const baseScore = fromPlayer ? e.score : Math.round(e.score * 0.6);
    const mul = (opts.scoreMul ?? (closeKill ? 1.5 : 1.0)) * (fromPlayer ? (this.build?.scoreMul ?? 1) : 1);
    const awarded = Math.round(baseScore * mul);

    this.addScore(awarded);
    this.waveStats.kills++;
    this.stats.kills++;
    // Every credited kill shares one loot roll, including wingmate fire.
    const wipe = this.enemies.noteSquadKill(e);
    this._dropLoot(e, !!wipe);
    this.wingmates.onEnemyKilled(e,fromPlayer);
    if (fromPlayer) {
      this._onKill(pos, e);
      if (this.mission) {
        this.mission.kills++;
        this.mission.combo=Math.max(this.mission.combo,this.combo);
      }
      this.hud.hitConfirm(true);
      const tag = opts.tag ?? (closeKill ? 'CLOSE KILL!' : (e.tier === 'heavy' ? 'DESTROYED!' : ''));
      this.hud.killPop(this._toScreen(pos), awarded, tag, opts.style ?? '');
      if (wipe) {
        const wipeBonus = Math.round((220 + this.wave * 30) * (this.build?.scoreMul ?? 1));
        this.addScore(wipeBonus);
        this.hud.callout(`SQUAD WIPE! +${wipeBonus}`, '✦', '#78ffd2');
        this.hud.killPop(this._toScreen(pos), wipeBonus, 'SQUAD WIPE!', 'squad-wipe');
      }
    } else {
      this.wingmates.reportKill();
    }

    e.allyKill=!fromPlayer;
    const canSpinOut = !instant && !e.ground && (e.tier === 'medium' || e.tier === 'heavy') && e.type !== 'pod' && e.type !== 'mine';
    if (canSpinOut && this.enemies.beginDying(e, true)) {
      this.damageFX.rupture(e);
      this.shake = Math.min(this.shake + 0.42, 1.8);
      if (e.tier === 'heavy') this.timeScale = Math.min(this.timeScale, 0.72);
      return;
    }

    const big = e.tier === 'heavy' || e.type === 'pod';
    this.damageFX.destroy(e,e.allyKill);
    if (fromPlayer && (big || closeKill)) {
      this.timeScale = Math.min(this.timeScale, big ? 0.62 : 0.84);
      if (big) this.hud.flash(0.32, 70);
    }
    this.enemies.kill(e, true);
  }

  /** Final catastrophic explosion when a spinning, burning enemy breaks apart! */
  finalizeEnemyDeath(e) {
    this.damageFX.destroy(e,e.allyKill);
    if (e.tier === 'heavy') {
      this.hud.flash(0.38, 85);
      this.timeScale = Math.min(this.timeScale, 0.60);
    }
  }

  /** detonate a bomb: 3x-radius blast; a manual (2nd-B) detonation is the big one */
  _detonateBomb(b, manual = false) {
    if (!b.active) return;
    b.active = false; b.mesh.visible = false;
    const bp = b.mesh.position.clone();
    audio.bomb(true);
    this.hud.flash(manual ? 0.48 : 0.32, manual ? 115 : 85);
    this._flashLight(bp, manual ? 0x9cf0ff : 0xffd076, manual ? 165 : 115, manual ? 340 : 250, 5.5);
    this.particles.bombBlast(bp.x, bp.y, bp.z, manual ? 1.4 : 1.0, true);
    this.debris.burst(bp.x, bp.y, bp.z, { count: manual ? 11 : 8, scale: manual ? 1.7 : 1.35, speed: 1.5 });
    this.shake = manual ? 1.55 : 1.2;
    this.timeScale = manual ? 0.5 : 0.7;              // brief slow-mo punch
    // explosion radius ~3x the old bomb (46 -> ~140), scaled by Nova Warhead upgrades!
    const radMul = this.build?.bombRadMul ?? 1;
    const dmgMul = this.build?.bombDmgMul ?? 1;
    this._areaDamage(bp, (manual ? 190 : 152) * radMul, (manual ? 18 : 14) * dmgMul, true);
    this.proj.clearEnemyBullets((pos) => this.particles.emit(pos.x, pos.y, pos.z, { count: 3, speed: 8, color: 0xffe0a0, life: 0.3, size: 1.6 }));
  }

  /** a wingmate's bomb run — moderate blast that clears a cluster */
  allyBomb(pos) {
    audio.bomb();
    this.particles.bombBlast(pos.x, pos.y, pos.z, 0.85);
    this.debris.burst(pos.x, pos.y, pos.z, { count: 5, scale: 1.15, speed: 1.2 });
    this.shake = Math.min(this.shake + 0.7, 1.6);
    this._areaDamage(pos, 66, 6, false);
  }

  /** Late waves add crossfire and homing weapons. Taper single-hit scaling after Wave 6. */
  _enemyDamage(btype = 'orb', radius = 0.9) {
    let base = 7;
    if (btype === 'superwave' || btype === 'rail') base = 15;
    else if (btype === 'heavy' || btype === 'flak' || btype === 'cluster' || btype === 'mortar' || btype === 'wave' || radius > 1.5) base = 12;
    else if (btype === 'homing' || btype === 'missile' || btype === 'swarm' || btype === 'torpedo' || btype === 'pursuit' || btype === 'boomerang') base = 10;
    return patrolDamage(this.wave ?? 1,base,this.boss?.alive);
  }

  damagePlayer(dmg, src = '', meta = null) {
    if (this.player.invuln > 0 || this.player.rolling || this.state !== 'playing') return;
    this.hp -= dmg;
    if (this.mission) this.mission.clean=false;
    this.flightRadio.hit(src);
    this.player.triggerDamageShield();
    this.hud.hurt();
    const heavy = dmg >= 15 || src === 'crash' || src === 'mine' || src === 'ram';
    this.shake = Math.min(this.shake + (heavy ? 1.05 : 0.72), 2.1);
    this.camKick = Math.min(this.camKick + (heavy ? 0.55 : 0.28), 1.4);
    audio.playerHit({
      dmg,
      src,
      btype: meta?.btype ?? 'orb',
      hpRatio: this.hp / Math.max(1, this.maxHp ?? 100),
      pan: meta?.pan ?? 0,
      isStructure: !!meta?.isStructure,
    });
    this.player.invuln = this.terrain.courseAt(PLAYER_Z,30) ? 1.28 : (heavy ? 1.05 : .86);
    this._breakCombo();
    // iconic first-hit coaching from a wingmate
    if (src === 'bullet' && !this._rollHinted) {
      this._rollHinted = true;
      this.hud.callout(this.input.touch.enabled ? 'BARREL ROLL!' : 'ROLL • DOUBLE-TAP A/D OR Q/E', '↻', '#8bffb0');
      if (!lessons[this.wave]) this.hud.say('KIT', 'Bowie, barrel roll to deflect their fire!', 3.6);
    }
    if (this.hp <= 0) this._loseLife();
  }

  _loseLife() {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    if(this.boss?.arsenal)this.boss.arsenal.fx.visible=false;
    this.career?.report(this,false);
    this.hp = 0;
    this.lives = 0;
    this.player.mesh.visible = false;
    this.player.resetTrails();
    this.sortie.discard();
    this._cancelEncounter();
    this.explodeAt(_v1.set(this.player.x, this.player.y, PLAYER_Z), true);
    this.hud.hide();
    this.input.setTouchEnabled(false);
    audio.stopMusic();
    this.wingmates.setVisible(false);
    this.hud.clearNotices();
    this._lastLossCall=lossCall(this._lastLossCall);
    this.hud.lastTransmission(this._lastLossCall);
    $('go-score').textContent = String(this.score);
    $('go-wave').textContent = 'WAVE ' + this.wave;
    $('gameover-screen').classList.remove('hidden');
  }

  addScore(v) { this.score += v; }

  bossPhase(text) {
    this.hud.alert(text, 2.4);
    this._bossPhaseNum = (this._bossPhaseNum ?? 1) + 1;
    this.flightRadio.signal(this._bossPhaseNum===2 ? 'open' : 'last');
    this.hud.setBossPhase(this._bossPhaseNum);
    this.hud.flash(0.35, 90);
    this.shake = Math.min(this.shake + 0.8, 1.8);
    audio.alarm();
  }

  /* ================= weapons ================= */
  _updateWeapons(dt) {
    const p = this.player;

    // hold C / right mouse: charge a multi-lock missile volley
    if (this.input.chargeHeld) {
      if (!p.charging) {
        p.charging = true; p.charge = 0;
        this._chargeFullBeeped = false;
        this._chargeLocks.length = 0;
        this._chargeLock = null;
        audio.chargeStart();
      }
      const chgMul = (this.build?.chargeSpeedMul ?? 1) * (this.overdriveT > 0 ? 1.25 : 1);
      p.charge = Math.min(1, p.charge + (dt / 0.62) * chgMul);
      if (p.charge >= 0.98 && !this._chargeFullBeeped) {
        this._chargeFullBeeped = true;
        audio.chargeFull();
      }
      this._updateChargeLock();
    } else if (p.charging) {
      if (p.charge > 0.30) this._releaseCharge();
      else audio.chargeEnd(false);
      p.charging = false; p.charge = 0;
      this._chargeFullBeeped = false;
      this._chargeLocks.length = 0;
      this._chargeLock = null;
    }

    // On touch, the main gun keeps firing while the pilot holds LOCK.
    const firing=this.input.firing && (!p.charging || this.input.touch.enabled);
    const rate=(this.build?.fireRateMul ?? 1) * (this.overdriveT>0 ? 1.32 : 1);
    if (laserReady(p,dt,firing,rate)) this._fireLasers();

    // B: launch a bomb; press B again while one is airborne to manually detonate (大爆発)
    if (this.input.justPressed('KeyB')) {
      const airborne = this.proj.bombs.find((b) => b.active);
      if (airborne) {
        this._detonateBomb(airborne, true);
      } else if (p.bombs > 0) {
        p.bombs--;
        p.muzzle(_v1);
        this.proj.fireBomb(_v1);
        audio.missileLaunch(p.laserLevel);
      }
    }
    const isBoost = p.drive > 0;
    const isBrake = p.drive < 0;
    if (isBoost && !this._wasBoosting) {
      audio.boost(true);
      this.particles.boostRing(p.x, p.y, PLAYER_Z + p.zShift + 2.5, 0x8ef4ff, 1.35);
      this._flashLight(_v1.set(p.x, p.y, PLAYER_Z + p.zShift + 4), 0x72eaff, 48, 85, 10);
    }
    if (isBrake && !this._wasBraking) audio.boost(false);
    this._wasBoosting = isBoost;
    this._wasBraking = isBrake;
  }

  _aimDistance(candidate,reticle) {
    const pos=candidate.pos(),screen=this._toScreen(pos);
    if(!screen)return Infinity;
    // A large battery can fill the reticle while its centre is off to one side.
    const radius=candidate.ref.isOutpost ? innerHeight*7/(this.camera.position.z-pos.z) : 0;
    return Math.max(0,Math.hypot(screen.x-reticle.x,screen.y-reticle.y)-radius);
  }

  _findAimAssistTarget(farScreen) {
    if (!farScreen) return null;
    let best = null, bestD = 145;
    for (const c of this._lockCandidates()) {
      const d = this._aimDistance(c,farScreen);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  _recordShot() {
    this.stats.shots++;
    this.waveStats.shots++;
  }

  _recordHit() {
    this.stats.hits++;
    this.waveStats.hits++;
  }

  _fireLasers() {
    const p = this.player;
    const muzzle=p.muzzle(this._laserCentre ??= new THREE.Vector3());
    const rig=p.mesh.userData;
    const barrel=this._gunSocket ??= new THREE.Vector3();
    const aim=p.aimFar(this._laserAim ??= new THREE.Vector3());
    // gentle aim assist: snap to a target near the far reticle
    const farScreen = this._toScreen(aim);
    const best = this._findAimAssistTarget(farScreen);
    if (best) aim.copy(best.pos());
    const lvl = p.laserLevel;
    const baseDmg = lvl >= 4 ? 2.15 : lvl === 3 ? 1.75 : lvl === 2 ? 1.25 : 1;
    const dmg = baseDmg * (this.build?.laserDmgMul ?? 1) * (this.overdriveT > 0 ? 1.25 : 1);
    const offsets = lvl >= 4 ? [-3.4, -1.15, 1.15, 3.4] : lvl === 3 ? [-2.6, 0, 2.6] : lvl === 2 ? [-1.8, 1.8] : [0];
    const style = this.overdriveT > 0 ? 'overdrive' : this.build?.crimsonLasers ? 'crimson' : this.finishes?.includes('violet') ? 'violet' : rig.airframe ?? null;
    for (const s of offsets) {
      const origin=laserOrigin(rig,muzzle,s,offsets.length,rig.fireSide,barrel);
      if (!this.proj.fireLaser(origin, aim, dmg, lvl, style)) continue;
      this._recordShot();
      this.particles.laserMuzzle(origin.x, origin.y + 0.1, origin.z - 1, Math.min(lvl, 3));
    }
    if (rig.airframe) rig.fireSide=!rig.fireSide;
    p.recoilT = 0.08;

    audio.laser(Math.min(lvl, 3));
  }

  _isLocked(ref) {
    if (!ref) return false;
    for (let i = 0; i < this._chargeLocks.length; i++) {
      if (this._chargeLocks[i].ref === ref) return true;
    }
    return false;
  }

  // Magnetism and multi-lock share a descriptor for the lifetime of a
  // target. Weak keys let despawned craft leave without a per-frame scan.
  _aimTarget(ref, isWeak = false, isRival = false) {
    let handle = this._aimTargets.get(ref);
    if (!handle) {
      handle = { ref, isWeak, isRival, alive: true,
        pos: () => isWeak ? ref._lockPos : isRival ? ref.pos : ref.mesh.position };
      this._aimTargets.set(ref, handle);
    }
    return handle;
  }

  _lockCandidates() {
    if (this._candidatesFrame === this._frameNum) return this._candidatesCache;
    this._candidatesFrame = this._frameNum;
    const out = this._candidatesCache;
    out.length = 0;
    this.outposts.targets(out,this.player);
    for (const e of this.enemies.list) {
      if (!e.dying && !e.screened && e.mesh.position.z > -330 && e.mesh.position.z < -24) {
        out.push(this._aimTarget(e));
      }
    }
    if (this.boss?.alive) {
      for (const w of this.boss.weakpoints) {
        if (w.alive && w.active) {
          const wpVec = w._lockPos || (w._lockPos = new THREE.Vector3());
          w.worldPos(wpVec);
          out.push(this._aimTarget(w, true));
        }
      }
    }
    if (this.rival?.active && this.rival.hp > 0 && this.rival.pos.z < -16) {
      out.push(this._aimTarget(this.rival, false, true));
    }
    return out;
  }

  _updateChargeLock() {
    // Prune dead / out-of-range locks first
    for (let i = this._chargeLocks.length - 1; i >= 0; i--) {
      const l = this._chargeLocks[i];
      const alive = l.isRival
        ? (this.rival?.active && this.rival.hp > 0 && this.rival.pos.z < -12)
        : l.isWeak
          ? (this.boss?.alive && l.ref.alive && l.ref.active)
          : (l.ref.alive && !l.ref.dying && !l.ref.screened && l.ref.mesh.position.z < -20);
      if (!alive) this._chargeLocks.splice(i, 1);
    }

    // Sweep reticle across enemies to acquire up to maxChargeLocks simultaneous locks (3 -> 5 -> 7 -> 8!)
    this.player.aimFar(_v1);
    const farScreen = this._toScreen(_v1);
    if (!farScreen) { this._chargeLock = this._chargeLocks[0] ?? null; return; }

    const maxLocks = this.build?.maxChargeLocks ?? 3;
    if (this._chargeLocks.length < maxLocks) {
      let best = null, bestD = 170;
      for (const c of this._lockCandidates()) {
        if (this._isLocked(c.ref)) continue;
        const d = this._aimDistance(c,farScreen);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (best) {
        this._chargeLocks.push(best);
        audio.lockBeep(Math.min(this._chargeLocks.length - 1, 5));
      }
    }
    this._chargeLock = this._chargeLocks[0] ?? null;
  }

  _releaseCharge() {
    const p = this.player;
    p.muzzle(_v1);
    const locks = this._chargeLocks;
    const rig=p.mesh.userData;
    const tint = this.build?.crimsonLasers ? 0xff597a : this.overdriveT > 0 ? 0xffcf55 :
      rig.airframe ? laserTint(rig.airframe,1) : 0x53dfff;
    this.particles.ring(_v1.x, _v1.y, _v1.z - 4, {
      from: 0.4, radius: 3 + Math.min(locks.length, 5), color: tint, dur: 0.24, opacity: 0.46
    });
    const socket=this._rocketSocket ??= new THREE.Vector3();
    const cOpts = {
      viper:rig.airframe==='viper',
      dmgMul: (this.build?.chargeDmgMul ?? 1) * (this.overdriveT > 0 ? 1.25 : 1),
      radMul: this.build?.chargeRadMul ?? 1,
      crimson: !!this.build?.crimsonLasers,
      overdrive: this.overdriveT > 0,
    };
    const launch=(index,target,vx,vy)=>{
      if (rig.airframe) rocketOrigin(rig,index,socket);
      else p.muzzle(socket);
      if (!this.proj.fireCharge(socket,target,vx,vy,cOpts)) return;
      this._recordShot();
      if (rig.rails?.[index]) this.particles.flash(socket.x,socket.y,socket.z,.7,tint);
    };
    if (locks.length > 0) {
      const n = locks.length;
      for (let i = 0; i < n; i++) {
        const lock = locks[i];
        const target = {
          get alive() {
            if (lock.isRival) return !!(lock.ref.active && lock.ref.hp > 0);
            return lock.isWeak ? (lock.ref.alive && lock.ref.active) : (lock.ref.alive && !lock.ref.dying);
          },
          pos: () => lock.isRival
            ? lock.ref.pos
            : (lock.ref.worldPos ? lock.ref.worldPos(lock.ref._lockPos || (lock.ref._lockPos = new THREE.Vector3())) : lock.ref.mesh.position),
        };
        const fanStep = n <= 3 ? 72 : Math.max(36, 160 / Math.max(1, n - 1));
        const fanX = n === 1 ? 0 : (i - (n - 1) * 0.5) * fanStep;
        const fanY = n >= 3 ? Math.sin((i / (n - 1)) * Math.PI) * 34 : 0;
        launch(i,target,fanX,fanY);
      }
    } else {
      launch(0,null,0,0);
    }
    audio.chargeEnd(true);
  }

  /** soft magnetism: bend live bolts toward nearby targets (arcade feel) */
  _steerLasers(dt) {
    const targets = this._lockCandidates();
    if (!targets.length) return;
    for (const b of this.proj.lasers) {
      if (!b.active) continue;
      const bp = b.mesh.position;
      const speed = b.vel.length();
      let best = null, bestD = Infinity;
      for (const candidate of targets) {
        const pos = candidate.pos();
        const d = _v2.copy(pos).sub(bp).length();
        // Start guiding an aligned shot before it enters the capital
        // ship's outer shell. The old 48-unit range was shorter than the
        // hull radius of the last three bosses.
        const range=candidate.isWeak ? 48+this.boss.bodyRadius : 48;
        const cosine=candidate.isWeak && d>48 ? .955 : .76;
        if (d<range && d<bestD && _v2.dot(b.vel)>cosine*speed*d) {
          bestD = d;
          best = candidate;
        }
      }
      if (best) {
        _v1.copy(best.pos()).sub(bp).setLength(speed);
        b.vel.lerp(_v1, 1 - Math.pow(0.8, 60 * dt));
        b.vel.setLength(speed);
      }
    }
  }

  /** Unified solid-world collider iterator covering terrain rocks/cliffs/setpieces AND artificial Props structures */
  forEachWorldObstacle(cb, near, far) {
    this.terrain.forEachObstacle(cb,near,far);
    this.props.forEachObstacle(cb,near,far);
    this.outposts.forEachObstacle(cb,near,far);
  }

  // Stop at the first solid face before checking proximity fuses. Sweeping
  // the clipped segment also catches a ship crossed between two frames.
  _blastContact(shot, pad, reach, bossReach) {
    const wall=clipWorldShot(this,shot,pad);
    const a=shot.previous, b=shot.mesh.position;
    let hit=false;
    for (const e of this.enemies.list) {
      if (!e.dying && sweptContact(a,b,e.mesh.position,e.radius+reach,b)) hit=true;
    }
    if (shot.target?.alive && sweptContact(a,b,shot.target.pos(),7,b)) hit=true;
    if (this.boss?.alive && this.boss.hitLaser(a,b,bossReach)) hit=true;
    if (hit || shot.outpost?.alive) return 'target';
    if (wall) this._wallSound(wall,b);
    if (wall===2) this.particles.structureHit(b.x,b.y,b.z,1.3);
    if (wall===1) this.particles.terrainChip(b.x,b.y,b.z,this.zone.id,1.12);
    return wall ? 'wall' : null;
  }

  _wallSound(wall,p) {
    // Rocks above rivers stay solid. Only a structure makes a steel ring.
    const material=wall===2?'metal':this.zone.id==='ice'?'ice':'rock';
    audio.damage.surface(material,p.x-this.player.x,p.z-PLAYER_Z);
  }

  _collisions(dt) {
    const P = this.player;
    const start = (this._collisionStart ??= new THREE.Vector3()).set(this._startX,this._startY,this._startZ);
    // Phantom's narrow keel clears near misses by enemy fire. The wings,
    // terrain clearance, roll counters and ram test keep their own volumes.
    const shotRadius=P.radius*(this.build?.shotRadiusMul ?? 1);
    const playerPos = (this._collisionCenter ??= new THREE.Vector3()).set(P.x, P.y, PLAYER_Z+P.zShift);

    // Clip both sides' shots before target tests so a tunnel wall provides cover.
    for (const pool of [this.proj.lasers,this.proj.alasers,this.proj.ebullets]) {
      for (const b of pool) {
        if (!b.active) continue;
        b.wall=clipWorldShot(this,b);
      }
    }
    /* player lasers vs enemies / boss */
    for (const b of this.proj.lasers) {
      if (!b.active) continue;
      const bp = b.mesh.position;
      let consumed = false;
      for (const e of this.enemies.list) {
        if (e.dying) continue;
        if (sweptContact(b.previous, bp, e.mesh.position, e.radius + 2.6, bp)) {
          this._recordHit();
          const heavyBonus = (e.tier === 'heavy' || e.maxHp >= 14) ? (this.build?.heavyDmgMul ?? 1) : 1;
          const dealt = b.dmg * heavyBonus;
          const critical = (e.hp - dealt) <= Math.max(1, e.maxHp * 0.35);
          this.damageFX.strike(e,bp,b.previous,Math.min(b.level,3),critical);
          this.hud.hitConfirm(critical);
          if (this.enemies.hit(e, dealt)) {
            this._handleEnemyKill(e, true, false);
          }
          consumed = true;
          break;
        }
      }
      if (!consumed && b.outpost?.alive) {
        this._recordHit();
        this.outposts.hit(this,b.outpost,b.dmg*(this.build?.heavyDmgMul??1),bp);
        consumed = true;
      }
      if (!consumed && this.boss?.alive) {
        const hit = this.boss.hitLaser(b.previous, bp, 1.8);
        if (hit) {
          this._recordHit();
          this.hud.hitConfirm(hit.kind === 'weak');
          this.damageFX.bossHit(bp,hit.kind==='weak');
          this.flightRadio.bossHit(hit.kind==='weak');
          this.particles.laserImpact(bp.x, bp.y, bp.z, Math.min(b.level, 3), hit.kind === 'weak');
          this.particles.impact(bp.x, bp.y, bp.z, hit.kind === 'weak' ? 'heavy' : 'orb', hit.kind === 'weak' ? 1.15 : 0.78);
          this.boss.addScorch(bp);
          if (hit.kind === 'weak') {
            const wDmg = weakDamage(b.dmg,b.level,this.boss.arsenal.vent>0) * (this.build?.bossWeakMul ?? 1);
            const died = hit.wp.hit(wDmg);
            this.boss.damage(wDmg);
            if (died) { this.explodeAt(bp, true, { scaleMul: 1.3 }); this.addScore(200); this.timeScale = Math.min(this.timeScale, 0.65); }
          } else {
            const effArmor = Math.min(0.68, (this.boss.armorMult ?? 0.25) + (this.build?.bossArmorBonus ?? 0));
            this.boss.damage(b.dmg * effArmor);
          }
          consumed = true;
        }
      }
      // Point-defense interception: lasers can shoot down ALL incoming missiles, pursuit orbs & airburst cluster shells!
      if (!consumed) {
        for (const eb of this.proj.ebullets) {
          if (!eb.active || eb.deflected || (!eb.homing && !eb.shootable)) continue;
          if (intercepts(b.previous,bp,eb.previous,eb.mesh.position,4.6,b.until,eb.until)) {
            eb.active = false; eb.mesh.visible = false; eb.targetWingmate = null; eb.splitT = 0;
            this._recordHit();
            this.addScore(15);
            this.hud.hitConfirm(false);
            this.hud.killPop(this._toScreen(eb.mesh.position), 15, 'INTERCEPT!', 'intercept-pop');
            this.particles.flash(eb.mesh.position.x, eb.mesh.position.y, eb.mesh.position.z, 0.9, 0xffe68a);
            this.particles.sparks(eb.mesh.position.x, eb.mesh.position.y, eb.mesh.position.z, 0.85, 0xffe078);
            this.particles.ring(eb.mesh.position.x, eb.mesh.position.y, eb.mesh.position.z, { color: 0xffe078, radius: 7, dur: 0.24, opacity: 0.5 });
            audio.hitTick();
            consumed = true;
            break;
          }
        }
      }
      if (consumed) { b.active = false; b.mesh.visible = false; }
    }

    /* wingmate lasers vs enemies / boss (allies help clear the skies) */
    for (const b of this.proj.alasers) {
      if (!b.active) continue;
      const bp = b.mesh.position;
      let consumed = false;
      if (b.cover) {
        for (const eb of this.proj.ebullets) {
          if (!eb.active || eb.deflected || !eb.shootable ||
              !intercepts(b.previous,bp,eb.previous,eb.mesh.position,4,b.until,eb.until)) continue;
          eb.active=eb.mesh.visible=false;
          eb.targetWingmate=null;
          eb.splitT=0;
          this.particles.sparks(bp.x,bp.y,bp.z,.9,0x94ffda);
          consumed=true;
          break;
        }
      }
      if (consumed) { b.active=b.mesh.visible=false; continue; }
      for (const e of this.enemies.list) {
        if (e.dying) continue;
        if (sweptContact(b.previous,bp,e.mesh.position,e.radius+2.4,bp)) {
          this.damageFX.strike(e,bp,b.previous,1,e.hp<=b.dmg,true);
          if (this.enemies.hit(e, b.dmg)) {
            this._handleEnemyKill(e, false, false);
          }
          consumed = true;
          break;
        }
      }
      if (!consumed && this.boss?.alive) {
        const hit = this.boss.hitLaser(b.previous,bp,1.4);
        if (hit) {
          if (hit.kind === 'weak') { hit.wp.hit(b.dmg); this.boss.damage(b.dmg); }
          else this.boss.damage(b.dmg * Math.min(0.15, (this.boss.armorMult ?? 0.25) * 0.6));
          consumed = true;
        }
      }
      if (consumed) { b.active = false; b.mesh.visible = false; }
    }

    /* C missiles — proximity blast */
    for (const c of this.proj.charges) {
      if (!c.active) continue;
      const contact = this._blastContact(c, 2, 2.5, 3);
      if (contact === 'target') this._recordHit();
      if (contact || c.life <= .05) detonateCharge(this, c);
    }

    /* bombs — detonate on enemy / boss / scenery / structure contact or fuse timeout */
    for (const b of this.proj.bombs) {
      if (!b.active) continue;
      if (this._blastContact(b,3,5,6) || b.fuse <= 0) this._detonateBomb(b, false);
    }

    /* enemy bullets vs player & deflected counter-shots vs enemies! */
    for (const b of this.proj.ebullets) {
      if (!b.active) continue;
      if (b.deflected) {
        // Reflected shots can counter-kill enemies & damage bosses!
        const bp = b.mesh.position;
        let hitCounter = false;
        const refMul = this.build?.reflectDmgMul ?? 1;
        for (const e of this.enemies.list) {
          if (e.dying) continue;
          if (intercepts(b.previous,bp,e.previous,e.mesh.position,e.radius+3.4,b.until)) {
            this.damageFX.strike(e,bp,b.previous,3,true);
            this.hud.hitConfirm(true);
            if (this.enemies.hit(e, DEFLECTION.damage * refMul)) {
              this._handleEnemyKill(e, true, false, { scoreMul: 2.0, tag: 'COUNTER KILL!', style: 'counter-kill' });
              this._flashLight(e.mesh.position, 0x72fff0, 82, 220, 9);
            }
            hitCounter = true;
            break;
          }
        }
        if (!hitCounter && b.outpost?.alive) {
          this.outposts.hit(this,b.outpost,DEFLECTION.damage*refMul,bp);
          hitCounter = true;
        }
        if (!hitCounter && this.boss?.alive) {
          const hit = this.boss.hitLaser(b.previous,bp,2.8);
          if (hit) {
            this.hud.hitConfirm(true);
            this.damageFX.bossHit(bp,hit.kind==='weak');
            this.particles.laserImpact(bp.x, bp.y, bp.z, 3, true);
            if (hit.kind === 'weak') {
              const died = hit.wp.hit(6 * refMul);
              this.boss.damage(6 * refMul);
              if (died) { this.explodeAt(bp, true, { scaleMul: 1.3 }); this.addScore(250); }
            } else {
              this.boss.damage(2.5 * refMul);
            }
            this.hud.killPop(this._toScreen(bp), 50, 'COUNTER!', 'counter-kill');
            this.addScore(50);
            hitCounter = true;
          }
        }
        if (hitCounter) { b.active = false; b.mesh.visible = false; }
        continue;
      }

      const d = Math.sqrt(closestSquared(b.previous,b.mesh.position,start,playerPos,b.until));
      if (P.rolling && d < DEFLECTION.radius * (this.build?.reflectRadMul ?? 1)) {
        b.deflected = true; b.wall=0;
        if (this.mission) this.mission.deflect++;
        this.flightRadio.signal('reflect');
        b.targetWingmate = null;
        // Aim reflected shot back toward the nearest enemy ahead for true Star Fox counters!
        const bp = b.mesh.position;
        const spd = Math.max(DEFLECTION.minSpeed, b.vel.length() * DEFLECTION.speedMul);
        let counterTarget = null, bestD = 260;
        for (const c of this._lockCandidates()) {
          const cp = c.pos();
          if (cp.z >= bp.z - 8) continue;
          const cd = bp.distanceTo(cp);
          if (cd < bestD) { bestD = cd; counterTarget = cp; }
        }
        if (counterTarget) {
          b.vel.copy(counterTarget).sub(bp).normalize().multiplyScalar(spd);
        } else {
          b.vel.multiplyScalar(-1.85);
          b.vel.z = -Math.abs(b.vel.z) - 85;
          b.vel.x += rand(-16, 16); b.vel.y += rand(-8, 14);
        }
        b.halo.material.color.setHex(0x66fff0);
        b.core.material.color.setHex(0xeaffff);
        if (b.ring) { b.ring.visible = true; b.ring.material.color.setHex(0x66fff0); b.ring.scale.setScalar(1.38); }
        b.mesh.lookAt(_v1.copy(bp).add(b.vel));
        b.life = DEFLECTION.life;
        this.addScore(5);
        P.triggerDeflect();
        audio.deflect();
        this._flashLight(playerPos, 0x76fff0, 44, 110, 14);
        this.particles.deflectBurst(bp.x, bp.y, bp.z);
        if (this._deflectPopCd <= 0) {
          this._deflectPopCd = 0.45;
          this.hud.killPop(this._toScreen(playerPos), 5, 'DEFLECT!', 'counter-kill');
        }
      } else if (d < (b.radius ?? 0.9) + shotRadius) {
        b.active = false; b.mesh.visible = false; b.splitT = 0;
        const bp = b.mesh.position;
        this.particles.impact(bp.x, bp.y, bp.z, b.btype, b.radius > 1.5 ? 1.3 : 1);
        const pan = clamp((bp.x - P.x) / 9, -0.82, 0.82);
        this.damagePlayer(this._enemyDamage(b.btype, b.radius), 'bullet', { btype: b.btype, pan });
        if (this.state === 'gameover') return;
      }
    }

    /* enemy bullets vs wingmates — only explicit ally-targeted rounds can hit.
       This removes arbitrary player-bound "stray" damage while keeping genuine,
       telegraphed enemy pressure on the selected support craft. */
    for (const b of this.proj.ebullets) {
      if (!b.active || !b.targetWingmate) continue;
      const w = b.targetWingmate;
      if (w.hidden > 0 || !w.mesh.visible || w.hp <= 0) { b.homing=false; b.targetWingmate = null; continue; }
      // Sweep in the wingmate's moving frame, including both ends of a
      // boost turn. A fast round can cross the entire ship in one tick.
      if (intercepts(b.previous,b.mesh.position,w.previous,w.mesh.position,(b.radius ?? .9)+3.4,b.until)) {
        b.active = false; b.mesh.visible = false; b.targetWingmate = null;
        const damage = supportDamage(b.btype,b.radius);
        if (w.takeDamage(damage, this, b.btype)) {
          const bp = b.mesh.position;
          this.particles.impact(bp.x, bp.y, bp.z, b.btype, 0.8);
          audio.impact(b.btype);
        }
      }
    }

    /* enemy bodies vs player */
    for (const e of [...this.enemies.list]) {
      if (e.type === 'mine' || e.dying) continue;
      // Fair grace during rear-overtake flyby: enemies streaking past Bowie's canopy wings never unfairly ram from behind!
      if ((e.entryMode === 'rear' || e.entryMode === 'rearPincer') &&
          Math.max(e.previous.z,e.mesh.position.z) > PLAYER_Z - 10) continue;
      // The forgiving weapons target includes the whole wingspan. Test
      // the narrower fuselage for rams, with less vertical reach on jets.
      const airframe=!e.ground && e.tier!=='heavy';
      const reach=e.radius*(airframe ? .72 : 1)+1.8;
      const separation=ramDistance(start,playerPos,e,airframe);
      if (separation < reach) {
        const pan = clamp((e.mesh.position.x - P.x) / 10, -0.82, 0.82);
        locateStrike(e,playerPos);
        this.damageFX.destroy(e);
        this.enemies.kill(e, false);
        // A wingtip brush shouldn't scale into a direct missile hit.
        const glancing=airframe && separation>.64*reach;
        const step=clamp(this.wave ?? 1,1,16)-1;
        const ramDmg=Math.round(glancing ? 6+step*.30 : 12+step*.76);
        this.damagePlayer(ramDmg, 'ram', { pan });
        if (this.state === 'gameover') return;
      }
    }

    for (const pool of [this.proj.lasers,this.proj.alasers,this.proj.ebullets]) {
      for (const b of pool) {
        if (!b.active || !b.wall) continue;
        b.active=b.mesh.visible=false;
        if (pool===this.proj.ebullets) b.targetWingmate=null;
        const {x,y,z}=b.mesh.position;
        if(pool===this.proj.lasers || b.deflected || (pool===this.proj.ebullets && z> -100))
          this._wallSound(b.wall,b.mesh.position);
        if (b.wall===2) this.particles.structureHit(x,y,z,.78);
        else this.particles.terrainChip(x,y,z,this.zone.id,.74);
      }
    }

    /* solid world obstacles vs player: non-penetrable physical push-out ALWAYS (even while rolling or invulnerable!) */
    let struck = this.terrain.avoidCourse(P,PLAYER_Z,P.radius,true);
    this.forEachWorldObstacle((cx, cy, cz, rh, hy, dmg, _mesh, isStructure) => {
      const scroll=this.terrain._scrollStep;
      if (!resolveObstacle(P,start,playerPos,scroll,cx,cy,cz,rh,hy)) {
        if (!struck) this.wingSweep.test(cx,cy,cz,rh,hy,scroll,isStructure);
        return;
      }
      P.mesh.position.set(P.x, P.y, PLAYER_Z + P.zShift);
      if (!struck || dmg > struck.dmg) struck = { cx, cy, dmg, isStructure };
    });
    // Resolve a full collision in preference to a wing-only brush.
    if (!struck && this.wingSweep.react(P)) {
      const point=this.wingSweep.point;
      if (this.wingSweep.metal) this.particles.structureHit(point.x,point.y,point.z,.46);
      else this.particles.terrainChip(point.x,point.y,point.z,this.zone?.id,.49);
      audio.shieldScrape(clamp((point.x-P.x)/10,-.78,.78));
    }
    if (struck) {
      if (struck.isStructure) this.particles.structureHit(P.x, P.y, playerPos.z, 1.35);
      else this.particles.terrainChip(P.x, P.y, playerPos.z, this.zone?.id, 1.25);
      if (P.invuln <= 0) {
        const crashPan = clamp((struck.cx - P.x) / 14, -0.82, 0.82);
        if (P.rolling) {
          // Glancing shield-scrape while rolling: physical bounce + welding sparks + light shield hit
          P.triggerDeflect();
          this.shake = Math.min(this.shake + 0.45, 1.4);
          audio.shieldScrape(crashPan);
          this.hp = Math.max(1, this.hp - Math.round(struck.dmg * 0.35));
          if (this.mission) this.mission.clean=false;
          P.invuln = 0.45;
        } else {
          this.damagePlayer(struck.dmg, 'crash', { pan: crashPan, isStructure: struck.isStructure });
          this.explodeAt(_v1.set(P.x, P.y, playerPos.z), false);
        }
      }
    }
  }

  /* ================= all-range rival duel (2-tier escalating) ================= */
  startRivalDuel(afterWave, tier = 1) {
    this.outposts.clear();
    this.terrain.endCourse();
    this.hud.clearDialogue();
    this.hud.setCourse(null);
    this.input.setTouchEnabled(true);
    this._resetWeapons();
    this._rivalReturnWave = afterWave;   // wave to load once the duel & upgrade end
    this.enemies.clear();
    this.pickups.clear();
    this.proj.clearEnemyBullets();
    this.state = 'playing';
    this.hud.banner(tier >= 2 ? 'THORNE MK-II REMATCH' : 'RIVAL DUEL', tier >= 2 ? 'CRIMSON PHANTOM // TIER II' : 'ALL-RANGE MODE // TIER I');
    this.rival._done = false;
    this.rival.start(tier);
  }
  _rivalDefeated(tier = 1) {
    this.enemies.clear();
    this.proj.clearEnemyBullets();
    if (tier >= 2) {
      this.hp = this.maxHp;
      this.player.bombs = Math.min(this.build.maxBombs, this.player.bombs + 1);
      this.hud.callout('THORNE MK-II DOWN! +6000', '★', '#ff6a8c');
    } else {
      this.hud.callout('RIVAL DOWN! +2500', '★', '#ffd36b');
    }
    this._openUpgradeSelect(this._rivalReturnWave, { includeTrophy: true, source: 'rival', tier });
  }

  _areaDamage(center, radius, dmg, fromPlayer) {
    if(fromPlayer)this.outposts.blast(this,center,radius,dmg);
    for (const e of [...this.enemies.list]) {
      if (e.dying) continue;
      if (center.distanceTo(e.mesh.position) < radius + e.radius) {
        locateStrike(e,center);
        if (this.enemies.hit(e, dmg)) {
          this._handleEnemyKill(e, fromPlayer, true);
        }
      }
    }
    if (this.boss?.alive) {
      const wMul = fromPlayer ? (this.build?.bossWeakMul ?? 1) : 1;
      for (const w of this.boss.weakpoints) {
        if (!w.alive || !w.active) continue;
        w.worldPos(_v1);
        if (center.distanceTo(_v1) < radius + w.radius) {
          const died = w.hit(dmg * wMul);
          this.boss.damage(dmg * wMul);
          if (died) { this.explodeAt(_v1, true); this.addScore(200); }
        }
      }
      if (center.distanceTo(this.boss.pos()) < radius + this.boss.bodyRadius) {
        const effArmor = fromPlayer ? Math.min(0.75, 0.4 + (this.build?.bossArmorBonus ?? 0)) : 0.4;
        this.boss.damage(dmg * effArmor);
      }
    }
    if (fromPlayer && this.rival?.active && this.rival.hp > 0 && center.distanceTo(this.rival.pos) < radius + 7.5) {
      this.rival.takeBombDamage(Math.round(dmg * 1.35), this);
    }
  }

  /* ================= wave flow ================= */
  _flightLesson() {
    const plan=lessons[this.wave];
    const cue=lessonCue(plan?.[this.lessonIndex],this.input);
    if (!cue || this.waveTimer<cue.at || this.hud.radioBusy) return;
    this.hud.say(cue.who,cue.text,cue.duration+.25,false,lessonHint(cue.lesson,this.input));
    const next=plan[++this.lessonIndex];
    if (next) audio.prepareSpeech(lessonCue(next,this.input));
  }

  _updateWaveScript(dt) {
    if (this.state !== 'playing') return;
    this.waveTimer += dt;
    this._flightLesson();
    const spec = this.waveSpec;
    while (this.eventIdx < this.events.length && this.events[this.eventIdx].t <= this.waveTimer) {
      const e = this.events[this.eventIdx++];
      this._runEvent(e);
    }
    if (spec.boss) {
      if (!this.bossSpawned && this.waveTimer >= spec.bossAt && !this.hazards.imminent && !this.terrain.courseAt(PLAYER_Z,300)) this._spawnBoss(spec.boss);
      if (this.bossSpawned && this.boss && !this.boss.alive) this._bossDefeated();
    } else if (this.waveTimer >= spec.length && !this.enemies.queue.length && this.enemies.aliveCount === 0) {
      this._waveClear();
    }
    this.flightRadio.update();
  }

  _runEvent(e) {
    switch (e.kind) {
      case 'form':
        this.enemies.formation(...e.args);
        this.flightRadio.contact(e.args[0],e.args[2]);
        break;
      case 'taskforce':
        this.enemies.taskForce(...e.args, this);
        this.flightRadio.contact(e.args[0]);
        break;
      case 'rings': this.pickups.ringLine(...e.args); break;
      case 'pick': this.pickups.spawn(...e.args); break;
      case 'say': this.hud.say(...e.args); break;
      case 'alert': this.hud.alert(e.args[0]); audio.alarm(); break;
    }
  }

  _spawnBoss(name) {
    if (this.mission) this.mission.bossAt=this.waveTimer;
    this.hazards.clear();
    this.outposts.clear();
    this.terrain.endCourse();
    this.hud.setCourse(null);
    this.bossSpawned = true;
    const Cls = BOSS_BY_WAVE[this.wave];
    this.boss = new Cls(this.scene);
    this.boss.arsenal=new BossArsenal(this.boss,this.wave);
    this.boss.group.traverse((o) => o.layers.enable(1));   // enemy-only fill light
    this._bossPhaseNum = 1;
    this.flightRadio.signal('boss');
    this.hud.showBoss(this.boss.name, this.boss.phaseCount ?? 2);
    this.hud.setBossPhase(1);
    audio.playTrack(this.wave===FINAL_WAVE?'umbra':'boss');
  }

  _bossDefeated() {
    if (this.mission) this.mission.bossMs=Math.round((this.waveTimer-this.mission.bossAt)*1000);
    const b = this.boss;
    this.boss = null;
    this.addScore(1500);
    this.hud.hideBoss();
    this.hud.clearNotices();
    audio.stopMusic();
    // Keep the shell on screen until its core ruptures. It cannot aim,
    // be hit, or award a second kill while the outboard charges fire.
    this._wreck=b;
    b.arsenal.destroy();
    b.arsenal=null;
    this.damageFX.collapse(b,()=>{
      if(this._wreck!==b)return;
      b.destroy();
      this._wreck=null;
    });
    this.proj.clearEnemyBullets();
    if (this.wave === FINAL_WAVE) {
      fullGame: this._beginFinale();
    } else {
      this.hud.say('BOWIE', 'Target down! Moving on.', 3);
      this._pendingClear = { kind: "boss", remaining: 3.05 };
    }
  }

  _waveClear(bossBonus = 0) {
    if (this.state !== 'playing') return;
    this.state = 'waveclear';
    this.hazards.clear();
    this.outposts.clear();
    this.hud.clearDialogue();
    this.hud.setCourse(null);
    this.input.setTouchEnabled(false);
    const ws = this.waveStats;
    const acc = ws.shots ? Math.round((ws.hits / ws.shots) * 100) : 0;
    const bonus = ws.kills * 20 + acc * 5 + ws.rings * 30 + bossBonus;
    this.addScore(bonus);
    this.career?.report(this,true);
    this.sortie.onClear(this);
    const gate = this.wave === FREE_THROUGH && this.access && !this.access.full;
    if (gate) {
      this.gateSave = captureFlight(this);
      this.access.preserve(this.gateSave);
    }
    $('res-title').textContent = `WAVE ${this.wave} CLEAR`;
    $('res-kills').textContent = String(ws.kills);
    $('res-acc').textContent = acc + '%';
    $('res-rings').textContent = String(ws.rings);
    $('res-bonus').textContent = '+' + bonus;
    $('wave-results').classList.remove('hidden');
    this.enemies.clear();
    this.pickups.clear();
    const branchHere = (this.wave === 2 || this.wave === 8);   // route choice points
    const upgradeHere = !branchHere && !!this.waveSpec?.boss && this.wave < FINAL_WAVE; // 3-choice upgrade after every boss!
    this._waveClearElapsed = 0;
    this._waveClearFinish = () => {
      if (this.state !== 'waveclear') return;
      clearTimeout(this._waveClearTimer);
      this._waveClearTimer = null;
      this._waveClearFinish = null;
      $('wave-results').classList.add('hidden');
      if (gate) return this.access.gate(this.gateSave);
      if (branchHere) this._showBranch();
      else if (upgradeHere) this._openUpgradeSelect(this.wave + 1, { includeTrophy: false, source: 'boss' });
      else this.loadWave(this.wave + 1);
    };
    this._waveClearTimer = setTimeout(() => this._waveClearFinish?.(), 3400);
  }
  _finishWaveClear() {
    if (this._waveClearFinish) {
      audio.ui();
      this._waveClearFinish();
    }
  }

  /* ================= 3-choice armory upgrade selection ================= */
  _openUpgradeSelect(nextWave, opts = {}) {
    this.state = 'upgrade';
    this.input.setTouchEnabled(false);
    this._upgradeNextWave = nextWave;
    const isRival = opts.source === 'rival';
    const tier = opts.tier ?? 1;
    this._upgradeChoices = rollUpgradeChoices(this.upgradeRanks, { includeTrophy: !!opts.includeTrophy });

    if ($('upgrade-kicker')) {
      $('upgrade-kicker').textContent = isRival
        ? (tier >= 2 ? 'THORNE MK-II SALVAGE // CRIMSON CORE RECOVERED' : 'RIVAL VICTORY // ACE MODULE SALVAGED')
        : `BOSS DEFEATED // WAVE ${this.wave} ARMORY RETROFIT`;
    }
    if ($('upgrade-title')) {
      $('upgrade-title').textContent = isRival ? 'CLAIM ACE UPGRADE' : 'SELECT AIRFRAME MODULE';
    }
    if ($('upgrade-sub')) {
      $('upgrade-sub').textContent = isRival
        ? 'Install 1 permanent upgrade — includes Thorne\'s exclusive Crimson Overdrive!'
        : 'Choose 1 permanent upgrade to power up your Arwing for the waves ahead';
    }

    const wrap = $('upgrade-cards');
    if (wrap) {
      wrap.replaceChildren();
      this._upgradeChoices.forEach((u, i) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'upgrade-card' + (u.exclusive ? ' cat-trophy' : '');
        card.style.setProperty('--card-accent', u.color);
        card.dataset.idx = String(i);
        const rankLabel = u.repeatable
          ? 'INSTANT SUPPLY'
          : u.curRank === 0
            ? `NEW MODULE · <b>LV 1</b> / ${u.maxRank}`
            : `UPGRADE · LV ${u.curRank} → <b>LV ${u.nextRank}</b> / ${u.maxRank}`;
        card.innerHTML =
          `<div class="upgrade-card-top"><span class="upgrade-key">${i + 1}</span><span class="upgrade-cat">${u.category}</span></div>` +
          `<div class="upgrade-head"><div class="upgrade-icon">${u.icon}</div><div><div class="upgrade-name">${u.name}</div><div class="upgrade-rank">${rankLabel}</div></div></div>` +
          `<div class="upgrade-desc">${u.descriptionHtml}</div>`;
        card.addEventListener('click', () => this._chooseUpgrade(i));
        wrap.appendChild(card);
      });
    }
    $('upgrade-screen')?.classList.remove('hidden');
    $('upgrade-screen')?.setAttribute('aria-hidden', 'false');
    audio.ui();
  }

  _chooseUpgrade(idx) {
    if (this.state !== 'upgrade') return;
    const u = this._upgradeChoices[idx];
    if (!u) return;
    const P = this.player;
    const prevMaxHp = this.maxHp;

    if (u.repeatable) {
      if (u.id === 'supply_0') {
        P.bombs = Math.min(this.build.maxBombs, P.bombs + 2);
        this.hp = this.maxHp;
      } else if (u.id === 'supply_1') {
        this.ringMaxHpBonus = Math.min(80, this.ringMaxHpBonus + 15);
        this._recomputeBuild();
        this.hp = this.maxHp;
      } else {
        this.addScore(1500);
        P.bombs = Math.min(this.build.maxBombs, P.bombs + 1);
      }
    } else {
      this.upgradeRanks[u.id] = (this.upgradeRanks[u.id] | 0) + 1;
      this._recomputeBuild();
      if (u.id === 'novabomb') {
        P.bombs = Math.min(this.build.maxBombs, P.bombs + 2);
      } else if (u.id === 'aegis') {
        this.hp = this.maxHp;
      } else if (u.id === 'thorne_trophy') {
        this.hp = Math.min(this.maxHp, this.hp + 35);
      } else if (this.maxHp > prevMaxHp) {
        this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
      }
    }

    $('upgrade-screen')?.classList.add('hidden');
    $('upgrade-screen')?.setAttribute('aria-hidden', 'true');
    audio.pickup();
    this.hud.callout(`${u.name} INSTALLED!`, u.icon, u.color);
    const targetWave = this._upgradeNextWave ?? (this.wave + 1);
    this._upgradeNextWave = null;
    this._upgradeChoices = [];
    this.loadWave(targetWave);
  }

  /* ================= branching route choice ================= */
  _showBranch() {
    this.state = 'branch';
    this.input.setTouchEnabled(false);
    const tier = this.wave >= 8 ? 2 : 1;
    if ($('branch-pursue-name')) {
      $('branch-pursue-name').textContent = tier >= 2 ? 'PURSUE THORNE MK-II' : 'PURSUE THORNE';
    }
    if ($('branch-pursue-desc')) {
      $('branch-pursue-desc').innerHTML = tier >= 2
        ? 'Rematch against <b>Thorne MK-II (Tier II)</b> — laser-deflecting rolls, railgun &amp; Crimson Wingmen! Reward: <b>+6000, +1 Bomb, Full Shield &amp; Ace Upgrade</b>.'
        : 'Break off into an <b>All-Range</b> ace duel with Thorne (Tier I). Reward: <b>+2500 &amp; Ace Armory Upgrade</b>.';
    }
    if ($('branch-guard-desc')) {
      $('branch-guard-desc').innerHTML = 'Hold the line. <b>Full shields, +1000, and +1 Smart Bomb</b> from a grateful squadron.';
    }
    $('branch-screen').classList.remove('hidden');
    audio.alarm();
    this.hud.say('REX', tier >= 2
      ? 'Bowie! Thorne is back in a heavily upgraded MK-II Crimson Phantom — engage him, or guard the fleet?'
      : 'Bowie, Thorne broke off from the fleet. Your call — pursue, or hold the line?', 4);
  }
  _chooseBranch(opt) {
    if (this.state !== 'branch') return;
    $('branch-screen').classList.add('hidden');
    audio.ui();
    const next = this.wave + 1;
    const tier = this.wave >= 8 ? 2 : 1;
    if (opt === 'pursue') {
      this.startRivalDuel(next, tier);
    } else {
      // guard route: defensive reward + a saved squadron
      this.hp = this.maxHp ?? 100;
      this.addScore(1000);
      this.player.bombs = Math.min(this.build?.maxBombs ?? 5, this.player.bombs + 1);
      this.hud.callout('FLEET GUARDED +1000', '✚', '#8bffb0');
      this.loadWave(next);
      this.hud.say('KIT', 'Thanks for holding the line, Bowie! We owe you.', 2.8);
    }
  }

  /** Final-boss aftermath: allow the player to witness the collapse before the debrief. */
  _beginFinale() {
    fullGame: {
      this.state = 'finale';
      this.career?.report(this,true);
      this.sortie.discard();
      this.movie.preload();
      const runStats = this.stats;
      const current = () => this.stats === runStats && this.state === 'finale';
      this.timeScale = 0.42;
      this.wingmates.setVisible(true);
      this.hud.flash(.24, 170);
      this.hud.clearDialogue();
      this.hud.say('BOWIE', 'Break clear!', .76);
      // Keep the three voices and their pauses inside the 4.7 s flyout.
      this.hud.say('VEGA', 'All clear!', .96);
      this.hud.say('NOVA', 'Rift closed.', .96);
      this.hud.say('KIT', 'We did it!', .85);
      setTimeout(() => { if (current()) this.hud.banner('ZENITH ARK DOWN', 'FORM UP FOR HOME'); }, 3460);
      setTimeout(() => { if (current()) this._victory(); }, 4700);
    }
  }

  _victory() {
    fullGame: {
      if (this.state !== 'finale') return;
      this.state = 'movie';
      this.input.setTouchEnabled(false);
      this.timeScale = 1;
      this.wingmates.setVisible(true);
      audio.setMovie(true);
      this.hud.clearDialogue();
      this.hud.hide();
      const acc = this.stats.shots ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0;
      const wasUnlocked = this.progress.afterburnerUnlocked;
      this.progress.afterburnerUnlocked = true;
      this.progress.clears += 1;
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      this.progress.bestAccuracy = Math.max(this.progress.bestAccuracy, acc);
      this._saveProgress();
      this._refreshUnlockUI();
      $('ending-unlock').textContent = wasUnlocked
        ? `AFTERBURNER+ // CLEAR DATA UPDATED — ${this.progress.clears} SORTIES`
        : 'AFTERBURNER+ // VETERAN ROUTE UNLOCKED · SIGNAL ARCHIVE RECOVERED';
      $('vic-score').textContent = String(this.score);
      $('vic-kills').textContent = String(this.stats.kills);
      $('vic-acc').textContent = acc + '%';
      $('end-score').textContent = String(this.score).padStart(6, '0');
      $('end-kills').textContent = String(this.stats.kills).padStart(3, '0');
      $('end-acc').textContent = acc + '%';
      $('victory-screen')?.classList.add('hidden');
      // Save the clear before playback. Only the debrief and ranking wait on video.
      const completedRun = this.stats;
      this.movie.play(() => {
        if (this.stats !== completedRun || this.state !== 'movie') return;
        this.state = 'victory';
        audio.setMovie(false);
        audio.playTrack('ending');
        audio.comms('missionCompleted', 0.32);
        $('ending-screen').classList.remove('hidden');
        setTimeout(() => { if (this.stats === completedRun && this.state === 'victory') this._offerRankEntry('complete'); }, 4450);
      });
    }
  }

  /* ================= helpers ================= */
  _toScreen(v) {
    _v2.copy(v).project(this.camera);
    if (_v2.z > 1) return null;
    return { x: (_v2.x * 0.5 + 0.5) * innerWidth, y: (-_v2.y * 0.5 + 0.5) * innerHeight };
  }

  _navigateCards() {
    const key = this.state;
    const menu = key === 'branch' || key === 'mode' || key === 'upgrade';
    if (this._padMenu !== key || !this.input.gamepad.connected) {
      this._padCard?.classList.remove('pad-selected');
      this._padCard = null;
      this._padMenu = key;
      this._padIndex = 0;
    }
    if (!menu || !this.input.gamepad.connected || this.paused) return;
    if (key === 'mode' && this.input.justPressed('KeyB')) { this._cancelMode(); return; }
    const step = Number(this.input.justPressed('PadNext')) - Number(this.input.justPressed('PadPrevious'));
    if (!step && this._padCard?.isConnected && !this.input.justPressed('GamepadConfirm')) return;
    const cards = document.querySelectorAll('#' + key + '-screen .' + key + '-card:not(.hidden)');
    if (!cards.length) return;
    this._padIndex = (this._padIndex + step + cards.length) % cards.length;
    this._padCard?.classList.remove('pad-selected');
    this._padCard = cards[this._padIndex];
    this._padCard.classList.add('pad-selected');
    if (key === 'mode') this._padCard.focus({preventScroll:true});
    this._padCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (this.input.justPressed('GamepadConfirm')) this._padCard.click();
  }

  /* ================= main update ================= */
  update(rawDt) {
    if (this.state==='access' || this.state==='loading' || this.exitDialog?.open) return;
    if (this.state === 'movie') {
      this.input.pollGamepad();
      if (this.input.justPressed('GamepadPause')) this.movie?.requestSkip();
      this.input.endFrame();
      return;
    }
    if (!Number.isFinite(rawDt) || rawDt < 0) rawDt = 1 / 60;
    this._frameNum++;
    this.input.pollGamepad();
    if(this.state==='duel'){
      if(this.duel.live)this._updatePerformance(rawDt);
      this.duel.update(rawDt);
      this.input.endFrame();
      return;
    }
    this._navigateCards();
    if (this.input.justPressed('GamepadPause') && (this.state === 'playing' || this.paused || this.state === 'options')) {
      this._togglePause();
    }
    if (this.input.justPressed('GamepadConfirm') && !this.paused) {
      if (this.state === 'waveclear' && this._waveClearElapsed >= 0.85) this._finishWaveClear();
      else if (['title', 'gameover', 'victory'].includes(this.state)) this._confirm();
    }
    // The title and flight selector have opaque painted backdrops. Keep
    // controller navigation live without simulating a second, hidden flight.
    if (!this.zone || this.state === 'title' || this.state === 'mode' || this.state === 'options') {
      this.input.endFrame();
      return;
    }
    if (this.state === 'waveclear' && !this.paused) this._waveClearElapsed += rawDt;
    if (this.fxLight.intensity > 0.15) {
      this.fxLight.intensity = damp(this.fxLight.intensity, 0, this._fxLightDecay, rawDt);
    } else if (this.fxLight.intensity !== 0) {
      this.fxLight.intensity = 0;
    }
    if (this._deflectPopCd > 0) this._deflectPopCd = Math.max(0, this._deflectPopCd - rawDt);

    if (!this.paused) this._updatePerformance(rawDt);
    if (!Number.isFinite(this.timeScale)) this.timeScale = 1;
    if (!Number.isFinite(this.shake)) this.shake = 0;
    const P0 = this.player;
    if (!Number.isFinite(P0.x) || !Number.isFinite(P0.y)) { P0.x = 0; P0.y = 12; P0.vx = P0.vy = 0; }
    if (!Number.isFinite(P0.vx) || !Number.isFinite(P0.vy)) { P0.vx = P0.vy = 0; }
    if (!Number.isFinite(this.camera.position.x) || !Number.isFinite(this.camera.position.y)) {
      this.camera.position.set(P0.x * 0.5, 7.6 + P0.y * 0.48, 14);
    }
    const dt = Math.min(rawDt, 0.05) * this.timeScale;
    this.timeScale = damp(this.timeScale, 1, 2, rawDt);

    // fog blending
    this.scene.fog.color.lerp(this._fogTarget.color, Math.min(1, rawDt * 0.8));
    this.scene.fog.near = damp(this.scene.fog.near, this._fogTarget.near, 0.8, rawDt);
    this.scene.fog.far = damp(this.scene.fog.far, this._fogTarget.far, 0.8, rawDt);

    if (this.paused) {
      audio.updateEngine(1, 0, false, false);
      this.input.endFrame();
      return;
    }

    // Keep the defeated encounter isolated from its already-completed wave.
    const pending = this._pendingClear;
    if (pending && this.state === 'playing' && (pending.remaining -= pending.kind==='boss' ? dt : rawDt) <= 0) {
      this._pendingClear = null;
      if (pending.kind === 'rival') this._rivalDefeated(pending.tier);
      else this._waveClear(1500);
    }
    const playing = this.state === 'playing' || this.state === 'waveclear' || this.state === 'finale';
    if (this.state === 'playing' && !this._pendingClear) {
      advanceDrive(this.player, this.input, dt, this.build?.boostRegenMul);
    } else if (this.player.speedFactor !== 1 || this.player.drive) {
      resetDrive(this.player);
    }
    audio.updateEngine(
      this.player.speedFactor,
      clamp(Math.abs(this.player.vx) / 145, 0, 1),
      this.player.rolling,
      playing
    );
    const bossHold = this.boss?.alive;
    const scroll = playing
      ? BASE_SCROLL * this.player.speedFactor * (bossHold ? 0.4 : 1)
      : BASE_SCROLL * 0.55;

    this.sky.update(dt, this.camera);
    this.terrain.update(dt, scroll);
    if (this.state==='playing' && !this._pendingClear && !this.bossSpawned && !this.rival.active)
      this.hazards.update(this,audio,scroll,dt);
    this.props.update(dt, scroll);
    this.atmosphere.update(dt, scroll, this.player);
    const skimming=playing && this.state==='playing' && !this._pendingClear && this.player.y<12;
    this.particles.update(dt,scroll,skimming?this.player:null,skimming?surface(this.zone?.id):null);
    this.debris.update(dt,this.damageFX);

    if (playing) {
      this._startX = this.player.x;
      this._startY = this.player.y;
      this._startZ = PLAYER_Z + this.player.zShift;
      if (this.state === 'playing' && !this._pendingClear) {
        this.wingSweep.start(dt);
        this.player.update(dt, this.input, this);
        this.wingSweep.end();
        this.outposts.update(this,dt,audio);
        this._updateWeapons(dt);
      }
      this.enemies.update(dt, scroll, this.player, this.proj, this);
      this._steerLasers(dt);
      this.proj.update(dt, scroll, this.player, this.particles);
      this.pickups.update(dt, scroll, this.player, (kind, pos, chainInfo) => this._collect(kind, pos, chainInfo));
      if (this.state === 'playing' || this.state === 'finale') this.wingmates.update(dt, this.player, this.enemies, this.proj);
      if (this.boss?.alive) {
        this.boss.update({ dt, player: this.player, proj: this.proj, game: this, scroll, time: this.waveTimer });
        this.boss.arsenal.update(dt,this,scroll);
        this.hud.setBossHp(this.boss.hp / this.boss.maxHp);
      }
      if (this.rival.active) this.rival.update(dt, this.player, this.proj, this);
      if (this.state === 'playing' && !this._pendingClear) {
        if (this.overdriveT > 0) this.overdriveT = Math.max(0, this.overdriveT - dt);
        this.hazards.collide(this);
        if(this.state==='playing') this._collisions(dt);
        if (this.state === 'playing' && !this.rival.active) {
          const reward=this.terrain.flyCourse(dt*scroll,PLAYER_Z,this._startX,this._startY,this.player);
          if (reward) {
            this.addScore(reward.points);
            if (reward.clean) {
              this.flightRadio.signal('clean');
              this.player.meter=Math.min(100,this.player.meter+20);
              this.hud.callout('CLEAN RUN +300  •  BOOST','✦','#70ffe8');
              this.particles.boostRing(this.player.x,this.player.y,PLAYER_Z-4,0x50ffe6,1.2);
              audio.pickup();
            } else audio.ui();
          }
          const lane = this.terrain.flyPass(dt*scroll, PLAYER_Z, this._startX, this._startY, this.player, this.hud);
          if (lane) {
            this.addScore(lane.score);
            this.player.meter = Math.min(100, this.player.meter + lane.boost);
            this.hud.callout(`RIDGE PASS +${lane.score}  •  BOOST`, '»', '#' + lane.color.toString(16));
            this.particles.boostRing(lane.x, lane.y, PLAYER_Z - 4, lane.color, 1.3);
            audio.pickup();
          }
        }
        if (!this.rival.active) this._updateWaveScript(dt);   // duel pauses the wave script
        if (this.comboTimer > 0) {
          this.comboTimer -= dt;
          if (this.comboTimer <= 0) this._breakCombo();
        }
      }
    }

    this._updateCamera(dt, scroll);
    this._updateHud(dt, scroll);
    this.hud.update(rawDt);
    this.input.endFrame();
  }

  _collect(kind, pos, chainInfo = null) {
    const P = this.player;
    const maxHp = this.maxHp ?? 100;
    const maxLaser = this.build?.maxLaserLevel ?? 3;
    const maxBombs = this.build?.maxBombs ?? 5;
    if (kind === 'ring') {
      const step = chainInfo?.chainStep ?? 0;
      const pts = Math.round((50 + (step > 1 ? (step - 1) * 25 : 0)) * (this.build?.scoreMul ?? 1));
      this.addScore(pts);
      this.waveStats.rings++; this.stats.rings++;
      this.hp = Math.min(maxHp, this.hp + 4);
      audio.ring();
      this.particles.emit(pos.x, pos.y, pos.z, { count: 10, speed: 12, color: 0xffd870, life: 0.4, size: 2.2 });
      this.particles.ring(pos.x, pos.y, pos.z, { color: 0xffd870, radius: 9, dur: 0.4 });
      if (chainInfo?.chainComplete) {
        // FULL RING CHAIN REWARD: Permanent +5 Max Shield, +25 Shield, +Laser Level OR 7s Prismatic Overdrive!
        const chainBonus = Math.round((300 + chainInfo.chainTotal * 80) * (this.build?.scoreMul ?? 1));
        this.addScore(chainBonus);
        this.ringMaxHpBonus = Math.min(40, this.ringMaxHpBonus + 5);
        this._recomputeBuild();
        this.hp = Math.min(this.maxHp, this.hp + 25);
        P.meter = 100;
        let msg = `RING CHAIN! +${chainBonus}`;
        if (P.laserLevel < this.build.maxLaserLevel) {
          P.laserLevel++;
          msg = P.laserLevel >= 4 ? 'RING CHAIN // PLASMA LV.4!' : 'RING CHAIN // LASER UP!';
        } else {
          this.overdriveT = Math.max(this.overdriveT, 7.0);
          msg = 'RING CHAIN // OVERDRIVE 7s!';
        }
        audio.pickup();
        this.hud.callout(msg, '✦', '#ffe678');
        this.hud.killPop(this._toScreen(pos), chainBonus, 'RING CHAIN!', 'ring-chain');
        this.particles.emit(pos.x, pos.y, pos.z, { count: 22, speed: 22, color: 0xffe878, color2: 0x72f8ff, life: 0.65, size: 2.8 });
        this.particles.ring(pos.x, pos.y, pos.z, { color: 0x72f8ff, radius: 18, dur: 0.55 });
      } else if (step >= 2) {
        this.hud.killPop(this._toScreen(pos), pts, `RING ×${step}`, 'ring-chain');
      }
    } else if (kind === 'laser') {
      if (P.laserLevel < maxLaser) {
        P.laserLevel++;
        const lbl = P.laserLevel >= 4 ? 'PLASMA LV.4 ONLINE!' : P.laserLevel === 3 ? 'HYPER LASER!' : 'LASER UP!';
        this.hud.callout(lbl, '◆', P.laserLevel >= 4 ? '#ffe066' : '#ffd36b');
        if (!lessons[this.wave] && this.flightRadio.canChat())
          this.hud.say('JUNO', P.laserLevel >= 4 ? 'Overcharge Plasma LV.4 active — tear straight through them!' : P.laserLevel >= 3 ? 'Hyper lasers online!' : 'Twin lasers online!', 2.2);
      } else {
        this.addScore(Math.round(300 * (this.build?.scoreMul ?? 1)));
        this.overdriveT = Math.max(this.overdriveT, 3.8);
        this.hud.callout('MAX LASER // OVERDRIVE!', '⚡', '#ffe466');
      }
      audio.pickup();
      this.particles.emit(pos.x, pos.y, pos.z, { count: 14, speed: 16, color: 0xffd36b, color2: 0xff9020, life: 0.5, size: 2.4 });
    } else if (kind === 'bomb') {
      if (P.bombs < maxBombs) {
        P.bombs++;
        this.hud.callout('BOMB +1', '❖', '#7fe9ff');
      } else {
        this.addScore(Math.round(250 * (this.build?.scoreMul ?? 1)));
        this.hud.callout('BOMBS FULL +250', '❖', '#7fe9ff');
      }
      audio.pickup();
      this.particles.emit(pos.x, pos.y, pos.z, { count: 14, speed: 16, color: 0x7fe9ff, life: 0.5, size: 2.4 });
    } else if (kind === 'health') {
      const heal = Math.max(35, Math.round(maxHp * 0.36));
      this.hp = Math.min(maxHp, this.hp + heal);
      audio.pickup();
      this.hud.callout(`SHIELD +${heal}`, '✚', '#ff8fb0');
      this.particles.emit(pos.x, pos.y, pos.z, { count: 14, speed: 16, color: 0xff8fb0, life: 0.5, size: 2.4 });
    }
  }

  _updateCamera(dt, scroll) {
    const P = this.player;
    const boostK = clamp((P.speedFactor - 1) / 0.85, -1, 1);
    const cam = this.camera;
    this.camKick = damp(this.camKick, 0, 7.5, dt);
    // Closer, tighter Star Fox dogfight chase cam: enemies & allies loom much larger!
    const backZ = PLAYER_Z + 30 + boostK * -3.5 + this.camKick * 2.2;
    _v1.set(P.x, P.y + 4.8, backZ);
    cam.position.x = damp(cam.position.x, _v1.x, 9, dt);
    cam.position.y = damp(cam.position.y, _v1.y, 9, dt);
    cam.position.z = damp(cam.position.z, _v1.z, 5.5, dt);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3.2);
      cam.position.x += rand(-1, 1) * this.shake * 0.58;
      cam.position.y += rand(-1, 1) * this.shake * 0.48;
    }
    cam.lookAt(cam.position.x + (P.x - cam.position.x) * 0.42, P.y + 1.4, PLAYER_Z - 85);
    cam.rotation.z += clamp(-P.vx * 0.0012, -0.09, 0.09) + P.rollAngle * 0.022;
    const wantFov = 65 + boostK * 9 + this.camKick * 3.0;
    cam.fov = damp(cam.fov, wantFov, 5.5, dt);
    // Leave room for the swept-back tips at full brake on narrow phones.
    // Keep the chase distance, speed-dependent FOV and physical span intact.
    cam.zoom = this.fighter === 'skyblazer' ? 1 : Math.min(1, cam.aspect / .68);
    cam.updateProjectionMatrix();
    this.bloom.strength = 0.34 + Math.max(boostK, 0) * 0.22 + this.camKick * 0.14;
  }

  _updateHud(dt, scroll) {
    const P = this.player;
    this.hud.setBars(this.hp, P.meter, this.maxHp ?? 100);
    this.hud.setFlightState(P.speedFactor, P.releaseDrive);
    this.hud.setScore(this.score);
    this.hud.setLives(Math.max(this.lives, 0));
    this.hud.setLaserLevel(P.laserLevel, this.build?.maxLaserLevel ?? 3);
    this.hud.setBombs(P.bombs, this.build?.maxBombs ?? 5);
    this.hud.setUpgrades(formatUpgradeBadges(this.upgradeRanks), this.overdriveT);
    this.hud.setBombPrompt(this.proj.bombs.some((b) => b.active));
    if (this.combo >= 2) this.hud.setComboTimer(this.comboTimer / (this.build?.comboDur ?? 2.6));

    const waveProg = this.waveSpec ? clamp(this.waveTimer / Math.max(1, this.waveSpec.length), 0, 1) : 0;
    this.hud.setWaveProgress(
      this.wave,
      FINAL_WAVE,
      this.zone?.name ?? '',
      waveProg,
      this.enemies.aliveCount,
      this.rival.active ? 'RIVAL DUEL' : ''
    );

    const courseChunk = this.state==='playing' && !this.rival.active ? this.terrain.courseAt(PLAYER_Z,275) : null;
    this.hud.setCourse(courseChunk?.userData.course,P,
      this.state==='playing'&&!this.rival.active?this.hazards.warning:null);

    // reticles + soft aim-assist target snap
    P.aimNear(_v1);
    const near = this._toScreen(_v1);
    P.aimFar(_v1);
    const far = this._toScreen(_v1);
    const aimTarget = !P.charging ? this._findAimAssistTarget(far) : null;
    if (near && far) this.hud.reticle(near, far, this._chargeLocks.length > 0, !!aimTarget);
    // charge ring + multi-lock markers
    if (P.charging && far) this.hud.charge(P.charge, far.x, far.y);
    else this.hud.charge(0, 0, 0);
    const lockPos = [];
    for (let i = 0; i < this._chargeLocks.length; i++) {
      const s = this._toScreen(this._chargeLocks[i].pos());
      if (s) lockPos.push(s);
    }
    this.hud.locks(lockPos);
    const focus=this.outposts.focus;
    this.hud.outpost(focus,focus && this._toScreen(focus.mesh.position));

    // Off-screen threat edge indicators (flanking attackers & incoming homing/heavy rounds)
    const W = innerWidth, H = innerHeight, pad = 34;
    const threats = [];
    const pushThreat = (pos, kind, urgency) => {
      const s = this._toScreen(pos);
      if (!s) return;
      if (s.x >= pad && s.x <= W - pad && s.y >= pad && s.y <= H - pad) return;
      const dx = s.x - W * 0.5, dy = s.y - H * 0.5;
      const angleDeg = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      // Intersect ray from screen center with viewport edge box
      const hw = W * 0.5 - pad, hh = H * 0.5 - pad;
      const scale = Math.min(hw / Math.max(Math.abs(dx), 0.001), hh / Math.max(Math.abs(dy), 0.001));
      threats.push({
        x: W * 0.5 + dx * scale,
        y: H * 0.5 + dy * scale,
        angleDeg,
        kind,
        urgency,
        opacity: clamp(0.45 + urgency * 0.55, 0.45, 1),
      });
    };
    // A single predicted crossing point for curved ordnance, airbursts
    // and fast bolts. Reproject every frame as the rail speed changes.
    let eta=Infinity;
    const target=this._incomingPoint ??= new THREE.Vector3();
    for (const b of this.proj.ebullets) {
      if (!b.active || b.deflected) continue;
      const bp = b.mesh.position;
      if (this.state==='playing' && (b.gravity || b.curveX || b.btype==='shard' || b.btype==='bolt' ||
          b.btype==='venom' || b.btype==='rail' || b.btype==='flak' || b.btype==='superwave')) {
        const seconds=incomingShot(b,P,PLAYER_Z+P.zShift,scroll,_v1);
        if (seconds<eta && !this.terrain.traceCourse(bp,_v1)) {
          eta=seconds;
          target.copy(_v1);
        }
      }
      if (bp.z > -125 && bp.z < PLAYER_Z + 4 && (b.homing || b.radius > 1.35)) {
        pushThreat(bp, 'missile', clamp((bp.z + 125) / 105, 0, 1));
      }
    }
    for (const e of this.enemies.list) {
      if (e.dying || e.type === 'mine') continue;
      const ep = e.mesh.position;
      if (ep.z > -155 && ep.z < PLAYER_Z - 2) {
        pushThreat(ep, 'enemy', clamp((ep.z + 155) / 135, 0, 1) * 0.85);
      }
    }
    this.hud.incoming(eta<Infinity ? this._toScreen(target) : null,eta);
    threats.sort((a, b) => b.urgency - a.urgency);
    this.hud.setThreats(threats.slice(0, 4));
  }

  render() {
    if(this.state==='duel')return this.duel.view?.draw();
    // The pause controls are HTML. A resize, quality change or restored
    // WebGL context invalidates the still frame via _resizeBloom.
    if (!this.zone || this.state === 'title' || this.state === 'mode' || this.state === 'options' ||
        this.state === 'movie' || (this.paused && this._pausedFrame)) return;
    this.terrain.vapour.update(this.terrain.chunks,this._qualityIndex);
    this.waterMirror.draw(this.renderer,this.camera,this.terrain,this._qualityIndex);
    // Emergency tier skips the full-screen post chain but leaves world/HUD
    // rendering and all combat simulation intact.
    if (this._qualityPresets[this._qualityIndex].post) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    this._pausedFrame = this.paused;
  }
}
