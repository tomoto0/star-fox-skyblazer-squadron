// Keep the overlay in the document even on phones without the Fullscreen
// API. Native video fullscreen would hide the sound and skip controls.
const sources = ['/api/media', './assets/video/skyblazer_ending_movie.mp4'];
const $ = id => document.getElementById(id);

export class EndingMovie {
  constructor(settings, toggleMute) {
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
