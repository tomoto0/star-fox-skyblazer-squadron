import { Color } from 'three';
import { buildArwing } from '../entities/shipFactory.js';
import { dotTexture } from '../core/util.js';
import { shipById } from '../game/career.mjs';
import { assembleAirframe } from './vectorFleet.mjs';

// The Hangar and the flight camera always use the same rig and livery.
export function buildFighter(id, extras=[]) {
  const ship=shipById(id);
  if (id!=='skyblazer') return assembleAirframe(ship,extras,dotTexture());
  const solar=extras.includes('solar'), engine=extras.includes('ion') ? 0x2e86ff : ship.engine;
  const model=buildArwing({variant:'hero', engine, wing:solar?0xffbc38:undefined,
    darkWing:solar?new Color(0xffbc38).multiplyScalar(.22).getHex():undefined});
  model.name=ship.name;
  model.userData.engineTint=new Color(engine);
  return model;
}
