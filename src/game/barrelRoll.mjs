// The campaign and Air Duel accept the same button edges, never a held key.
export const ROLL_DURATION = 0.62;

export function rollDirection(input) {
  return input.justPressed('RollLeft', 'KeyQ') ? -1 : input.justPressed('RollRight', 'KeyE') ? 1 : 0;
}

// Check before advancing the clock. Only the latest tap in the final 75 ms
// can start a new roll when the current rotation finishes.
export function bufferRoll(pilot, remaining, direction) {
  if (direction && remaining <= 0.075) pilot.queuedRoll = direction;
}

export function rollPhase(remaining) {
  return remaining > 0 ? 1 - remaining / ROLL_DURATION : 0;
}
