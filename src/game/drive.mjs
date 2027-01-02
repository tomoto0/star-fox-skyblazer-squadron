// The rail, dispatch sound and HUD must observe the same input decision.
export const PLAYER_Z = -20;
export const CRUISE = 46;
export const BOOST = 2.20;
export const BRAKE = 0.42;
const DRIVE_RECOVERY = 8; // gauge units per second at cruise

export function resetDrive(p) {
  p.drive = 0;
  p.releaseDrive = false;
  p.speedFactor = 1;
  p.zShift = 0;
}

export function advanceDrive(p, input, dt, regen = 1, boostFactor = BOOST) {
  const request = input.boosting ? 1 : input.braking ? -1 : 0;
  if (p.meter <= 0) {
    p.speedFactor = 1;
    p.releaseDrive = true;
  }
  // A held key cannot spend the first fraction of a recharged unit every
  // other frame. Recover at cruise, and re-arm on a neutral input frame.
  if (!request) p.releaseDrive = false;
  p.drive = p.releaseDrive ? 0 : request;
  if (p.drive) {
    p.meter -= dt * (p.drive > 0 ? 30 : 23);
    if (p.meter < 1e-8) {
      p.meter = 0;
      p.drive = 0;
      p.releaseDrive = true;
      p.speedFactor = 1;
    }
  } else {
    p.meter += dt * DRIVE_RECOVERY * regen;
    if (p.meter >= 100 - 1e-8) p.meter = 100;
  }
  const target = p.drive > 0 ? boostFactor : p.drive < 0 ? BRAKE : 1;
  p.speedFactor += (target - p.speedFactor) * (1 - Math.exp(-7 * dt));
}

// Waypoint flyers counter the rail to hold station. Move their actual target
// with the relative wind. Keep authored fly-bys, hull clearance and far exits
// intact. No accumulated offsets on waypoints, muzzle or hit volumes.
export function pursuitDepth(z, player, near = -60) {
  const delta = ((player.speedFactor ?? 1) - 1) * CRUISE;
  return z + (delta > 0 ? Math.min(delta, Math.max(0, near - z))
                        : Math.max(delta, Math.min(0, -395 - z)));
}
