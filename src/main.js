import { AirDuel } from './duel/controller.mjs';
import { PilotCareer } from './ui/career.js';
import { Game } from './game/game.js';

import { FlightAccess } from './ui/access.js';

const canvas = document.getElementById('gl');

// Only the separate static Sites build contains the full campaign locally.
async function preparePilot() {
  const access=__SKY_SITES__ ? null : await FlightAccess.connect();
  return {access,career:await PilotCareer.connect(access)};
}
const [{access,career},selectFlight]=await Promise.all([preparePilot(),window.flightOpening]);
const game = new Game(canvas, { access, checkpointRepository:access?.repository });
document.getElementById('mode-screen').append(document.querySelector('.install-tip').cloneNode(true));
document.getElementById('app').inert = false;
career.attach(game);
game.duel=new AirDuel(game);
access?.attach(game);
if (selectFlight) game._showModeSelect(true);

let last = performance.now();
let contextLost = false;
let rafId = 0;

// WebGL context loss resilience: prevent permanent black freeze on GPU reset/sleep
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  game.onContextLost?.();
}, false);

canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  last = performance.now();
  game.onContextRestored?.();
}, false);

// A side-by-side window can take keyboard focus without hiding this tab.
// Both events can fire; onTabHidden only pauses active flights and never resumes them.
window.addEventListener('blur', () => game.onTabHidden?.());

// Suspend GPU work while tab is hidden and auto-pause active gameplay so players never die off-tab
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.onTabHidden?.();
  } else {
    last = performance.now();
  }
});

function loop(now) {
  rafId = requestAnimationFrame(loop);
  if (document.hidden || contextLost || game.state === 'desk' || game.state === 'access' || game.state === 'loading') {
    last = now;
    return;
  }
  const dt = Math.min(Math.max((now - last) / 1000, 0), 0.12);
  last = now;
  try {
    game.update(dt);
    game.render();
  } catch (err) {
    console.error('[loop] recovered from frame error:', err);
  }
}
rafId = requestAnimationFrame(loop);

// expose for debugging
window.__game = game;
window.__stopLoop = () => cancelAnimationFrame(rafId);
