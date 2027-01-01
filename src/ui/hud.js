import { radio, RADIO_GAP } from '../core/radio.mjs';
import { approachDirection } from '../world/hazardPath.mjs';
import { audio } from '../core/audio.js';
import { clamp } from '../core/util.js';

const $ = (id) => document.getElementById(id);

function svgPortrait(bg, fg, glyph) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${bg}"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke="${fg}" stroke-width="5" opacity=".8"/>
    <text x="50" y="64" font-size="42" font-family="sans-serif" font-weight="bold" fill="${fg}" text-anchor="middle">${glyph}</text>
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const PORTRAITS = {
  SABLE: './assets/ui/portrait_sable.svg',
  BOWIE: './assets/ui/portrait_bowie.png',
  THORNE: './assets/ui/portrait_thorne.png',
  REX: svgPortrait('#2c2464', '#f7b733', '★'),
  JUNO: svgPortrait('#1d4a66', '#7fe9ff', '✦'),
  VEGA: './assets/ui/portrait_vega.png',   // falcon ace
  NOVA: './assets/ui/portrait_nova.png',   // tree frog
  KIT: './assets/ui/portrait_kit.png',     // red fox
};

export class Hud {
  constructor() {
    this.el = {
      hud: $('hud'),
      hpFill: $('bar-hp-fill'), hpLag: $('bar-hp-lag'), hpVal: $('bar-hp-val'), hpBar: $('bar-hp'),
      boostFill: $('bar-boost-fill'), speed: $('speed-factor'),
      boostLabel: $('bar-boost').querySelector('.bar-label'),
      laserPips: $('laser-pips'), bombGems: $('bomb-gems'), upgradeBadges: $('upgrade-badges'),
      score: $('score'), lives: $('lives-num'),
      course: $('course-guide'), courseName: $('course-name'), courseArrow: $('course-arrow'), courseCount: $('course-count'),
      waveStatus: $('wave-status'), waveTag: $('wave-tag'), waveZone: $('wave-zone'),
      waveHostiles: $('wave-hostiles'), waveProgFill: $('wave-progress-fill'),
      btnAuto: $('btn-hud-autofire'), btnMute: $('btn-hud-mute'), btnPause: $('btn-hud-pause'),
      volley: $('boss-volley'), bossBar: $('boss-bar'), bossName: $('boss-name'), bossFill: $('boss-fill'),
      waveBanner: $('wave-banner'), waveTop: $('wave-banner-top'), waveSub: $('wave-banner-sub'),
      alert: $('alert-banner'),
      bossFillLag: $('boss-fill-lag'), bossTicks: $('boss-ticks'), bossPhase: $('boss-phase'), bossSkull: $('boss-skull'),
      callout: $('callout'), calloutIcon: $('callout-icon'), calloutText: $('callout-text'),
      bombPrompt: $('bomb-prompt'),
      combo: $('combo'), comboX: $('combo-x'), comboBarFill: $('combo-bar-fill'),
      wingStatus: $('wing-status'),
      rivalMark: $('rival-marker'), rivalMarkSvg: $('rival-marker')?.querySelector('svg'),
      threatLayer: $('threat-indicators'), incoming: $('incoming-shot'),
      dlg: $('dialogue'), dlgImg: $('dlg-img'), dlgName: $('dlg-name'), dlgControl: $('dlg-control'), dlgText: $('dlg-text'),
      retNear: $('reticle-near'), retFar: $('reticle-far'), lockLayer: $('lock-markers'),
      outpost: $('outpost-tag'), killPopups: $('kill-popups'),
      chargeRing: $('charge-ring'), chargeArc: $('charge-arc'),
      hurt: $('hurt-flash'), white: $('white-flash'), vignette: $('vignette'),
      perfBadge: $('perf-badge'), contextLost: $('context-lost-banner'),
    };
    this._pips = []; this._gems = []; this._wingRows = {};
    // laser-power level → laser-bolt icons; bomb count → bomb icons
    const LASER_SVG = '<svg viewBox="0 0 22 12"><path fill="currentColor" d="M4 1h11l6 5-6 5H4l4-5z"/><path d="M1 3l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
    const BOMB_SVG = '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M6 2h4v2l3 2 1 5-3 4H5l-3-4 1-5 3-2z"/><path stroke="#132339" stroke-width="1.5" fill="none" d="M5 10h6M8 7v6"/><path stroke="currentColor" d="M10 2l2-1h2"/></svg>';
    for (let i = 0; i < 4; i++) {
      const p = document.createElement('div');
      p.className = i === 3 ? 'pip lv4' : 'pip';
      p.innerHTML = LASER_SVG;
      if (i === 3) p.style.display = 'none';
      this.el.laserPips.appendChild(p); this._pips.push(p);
    }
    for (let i = 0; i < 7; i++) {
      const g = document.createElement('div'); g.className = 'gem'; g.innerHTML = BOMB_SVG;
      if (i >= 5) g.style.display = 'none';
      this.el.bombGems.appendChild(g); this._gems.push(g);
    }
    this._lockPool = [];
    for (let i = 0; i < 8; i++) {
      const m = document.createElement('div'); m.className = 'lock-marker';
      m.style.display = 'none';
      this.el.lockLayer.appendChild(m);
      this._lockPool.push(m);
    }
    // Pool of 4 directional off-screen threat chevrons
    this._threatPool = [];
    if (this.el.threatLayer) {
      for (let i = 0; i < 4; i++) {
        const el = document.createElement('div');
        el.className = 'threat-arrow';
        el.innerHTML = '<svg viewBox="0 0 32 32"><path d="M16 3 L28 25 L16 19 L4 25 Z"/></svg>';
        el.style.display = 'none';
        this.el.threatLayer.appendChild(el);
        this._threatPool.push({ el, svg: el.querySelector('svg') });
      }
    }

    this._dlgQueue = [];
    this._dlgActive = null;
    this._dlgGap = 0;
    this._dlgChar = 0; this._dlgTimer = 0;
    this._bannerT = 0; this._alertT = 0; this._score = -1;
    this._lastHpText = '';
    this._lastWaveKey = '';
    this._lastUpgKey = '';
  }

  show() { this.el.hud.classList.remove('hidden'); }
  hide() { this.el.hud.classList.add('hidden'); }

  setBars(hp, boost, maxHp = 100) {
    const cap = Math.max(1, maxHp);
    const k = clamp(hp / cap, 0, 1);
    this.el.hpFill.style.transform = `scaleX(${k})`;
    if (this.el.hpLag) this.el.hpLag.style.transform = `scaleX(${k})`;
    this.el.hpFill.classList.toggle('low', k < 0.30);
    this.el.hpBar?.classList.toggle('overcap', cap > 100);
    if (this.el.hpVal) {
      const cur = Math.max(0, Math.ceil(hp));
      const txt = cap > 100 ? `${cur}/${cap}` : String(cur);
      if (txt !== this._lastHpText) {
        this._lastHpText = txt;
        this.el.hpVal.textContent = txt;
      }
    }
    this.el.boostFill.style.transform = `scaleX(${clamp(boost / 100, 0, 1)})`;
    this.el.hud.classList.toggle('is-low-hp', hp > 0 && k < 0.30);
  }

  setFlightState(speedFactor, releaseDrive) {
    const label = releaseDrive ? 'RELEASE' : speedFactor < .78 ? 'BRAKE' : 'BOOST';
    const readout = Math.round(speedFactor*100);
    if (readout !== this._speed) {
      this._speed = readout;
      this.el.speed.textContent = (readout/100).toFixed(2)+'×';
    }
    if (this.el.boostLabel.textContent !== label) this.el.boostLabel.textContent = label;
    this.el.hud.classList.toggle('is-boosting', speedFactor > 1.32);
    this.el.hud.classList.toggle('is-braking', speedFactor < 0.78);
  }

  setCourse(course,player,warning=null) {
    const el=this.el;
    if(warning) {
      const a=warning.event;
      if(this._course!==a){
        this._course=a;
        el.courseName.textContent=a.shape.label;
        el.course.classList.remove('hidden');
        el.course.classList.add('hazard');
        el.course.classList.toggle('meteor',a.kind==='shower');
        el.hud.classList.add('in-course');
      }
      if(a.kind==='shower'){
        const t=Math.max(0,warning.duration-warning.elapsed);
        const hint=player.meter<12 && !player.drive ? 'BANK AWAY' : a.shape.hint;
        const count=t.toFixed(1)+'s';
        if(el.courseArrow.textContent!==count)el.courseArrow.textContent=count;
        if(el.courseCount.textContent!==hint)el.courseCount.textContent=hint;
        el.course.classList.remove('on-line');
        el.course.style.setProperty('--approach',(1-t/warning.duration).toFixed(3));
        return;
      }
      const arrow=approachDirection(warning,player);
      const clear=arrow==='◎', hint=clear?'CLEAR':a.shape.hint;
      if(el.courseArrow.textContent!==arrow)el.courseArrow.textContent=arrow;
      if(el.courseCount.textContent!==hint)el.courseCount.textContent=hint;
      el.course.classList.toggle('on-line',clear);
      el.course.style.setProperty('--approach',clamp(1-warning.ahead/(a.shape.wild?182:153),0,1).toFixed(3));
      return;
    }
    if(this._course?.shape)el.course.classList.remove('hazard','meteor');
    if (!course || course.done) {
      if (this._course) {
        el.course.classList.add('hidden');
        el.hud.classList.remove('in-course');
      }
      this._course=null;
      return;
    }
    if (this._course!==course) {
      this._course=course;
      el.courseName.textContent=course.name;
      el.course.classList.remove('hidden');
      el.hud.classList.add('in-course');
    }
    const key=course.checks[course.next];
    let arrow='◎';
    if (key) {
      const x=key.x+key.section.dx-player.x,y=key.y+key.section.dy-player.y;
      if (Math.hypot(x/key.w,y/key.h)>.39) {
        arrow=['→','↗','↑','↖','←','↙','↓','↘'][(8+Math.round(Math.atan2(y,x)*4/Math.PI))%8];
      }
    }
    if (el.courseArrow.textContent!==arrow) el.courseArrow.textContent=arrow;
    const count=course.hits+'/'+course.checks.length;
    if (el.courseCount.textContent!==count) el.courseCount.textContent=count;
    el.course.classList.toggle('on-line',arrow==='◎');
  }

  setWaveProgress(wave, totalWaves, zoneName, progress01, hostiles, modeLabel = '') {
    const el = this.el.waveStatus;
    if (!el) return;
    const bossVisible = !this.el.bossBar.classList.contains('hidden');
    el.classList.toggle('hidden', bossVisible);
    if (bossVisible) return;
    const tag = `W${String(wave).padStart(2, '0')} / ${String(totalWaves).padStart(2, '0')}`;
    const zone = modeLabel || zoneName || '';
    const hos = modeLabel ? 'ENGAGE' : `HOSTILES ${String(hostiles).padStart(2, '0')}`;
    const key = `${tag}|${zone}|${hos}`;
    if (key !== this._lastWaveKey) {
      this._lastWaveKey = key;
      if (this.el.waveTag) this.el.waveTag.textContent = tag;
      if (this.el.waveZone) this.el.waveZone.textContent = zone;
      if (this.el.waveHostiles) this.el.waveHostiles.textContent = hos;
    }
    if (this.el.waveProgFill) {
      this.el.waveProgFill.style.transform = `scaleX(${clamp(progress01, 0, 1)})`;
    }
  }

  setQuickTools({ autoFire, muted }) {
    if (this.el.btnAuto) {
      this.el.btnAuto.classList.toggle('is-on', !!autoFire);
      this.el.btnAuto.setAttribute('aria-pressed', autoFire ? 'true' : 'false');
    }
    if (this.el.btnMute) {
      this.el.btnMute.classList.toggle('is-muted', !!muted);
      this.el.btnMute.textContent = muted ? 'MUTE' : 'SFX';
      this.el.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  setBombPrompt(visible) {
    if (!this.el.bombPrompt) return;
    this.el.bombPrompt.classList.toggle('hidden', !visible);
  }

  setPerf(fps, tierName, isAuto, visible) {
    const el = this.el.perfBadge;
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    if (!visible) return;
    const text = `${Math.round(fps)} FPS · ${isAuto ? `AUTO:${tierName}` : tierName}`;
    if (text !== this._lastPerfText) {
      this._lastPerfText = text;
      el.textContent = text;
      el.classList.toggle('is-lite', tierName === 'FAST' || tierName === 'LITE');
    }
  }

  setContextLost(lost) {
    this.el.contextLost?.classList.toggle('hidden', !lost);
  }

  setScore(v) {
    if (v === this._score) return;
    this._score = v;
    this.el.score.textContent = String(Math.min(v, 999999)).padStart(4, '0');
  }
  setLives(v) { this.el.lives.textContent = '×' + v; }
  setLaserLevel(lv, maxLv = 3) {
    const cap = Math.max(3, maxLv, lv);
    this._pips.forEach((p, i) => {
      p.style.display = i < cap ? '' : 'none';
      p.classList.toggle('on', i < lv);
    });
  }
  setBombs(n, maxBombs = 5) {
    const cap = Math.max(5, maxBombs, n);
    this._gems.forEach((g, i) => {
      g.style.display = i < cap ? '' : 'none';
      g.classList.toggle('on', i < n);
    });
  }
  setUpgrades(badges = [], overdriveT = 0) {
    const el = this.el.upgradeBadges;
    if (!el) return;
    const ovSec = overdriveT > 0 ? Math.ceil(overdriveT) : 0;
    const key = `${ovSec}|` + badges.map((b) => `${b.id}:${b.label}`).join(',');
    if (key === this._lastUpgKey) return;
    this._lastUpgKey = key;
    const show = badges.length > 0 || ovSec > 0;
    el.classList.toggle('hidden', !show);
    if (!show) { el.replaceChildren(); return; }
    el.replaceChildren();
    if (ovSec > 0) {
      const ov = document.createElement('span');
      ov.className = 'upg-badge overdrive';
      ov.textContent = `✦ OVERDRIVE ${ovSec}s`;
      el.appendChild(ov);
    }
    for (const b of badges) {
      const chip = document.createElement('span');
      chip.className = 'upg-badge' + (b.trophy ? ' trophy' : '');
      chip.style.setProperty('--upg-col', b.color);
      chip.textContent = `${b.icon} ${b.label}`;
      el.appendChild(chip);
    }
  }

  /* ---- boss ---- */
  showBoss(name, phases = 1) {
    this.el.bossName.textContent = name;
    this.el.bossBar.classList.remove('hidden');
    this.el.waveStatus?.classList.add('hidden');
    // segmented ticks
    this.el.bossTicks.innerHTML = '';
    for (let i = 0; i < 10; i++) this.el.bossTicks.appendChild(document.createElement('i'));
    // phase pips
    this.el.bossPhase.querySelectorAll('span').forEach((s, i) => {
      s.style.display = i < phases ? 'block' : 'none';
      s.classList.toggle('on', i === 0);
    });
    this.el.bossFill.style.transform = 'scaleX(1)';
    this.el.bossFillLag.style.transform = 'scaleX(1)';
  }
  setBossHp(k) {
    k = clamp(k, 0, 1);
    this.el.bossFill.style.transform = `scaleX(${k})`;
    this.el.bossFillLag.style.transform = `scaleX(${k})`;
  }
  setBossPhase(cur) {
    this.el.bossPhase.querySelectorAll('span').forEach((s, i) => s.classList.toggle('on', i < cur));
  }
  setVolley(spec=null, fraction=0, vent=false) {
    const el=this.el.volley;
    const state=spec ? (vent ? 'vent' : spec.name) : '';
    if (this._volley!==state) {
      this._volley=state;
      el.classList.toggle('hidden',!state);
      el.classList.toggle('vent',vent);
      if (spec) {
        el.firstElementChild.textContent=vent ? 'VENTING' : spec.name;
        el.lastElementChild.textContent=vent ? 'HIT WEAK POINTS' : spec.cue;
      }
    }
    if (state) el.style.setProperty('--ready',fraction.toFixed(3));
  }
  hideBoss() { this.setVolley(); this.el.bossBar.classList.add('hidden'); }

  /* ---- item callout ---- */
  callout(text, icon = '◆', color = '#ffd36b') {
    this.el.calloutText.textContent = text;
    this.el.calloutIcon.textContent = icon;
    this.el.calloutIcon.style.color = color;
    this.el.callout.classList.remove('hidden');
    // restart the animation
    this.el.callout.style.animation = 'none';
    void this.el.callout.offsetWidth;
    this.el.callout.style.animation = '';
    clearTimeout(this._calloutT);
    this._calloutT = setTimeout(() => this.el.callout.classList.add('hidden'), 1300);
  }

  /* ---- rival tracker: shows a box on the rival, or an edge arrow when off-screen ---- */
  rivalMarker(screen, hit) {
    const el = this.el.rivalMark;
    if (!el) return;
    if (!screen) {   // null = hide (out of duel or behind camera)
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    const W = window.innerWidth, H = window.innerHeight, m = 40;
    const onscreen = screen.x >= 0 && screen.x <= W && screen.y >= 0 && screen.y <= H;
    let x = clamp(screen.x, m, W - m), y = clamp(screen.y, m, H - m);
    el.classList.toggle('onscreen', onscreen);
    if (onscreen) {
      if (this.el.rivalMarkSvg) this.el.rivalMarkSvg.style.transform = 'rotate(0deg)';
    } else if (this.el.rivalMarkSvg) {
      // point the arrow from screen centre toward the rival
      const ang = Math.atan2(screen.y - H / 2, screen.x - W / 2) * 180 / Math.PI + 90;
      this.el.rivalMarkSvg.style.transform = `rotate(${ang}deg)`;
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.filter = hit ? 'brightness(2)' : 'none';
  }

  // Keep the centre open so the incoming round and reticle stay visible.
  incoming(point, seconds) {
    const mark=this.el.incoming;
    if (!point) {
      if (mark.style.display!=='none') mark.style.display='none';
      return;
    }
    mark.style.display='block';
    mark.classList.toggle('imminent',seconds<.32);
    mark.style.transform=`translate(${Math.round(point.x)}px,${Math.round(point.y)}px) translate(-50%,-50%) scale(${(.78+seconds*.82).toFixed(2)})`;
  }

  /* ---- off-screen threat edge indicators ---- */
  setThreats(list) {
    for (let i = 0; i < this._threatPool.length; i++) {
      const slot = this._threatPool[i];
      const item = list && list[i];
      if (!item) {
        slot.el.style.display = 'none';
        continue;
      }
      slot.el.style.display = 'block';
      slot.el.style.left = `${Math.round(item.x)}px`;
      slot.el.style.top = `${Math.round(item.y)}px`;
      slot.el.style.opacity = String(clamp(item.opacity ?? 0.85, 0.25, 1));
      slot.el.classList.toggle('is-missile', item.kind === 'missile');
      if (slot.svg) slot.svg.style.transform = `rotate(${Math.round(item.angleDeg)}deg)`;
    }
  }

  /* ---- combo ---- */
  setCombo(n, ratio = 1) {
    if (n >= 2) {
      this.el.comboX.textContent = 'x' + n;
      this.el.combo.classList.remove('hidden');
      this.el.combo.classList.remove('bump');
      void this.el.combo.offsetWidth;
      this.el.combo.classList.add('bump');
      this.setComboTimer(ratio);
    } else {
      this.el.combo.classList.add('hidden');
    }
  }
  setComboTimer(ratio) {
    if (this.el.comboBarFill) {
      this.el.comboBarFill.style.transform = `scaleX(${clamp(ratio, 0, 1)})`;
    }
  }

  /* ---- wingmate status panel ---- */
  setWingStatus(list) {
    const panel = this.el.wingStatus;
    if (!panel) return;
    if (!list || list.length === 0) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    for (const w of list) {
      let row = this._wingRows[w.name];
      if (!row) row = this._wingRows[w.name] = this._makeWingRow(w);
      const k = clamp(w.hp / w.maxHp, 0, 1);
      row.fill.style.transform = `scaleX(${k})`;
      row.fill.style.background = w.state === 'down' ? '#5a6472'
        : k > 0.55 ? '#7dffa8' : k > 0.28 ? '#ffd45e' : '#ff5a6a';
      row.el.classList.toggle('speaking', this._dlgActive?.who === w.name);
      row.el.classList.toggle('down', w.state === 'down');
      row.el.classList.toggle('danger', w.state === 'danger');
      row.el.classList.toggle('targeted', w.state === 'targeted');
      const hp = String(Math.ceil(w.hp));
      const state = w.state === 'down' ? 'DOWN' : w.state === 'danger' ? '⚠ '+hp
        : w.state === 'targeted' ? `LOCK${w.targetedBy > 1 ? `×${w.targetedBy}` : ''}` : hp;
      if (row.state.textContent !== state) row.state.textContent = state;
    }
  }
  _makeWingRow(w) {
    const el = document.createElement('div'); el.className = 'wing-row';
    const img = document.createElement('img'); img.className = 'wing-pic';
    img.alt = ''; // The adjacent name identifies this pilot.
    img.src = PORTRAITS[w.name] ?? PORTRAITS.REX;
    const info = document.createElement('div'); info.className = 'wing-info';
    const name = document.createElement('div'); name.className = 'wing-name'; name.textContent = w.name;
    const bar = document.createElement('div'); bar.className = 'wing-hpbar';
    const fill = document.createElement('div'); fill.className = 'wing-hpfill';
    bar.appendChild(fill); info.appendChild(name); info.appendChild(bar);
    const state = document.createElement('div'); state.className = 'wing-state';
    el.append(img, info, state);
    if (w.color !== undefined) el.style.setProperty('--wing-accent', '#' + w.color.toString(16).padStart(6, '0'));
    this.el.wingStatus.appendChild(el);
    return { el, fill, state };
  }

  /* ---- banners ---- */
  banner(top, sub, dur = 2.6) {
    this.el.waveTop.textContent = top;
    this.el.waveSub.textContent = sub;
    this.el.waveBanner.classList.remove('hidden');
    this._bannerT = dur;
  }
  alert(text, dur = 2.2) {
    this.el.alert.textContent = text;
    this.el.alert.classList.remove('hidden');
    this._alertT = dur;
  }

  /* ---- dialogue ---- */
  get radioBusy() { return !!this._dlgActive || this._dlgQueue.length>0 || this._dlgGap>0; }
  say(who, text, dur = 3.4, urgent = false, hint = '') {
    if (this._lostSignal) return; // No late combat call can follow the last transmission.
    const cue=radio.get(text)?.who===who ? radio.get(text) : null;
    audio.prepareSpeech(cue);
    const line={who,text,cue,hint,urgent,elapsed:0,dur:cue ? Math.max(dur,cue.duration+.10) : dur};
    if (urgent) {
      this._dlgQueue=this._dlgQueue.filter(q=>q.hint || !q.cue || q.who!==who);
      this._dlgQueue.unshift(line);
    } else if (hint) {
      // Keep a rescue and any previously scheduled instructions in order.
      const i=this._dlgQueue.findIndex(q=>!q.urgent && !q.hint);
      this._dlgQueue.splice(i<0 ? this._dlgQueue.length : i,0,line);
    } else this._dlgQueue.push(line);
  }
  clearNotices() {
    this.el.killPopups?.replaceChildren();
    clearTimeout(this._calloutT);
    this._alertT = this._bannerT = 0;
    for (const notice of [this.el.callout, this.el.waveBanner, this.el.alert]) notice.classList.add('hidden');
  }

  lastTransmission(cue) {
    this.clearDialogue();
    this.say(cue.who, cue.text, Math.max(1.75,cue.duration+.15));
    this._lostSignal=true;
    this._dlgGap=.25; // Let the impact peak pass while the recording loads.
    const panel=$('go-radio');
    panel.dataset.pilot=cue.who;
    panel.classList.remove('receiving');
    $('go-portrait').src=PORTRAITS[cue.who];
    $('go-pilot').textContent=cue.who;
    $('go-line').textContent=cue.text;
  }

  clearDialogue() {
    audio.stopSpeech();
    this._lostSignal=false;
    this._dlgQueue.length = 0;
    this._dlgActive = null;
    this._dlgGap = 0;
    this.el.dlg.classList.add('hidden');
  }

  /* ---- reticle & locks (resolution-independent centering) ---- */
  reticle(near, far, locked, snapped = false) {
    const rn = this.el.retNear, rf = this.el.retFar;
    rn.style.transform = `translate3d(${near.x}px, ${near.y}px, 0) translate(-50%, -50%)`;
    rf.style.transform = `translate3d(${far.x}px, ${far.y}px, 0) translate(-50%, -50%)`;
    rn.classList.toggle('locked', !!locked);
    rf.classList.toggle('locked', !!locked);
    rn.classList.toggle('snapped', !locked && !!snapped);
    rf.classList.toggle('snapped', !locked && !!snapped);
  }
  /** Brief tactile flash on the targeting reticles when lasers hit or destroy an enemy */
  hitConfirm(isKill = false) {
    const rn = this.el.retNear, rf = this.el.retFar;
    if (!rn || !rf) return;
    const cls = isKill ? 'kill-tick' : 'hit-tick';
    rn.classList.add(cls); rf.classList.add(cls);
    clearTimeout(isKill ? this._killTickT : this._hitTickT);
    const t = setTimeout(() => { rn.classList.remove(cls); rf.classList.remove(cls); }, isKill ? 150 : 75);
    if (isKill) this._killTickT = t; else this._hitTickT = t;
  }
  /** Floating Star Fox-style score/close-kill/counter popup right at the target's screen position */
  outpost(site,screen) {
    const el=this.el.outpost;
    if(!screen || screen.x<52 || screen.y<64 || screen.x>innerWidth-52 || screen.y>innerHeight){
      if(!el.hidden)el.hidden=true;
      return;
    }
    const lift=clamp(innerHeight*12/(10-site.mesh.position.z),39,118);
    el.hidden=false;
    el.style.left=`${Math.round(screen.x)}px`;
    el.style.top=`${Math.round(screen.y-lift)}px`;
    if(el.firstElementChild.textContent!==site.mesh.name)el.firstElementChild.textContent=site.mesh.name;
    el.lastElementChild.style.transform=`scaleX(${site.hp/site.maxHp})`;
  }

  killPop(screen, points, tag = '', style = '') {
    const layer = this.el.killPopups;
    if (!layer || !screen) return;
    if (screen.x < 20 || screen.x > window.innerWidth - 20 || screen.y < 20 || screen.y > window.innerHeight - 20) return;
    // Successive pod hits near the same aim point should read as one
    // score. Only merge the display. The game has already scored each hit.
    const pod = style === 'intercept-pop' && tag === 'POD INTERCEPT!';
    const last = this._podPopup;
    if (pod && last?.el.parentNode === layer && performance.now()-last.time<480 &&
        Math.hypot(screen.x-last.x,screen.y-last.y)<146) {
      last.points+=points;
      last.el.firstChild.nodeValue='+'+last.points;
      last.el.lastElementChild.textContent='POD INTERCEPT ×2';
      this._podPopup=null;
      return;
    }
    // Cap concurrent popups so heavy chain explosions stay fast in the DOM
    while (layer.children.length >= 12) layer.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = 'kill-pop' + (tag ? ' close-kill' : '') + (style ? ` ${style}` : '');
    el.style.left = `${Math.round(screen.x)}px`;
    el.style.top = `${Math.round(screen.y)}px`;
    el.textContent = points > 0 ? `+${points}` : tag;
    if (points > 0 && tag) {
      const sub = document.createElement('small');
      sub.textContent = tag;
      el.appendChild(sub);
    }
    layer.appendChild(el);
    if (pod) this._podPopup={el,time:performance.now(),x:screen.x,y:screen.y,points};
    setTimeout(() => {
      if (this._podPopup?.el===el) this._podPopup=null;
      el.remove();
    }, 840);
  }
  charge(k, x, y) {
    if (k <= 0) { this.el.chargeRing.classList.add('hidden'); return; }
    this.el.chargeRing.classList.remove('hidden');
    this.el.chargeRing.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, 34px)`;
    this.el.chargeArc.style.strokeDashoffset = String(150.8 * (1 - clamp(k, 0, 1)));
  }
  locks(positions) {
    this._lockPool.forEach((m, i) => {
      if (i < positions.length) {
        m.style.display = 'block';
        m.style.left = `${positions[i].x}px`;
        m.style.top = `${positions[i].y}px`;
      } else m.style.display = 'none';
    });
  }

  /* ---- flashes ---- */
  hurt() {
    this.el.hurt.style.opacity = 1;
    setTimeout(() => (this.el.hurt.style.opacity = 0), 120);
  }
  flash(op = 0.8, ms = 90) {
    this.el.white.style.transition = 'none';
    this.el.white.style.opacity = op;
    setTimeout(() => {
      this.el.white.style.transition = 'opacity .35s';
      this.el.white.style.opacity = 0;
    }, ms);
  }

  update(dt) {
    if (this._bannerT > 0) {
      this._bannerT -= dt;
      if (this._bannerT <= 0) this.el.waveBanner.classList.add('hidden');
    }
    if (this._alertT > 0) {
      this._alertT -= dt;
      if (this._alertT <= 0) this.el.alert.classList.add('hidden');
    }
    // Use the same unscaled, pause-aware clock as the subtitle. No
    // caller, including an urgent rescue, can skip the listening gap.
    if (this._dlgGap>0) {
      this._dlgGap=Math.max(0,this._dlgGap-dt);
      return;
    }
    // dialogue typewriter
    if (!this._dlgActive && this._dlgQueue.length) {
      const line=this._dlgActive=this._dlgQueue.shift();
      if (line.cue && this.selectRecording) {
        line.cue=this.selectRecording(line.cue);
        line.text=line.cue.text;
        line.dur=Math.max(line.dur,line.cue.duration+.10);
      }
      this._dlgChar = 0; this._dlgTimer = 0;
      if (this._dlgActive.cue) audio.speak(this._dlgActive);
      if (line.cue?.event==='loss') {
        $('go-radio').classList.add('receiving');
        this._dlgChar=line.text.length;
        return;
      }
      this.el.dlg.dataset.pilot = this._dlgActive.who;
      this.el.dlgControl.textContent=this._dlgActive.hint;
      this.el.dlgControl.classList.toggle('hidden',!this._dlgActive.hint);
      this.el.dlgImg.alt = this._dlgActive.who;
      this.el.dlgImg.src = PORTRAITS[this._dlgActive.who] ?? PORTRAITS.REX;
      this.el.dlgName.textContent = this._dlgActive.who.charAt(0) + this._dlgActive.who.slice(1).toLowerCase();
      this.el.dlg.classList.toggle('command-comms', ['REX', 'THORNE', 'BOWIE', 'SABLE'].includes(this._dlgActive.who));
      this.el.dlgText.textContent = '';
      this.el.dlg.classList.remove('hidden');
    }
    if (this._dlgActive) {
      this._dlgTimer += dt;
      this._dlgActive.elapsed=this._dlgTimer;
      const want = this._dlgActive.cue ? this._dlgActive.text.length : Math.min(this._dlgActive.text.length, Math.floor(this._dlgTimer * 42));
      if (want > this._dlgChar) {
        this._dlgChar = want;
        this.el.dlgText.textContent = this._dlgActive.text.slice(0, want);
        if (!this._dlgActive.cue && want % 3 === 0) audio.blip();
      }
      if (this._dlgTimer > this._dlgActive.dur) {
        const {cue,who}=this._dlgActive;
        if (cue) audio.stopSpeech();
        if (cue?.event==='loss') $('go-radio').classList.remove('receiving');
        this._dlgActive = null;
        this._dlgGap=this._dlgQueue[0]?.cue?.gapBefore ?? RADIO_GAP;
        this.el.dlg.classList.add('hidden');
        this.onTransmissionEnd?.(cue ?? {who});
      }
    }
  }
}
