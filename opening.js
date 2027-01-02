// Start media before the 3D bundle and its models finish downloading.
// This small boot script has no dependency on WebGL or the account API.
window.flightOpening = new Promise(resolve => {
  const root = document.getElementById('opening');
  const film = root.querySelector('video');
  const sound = document.getElementById('opening-sound');
  const skip = document.getElementById('opening-skip');
  const progress = root.querySelector('progress');
  const query = new URLSearchParams(location.search);
  const controls = new AbortController();
  const options = { signal: controls.signal };
  let finished = false, timer, lastTime = 0;

  function finish(select = true) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    controls.abort();
    film.pause();
    film.removeAttribute('poster');
    film.removeAttribute('src');
    film.load();
    root.remove();
    resolve(select);
  }
  // Leave payment returns and restored sessions to the account flow.
  if (query.has('checkout') || query.has('resume')) return finish(false);

  if (query.has('pilot')) {
    history.replaceState(null,'',location.pathname);
    return finish(true);
  }

  function keys(event) {
    if (!['Escape','Space','Enter','KeyM'].includes(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code==='KeyM' || (event.code!=='Escape' && event.target===sound)) sound.click();
    else finish();
  }
  function visibility() {
    if (document.hidden) { clearTimeout(timer); film.pause(); }
    else { watch(); play(); }
  }
  function watch() {
    clearTimeout(timer);
    if (!document.hidden && !finished) timer = setTimeout(finish, 10000);
  }
  function label() {
    sound.textContent = film.muted ? 'TURN SOUND ON' : 'MUTE';
    sound.setAttribute('aria-label',film.muted ? 'Enable movie audio' : 'Mute movie');
  }
  async function play() {
    if (finished || document.hidden) return;
    try { await film.play(); }
    catch {
      if (finished || document.hidden) return;
      // A fresh browser may require a user gesture for audible playback.
      film.muted = true;
      label();
      try { await film.play(); }
      catch { if (!document.hidden) finish(); }
    }
  }
  try {
    const settings = JSON.parse(localStorage.getItem('skyblazer-settings-v1') || '{}');
    film.muted = !!settings.muted || settings.volume===0;
    if (settings.volume>0 && settings.volume<=1) film.volume=settings.volume;
  } catch { /* Playback also works without storage. */ }
  sound.addEventListener('click', () => {
    film.muted = !film.muted;
    label();
    play();
  }, options);
  skip.addEventListener('click', () => finish(), options);
  film.addEventListener('ended', () => finish(), options);
  film.addEventListener('error', () => finish(), options);
  film.addEventListener('timeupdate', () => {
    if (film.currentTime > lastTime) watch();
    lastTime = film.currentTime;
    if (film.duration>0) progress.value = lastTime/film.duration;
  }, options);
  document.addEventListener('visibilitychange', visibility, options);
  window.addEventListener('keydown', keys, { ...options, capture: true });
  film.src = './assets/video/squadron-flight.mp4?v=flight-61';
  label();
  watch();
  play();
});
