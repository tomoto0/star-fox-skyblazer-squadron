import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Input } from '../../src/core/input.js';
import { lessonCue, lessonHint, lessons, radio } from '../../src/core/radio.mjs';

function controls(t, maxTouchPoints) {
  const pad = { classList: { toggle() {} } };
  const doc = Object.assign(new EventTarget(), {
    body: pad, getElementById: id => id === 'touch-controls' ? pad : null,
  });
  for (const [key, value] of Object.entries({
    document: doc, navigator: { maxTouchPoints }, window: new EventTarget(),
  })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (prev) Object.defineProperty(globalThis, key, prev);
      else delete globalThis[key];
    });
  }
  return new Input(new EventTarget());
}

test('Touch flight always fires, stops for menus and leaves the saved desktop preference alone', t => {
  const input = controls(t, 5);
  for (const saved of [false, true]) {
    input.settings.autoFire = saved;
    input.setTouchEnabled(true);
    assert.equal(input.firing, true);
    input._pressVirtual('KeyC', 4);
    assert(input.chargeHeld && input.firing);
    input.setTouchEnabled(false);
    assert(!input.chargeHeld && !input.firing);
    input.setTouchEnabled(true);
    assert(input.firing && !input.chargeHeld);
    assert.equal(input.settings.autoFire, saved);
  }
});

test('Desktop flight retains manual, gamepad and optional automatic laser controls', t => {
  const input = controls(t, 0);
  input.setTouchEnabled(true);
  assert(!input.firing);
  input.keys.add('Space');
  assert(input.firing);
  input.keys.clear();
  input.gamepad.firing = true;
  assert(input.firing);
  input.gamepad.firing = false;
  assert(!input.firing);
  input.settings.autoFire = true;
  assert(input.firing);
});

test('Touch laser coaching uses a matching recording and never asks for FIRE', () => {
  const fire = lessons[1].find(c => c.lesson === 'fire');
  assert.equal(lessonCue(fire, {}), fire);
  assert.equal(lessonHint('fire', {}), 'HOLD SPACE');
  for (const connected of [false, true]) {
    const touch = { touch: { enabled: true }, gamepad: { connected } };
    const cue = lessonCue(fire, touch);
    assert.equal(cue.at, fire.at);
    assert.equal(cue.who, fire.who);
    assert.equal(cue.id, radio.get(cue.text).id);
    assert.doesNotMatch(cue.text, /hold .*fire/i);
    assert.equal(lessonHint('fire', touch), 'AUTO-FIRE ON');
  }
});

test('The combat pad pairs six actions and leaves pause beside exit in the HUD', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.deepEqual([...html.matchAll(/data-touch="([^"]+)"/g)].map(m => m[1]),
    ['KeyC', 'KeyB', 'Boost', 'Brake', 'RollLeft', 'RollRight']);
  assert.doesNotMatch(html, /touch-fire|data-touch-action="pause"/);
  assert.match(html, /id="hud-tools"[^]*?id="btn-hud-pause"[^]*?id="btn-hud-exit"/);
});
