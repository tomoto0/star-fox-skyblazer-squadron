import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { releaseTree } from '../../src/core/release.mjs';
import { detonateCharge } from '../../src/game/ordnance.mjs';
import { HazardField } from '../../src/world/hazards.mjs';
import { hazardPlan } from '../../src/world/hazardPath.mjs';
import { WaterMirror, waterBindings } from '../../src/world/waterMirror.mjs';

test('A recycled warning hides both jet arcs but keeps the vent, spray and damage volume', () => {
  const field = new HazardField(new T.Scene());
  const slot = field.slots[0];
  for (const wave of [10, 4, 7, 11, 5, 8, 13, 15, 17, 22, 23, 24, 26]) {
    const [event] = hazardPlan(wave, 2);
    slot.show(event);
    slot.draw(75, 1);
    assert.equal(slot.marker.visible, !event.shape.jet);
    assert.equal(slot.other.visible, !event.shape.jet);
    if (event.shape.jet) {
      assert(slot.stream.visible && slot.crown.visible && slot.vent.visible && slot.base.visible);
      slot.before = 3;
      slot.ahead = -3;
      slot.draw(slot.ahead, 2);
      const x = event.x;
      assert(slot.contact(x, 20, -20, x, 20, -20, 2));
      assert(!slot.contact(x, 120, -20, x, 120, -20, 2));
    }
    field.clear();
    assert.equal(slot.event, null);
    assert(!slot.root.visible);
  }
});

test('Retiring a formation frees owned buffers once and preserves shared meshes and sprite geometry', () => {
  const root = new T.Group(), geometry = new T.BoxGeometry();
  const shared = new T.MeshBasicMaterial(), paint = new T.MeshBasicMaterial();
  shared.userData.shared = true;
  const hull = new T.BoxGeometry();
  hull.userData.shared = true;
  const instances = new T.InstancedMesh(hull, shared, 2);
  const sprite = new T.Sprite();
  root.add(instances, sprite, new T.Mesh(geometry, [paint,shared]), new T.Mesh(geometry, paint));
  const count = new Map();
  for (const resource of [geometry,hull,paint,shared,instances,sprite.material,sprite.geometry])
    resource.addEventListener('dispose', () => count.set(resource, (count.get(resource) ?? 0) + 1));
  releaseTree(root);
  for (const resource of [geometry,paint,instances,sprite.material]) assert.equal(count.get(resource),1);
  for (const resource of [hull,shared,sprite.geometry]) assert(!count.has(resource));
});

test('Wave transition drops old river banks and the previous shader binding without growing the proxy pool', () => {
  const mirror = new WaterMirror();
  const bank = new T.Mesh();
  mirror.pool.push(bank);
  mirror.active = 1;
  const u = mirror.bindings = waterBindings();
  u.riverImage.value = new T.Texture();
  u.riverStrength.value = 1;
  mirror.reset();
  mirror.reset();
  assert.equal(mirror.active, 0);
  assert.equal(mirror.pool.length, 1);
  assert(!bank.visible && !bank.geometry);
  assert.equal(u.riverImage.value, null);
  assert.equal(u.riverStrength.value, 0);
  mirror.dispose();
});

test('An idle missile releases the lock closure and the struck outpost immediately', () => {
  const shot = {active:true, mesh:new T.Group(), target:{pos(){return shot.mesh.position;}}, outpost:{}};
  let blasts = 0;
  const game = {explodeAt(){},particles:{missileImpact(){}},_areaDamage(){blasts++;}};
  detonateCharge(game,shot);
  detonateCharge(game,shot);
  assert.equal(blasts,1);
  assert(!shot.active && !shot.mesh.visible);
  assert.equal(shot.target, null);
  assert.equal(shot.outpost, null);
});
