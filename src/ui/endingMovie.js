// Keep the overlay in the document even on phones without the Fullscreen
// API. Native video fullscreen would hide the sound and skip controls.
const movie = './assets/video/skyblazer_ending_movie.mp4';
const sources = typeof __SKY_SITES__ !== 'undefined' && __SKY_SITES__ ? [movie] : ['/api/media', movie];
const $ = id => document.getElementById(id);

export class EndingMovie {
  constructor(settings, toggleMute) {
    // Only the full campaign constructs this view.
    $('app').insertAdjacentHTML('beforeend', `
  <div id="victory-screen" class="menu-card hidden">
    <div class="mc-title gold">MISSION COMPLETE</div>
    <div class="mc-rows">
      <div class="mc-row"><span>FINAL SCORE</span><b id="vic-score">0</b></div>
      <div class="mc-row"><span>TOTAL KILLS</span><b id="vic-kills">0</b></div>
      <div class="mc-row"><span>ACCURACY</span><b id="vic-acc">0%</b></div>
    </div>
    <div class="mc-foot">THE LYLAT COAST IS SAFE. &nbsp;GREAT FLYING, BOWIE!</div>
    <div class="mc-actions">
      <button type="button" id="btn-vic-title" class="mc-btn primary">RETURN TO TITLE <b>ENTER</b></button>
    </div>
  </div>

  <section id="ending-movie" class="hidden" role="dialog" aria-modal="true" aria-label="Homeward Signal" tabindex="-1">
    <div id="movie-status" role="status" aria-live="polite"></div>
    <div class="movie-tools">
      <button type="button" id="movie-sound">Mute</button>
      <button type="button" id="movie-full" aria-label="Full screen" title="Full screen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg>
      </button>
      <button type="button" id="movie-skip" disabled>Skip</button>
    </div>
  </section>

  <!-- final-boss epilogue: staged over the surviving 3D scene -->
  <div id="ending-screen" class="hidden" aria-live="polite">
    <div class="ending-vignette"></div>
    <div class="ending-stars"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="ending-header">SKYBLAZER SQUADRON // FINAL DEBRIEF</div>
    <div class="ending-track">HOMEWARD SIGNAL // ORCHESTRAL DEBRIEF</div>
    <div class="ending-stamp">MISSION COMPLETE</div>
    <div class="ending-subtitle">RIFT CITADEL CLOSED</div>
    <div class="ending-comms">
      <div class="ending-pilot"><img src="./assets/ui/portrait_vega.png" alt="Vega"><span>VEGA</span></div>
      <div class="ending-pilot"><img src="./assets/ui/portrait_nova.png" alt="Nova"><span>NOVA</span></div>
      <div class="ending-pilot leader"><img src="./assets/ui/portrait_bowie.png" alt="Bowie"><span>BOWIE</span></div>
      <div class="ending-pilot"><img src="./assets/ui/portrait_kit.png" alt="Kit"><span>KIT</span></div>
    </div>
    <div class="ending-message"><b>REX //</b> RIFT SIGNATURE COLLAPSED. SQUADRON, FORM UP FOR HOME.</div>
    <div class="ending-rule"></div>
    <div class="ending-stats">
      <div><span>FINAL SCORE</span><b id="end-score">000000</b></div>
      <div><span>HOSTILES DOWN</span><b id="end-kills">000</b></div>
      <div><span>FLIGHT ACCURACY</span><b id="end-acc">0%</b></div>
    </div>
    <div class="ending-epilogue">THE DUNE SEA IS QUIET. THE COAST IS SAFE. <em>GREAT FLYING, BOWIE.</em></div>
    <div id="ending-unlock" class="ending-unlock">AFTERBURNER+ // VETERAN ROUTE UNLOCKED</div>
    <button type="button" id="btn-end-title" class="ending-prompt blink">RETURN TO TITLE <span>· ENTER</span></button>
  </div>`);
    this.settings = settings;
    this.root = $('ending-movie');
    this.sound = $('movie-sound');
    this.skip = $('movie-skip');
    this.full = $('movie-full');
    this.status = $('movie-status');
    this.skip.onclick = () => this.requestSkip();
    this.sound.onclick = () => {
      if (!this.done) return;
      if (this.waiting || this.forcedMute) {
        this.forcedMute = false;
        this.waiting = false;
        this._play();
      } else {
        toggleMute();
        // WebKit can pause when a muted video gains sound.
        if (this.video?.paused) this._play();
      }
    };
    this.full.onclick = () => this._fullscreen();
    document.addEventListener('fullscreenchange', () => this._showFullButton());
    document.addEventListener('visibilitychange', () => {
      if (!this.done) return;
      if (document.hidden) {
        clearTimeout(this.watchdog);
        this.video.pause();
      } else {
        this._watch();
        this._play();
      }
    });
  }

  preload() {
    this.reset();
    this._load(0);
  }

  _load(index) {
    this._releaseVideo();
    if (index >= sources.length) {
      if (this.done) this._finish();
      return;
    }
    const v = this.video = document.createElement('video');
    v.id = 'ending-video';
    v.playsInline = true;
    v.setAttribute('webkit-playsinline', '');
    v.disablePictureInPicture = true;
    v.preload = 'auto';
    v.onended = () => this._finish();
    v.onerror = () => this._load(index + 1);
    v.onplaying = () => {
      this.status.textContent = '';
      this._watch();
    };
    v.onwaiting = () => { this.status.textContent = 'Buffering…'; };
    v.ontimeupdate = () => {
      if (v.currentTime !== this.lastTime) {
        this.lastTime = v.currentTime;
        this._watch();
      }
    };
    this.root.prepend(v);
    v.src = sources[index];
    v.load();
    if (this.done) this._play();
  }

  play(done) {
    this.done = done;
    if (!this.video) return this._finish();
    this.status.textContent = 'Receiving transmission…';
    this.root.classList.remove('hidden');
    this.root.focus({ preventScroll: true });
    this.unlockTimer = setTimeout(() => { this.skip.disabled = false; }, 1200);
    this._watch();
    this._play();
    this._showFullButton();
    // Transient user activation may have expired during the final battle.
    if (navigator.userActivation?.isActive) this._fullscreen();
  }

  _showFullButton() {
    this.full.hidden = !document.fullscreenEnabled || !!document.fullscreenElement;
  }

  _fullscreen() {
    if (!this.full.hidden) this.root.requestFullscreen?.().catch(() => {});
  }

  async _play() {
    const v = this.video;
    this.syncAudio();
    if (document.hidden) return;
    try {
      await v.play();
    } catch (err) {
      if (this.video !== v || document.hidden) return;
      if (err.name === 'NotAllowedError') {
        if (!v.muted) {
          this.forcedMute = true;
          return this._play();
        }
        // Low power mode may block even silent autoplay.
        this.waiting = true;
        this.status.textContent = '';
        this.syncAudio();
      } else if (err.name !== 'AbortError') {
        v.onerror();
      }
    }
  }

  syncAudio() {
    if (!this.video) return;
    const { muted, volume } = this.settings;
    if (muted) this.forcedMute = false;
    this.video.muted = muted || !volume || this.forcedMute;
    try { this.video.volume = volume; } catch { /* iOS uses hardware volume. */ }
    this.sound.classList.toggle('prompt', this.waiting || this.forcedMute);
    this.sound.textContent = this.waiting ? 'Tap to play' : this.forcedMute ? 'Tap for sound'
      : this.video.muted ? 'Sound on' : 'Mute';
  }

  _watch() {
    clearTimeout(this.watchdog);
    if (!this.done || document.hidden) return;
    // Do not trap the player behind a stalled network or decoder.
    this.watchdog = setTimeout(() => this._finish(), 12000);
  }

  requestSkip() {
    if (!this.done || this.skip.disabled) return;
    const now = performance.now();
    if (now < this.confirmUntil) {
      if (now >= this.confirmUntil - 2600) this._finish();
      return;
    }
    this.confirmUntil = now + 3000;
    this.skip.textContent = 'Confirm skip';
    clearTimeout(this.confirmTimer);
    this.confirmTimer = setTimeout(() => { this.skip.textContent = 'Skip'; }, 3000);
  }

  _releaseVideo() {
    const v = this.video;
    if (!v) return;
    this.video = null;
    v.onerror = v.onended = v.onplaying = v.onwaiting = v.ontimeupdate = null;
    v.pause();
    v.removeAttribute('src');
    v.load();
    v.remove();
  }

  reset() {
    this.done = null;
    this.waiting = this.forcedMute = false;
    this.lastTime = this.confirmUntil = 0;
    clearTimeout(this.watchdog);
    clearTimeout(this.confirmTimer);
    clearTimeout(this.unlockTimer);
    this._releaseVideo();
    this.skip.disabled = true;
    this.skip.textContent = 'Skip';
    this.root.classList.add('hidden');
    if (document.fullscreenElement === this.root) document.exitFullscreen().catch(() => {});
  }

  _finish() {
    const done = this.done;
    this.reset();
    done?.();
  }
}
