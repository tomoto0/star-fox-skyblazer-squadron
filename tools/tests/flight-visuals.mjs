// node tools/tests/flight-visuals.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3, Triangle, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stoneSpan } from '../../src/world/stoneSpan.mjs';
import { ChargeWake } from '../../src/refit/chargeWake.mjs';
import { passPlan, carvePass, courseBeacon, crossPass, surf } from '../../src/world/passes.mjs';
import { basin } from '../../src/world/basin.mjs';
import { controlBlock, radarDish, shieldBattery } from '../../src/world/relay.mjs';
import { cloudBank } from '../../src/world/skyMeshes.mjs';
import { BlastVolume, lanceShell } from '../../src/refit/energy.mjs';
import { gunTube, stationVents } from '../../src/refit/artillery.mjs';

const file = await readFile(new URL('../../assets/models/flight_hardware.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
const tri = new Triangle();
for (const name of ['Latch', 'Stator', 'Winglet', 'PulseCharge', 'Shutter', 'Scutes', 'Tailplane', 'Scanner', 'Inductor']) {
  const { attributes: { position, color, normal }, index } = scene.getObjectByName(name).geometry;
  assert.equal(color.count, position.count);
  assert.equal(normal.count, position.count);
  for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(tri.a.fromBufferAttribute(normal, i).length() - 1) < .001);
  for (let i = 0; i < index.count; i += 3) {
    tri.a.fromBufferAttribute(position, index.getX(i));
    tri.b.fromBufferAttribute(position, index.getX(i + 1));
    tri.c.fromBufferAttribute(position, index.getX(i + 2));
    assert.ok(tri.getArea() > 1e-10, name + ' has a degenerate face');
  }
}

for (const [span, rise, spring, depth, tube] of [[41, 39, 36, 3, 9], [142, 125, 8, 5, 20], [168, 148, 8, 5, 14]]) {
  const { mesh, stonePoints } = stoneSpan(span, rise, spring, depth, tube, 0x263648, 0x717b92, new MeshBasicMaterial());
  assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
  for (let i = 0; i <= 300; i++) {
    const a = i * Math.PI / 300;
    const contact = (x,y,z) => stonePoints.some(p => Math.hypot(x - p.x, z - p.z) < p.rh && Math.abs(y - p.y) < p.hy);
    assert.ok(contact(span * Math.cos(a), spring + rise * Math.sin(a), depth * Math.sin(2 * a)));
    assert.ok(!contact(0, spring + rise * .4, i - 150), 'blocked flight corridor');
  }
}

for (const fps of [20, 60, 120]) {
  const wake = new ChargeWake();
  const p = new Vector3(0, 14, -20);
  const pos = wake.geometry.attributes.position;
  wake.reset(p, 0x80ffff);
  for (let i = 0; i < fps; i++) wake.advance(p.setZ(p.z - 320 / fps), 1 / fps, 1);
  assert.equal(wake.geometry.drawRange.count, wake.geometry.index.count);
  assert.ok(pos.array.every(Number.isFinite));
  assert.ok(pos.getZ(pos.count - 1) > 37 && pos.getZ(pos.count - 1) < 40);
  wake.reset(p.set(50, 10, -35), 0xff8844);
  assert.equal(wake.geometry.drawRange.count, 0);
  wake.advance(p.set(51, 11, -36), 1 / fps, 1.4);
  assert.ok(wake.geometry.drawRange.count > 0 && wake.geometry.drawRange.count < wake.geometry.index.count);
}
function checkGeometry(g, minCount) {
  assert.ok(g.attributes.position.count > minCount);
  for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
  if (g.index) assert.ok(g.index.array.every(i => i < g.attributes.position.count));
}

for (const zone of ['sea', 'gorge', 'ember', 'dune']) {
  for (let i = 0; i < 6; i++) {
    const wave = {sea: 1, gorge: 4, ember: 13, dune: 15}[zone];
    const pass = passPlan(zone, wave, i, i % 2 ? -85 : 85);
    const { geo, volumes, coast, falls } = carvePass(pass, {base: 0x564128, top: 0xf59850});
    checkGeometry(geo, 15000);
    assert.equal(falls.length, zone === 'gorge' ? 2 : 0);
    if (zone === 'gorge' || zone === 'sea') checkGeometry(surf(coast, {value:0}).geometry, 2000);
    const intersects = (x, y, rx, ry) => volumes.some(v =>
      Math.abs(v.x - x) < v.r + rx + 2.3 && Math.abs(v.y - y) < v.hy + ry + 2.3);
    assert.ok(intersects(pass.center, 16, 0, 0));
    assert.ok(!intersects(pass.center, 100, 0, 0));
    for (const lane of pass.lanes) {
      const { x, y, rx, ry } = lane;
      assert.ok(!intersects(x, y, rx, ry), 'obstructed lane');
      checkGeometry(courseBeacon(lane).geometry, 500);
      const sweep = {...pass};
      assert.equal(crossPass(sweep, 1, -1, x, y, x, y), null);
      assert.equal(crossPass(sweep, -1, 3, x+rx-1, y, x+rx+3, y), lane);
      assert.equal(crossPass(sweep, -1, 1, x, y, x, y), null, 'duplicate reward');
      assert.equal(crossPass({...pass}, -1, 1, x, y+ry+1, x, y+ry+1), null);
    }
  }
}

for (const [width, length, lava] of [[60, 338, true], [12, 124, true], [52, 115, false]]) {
  const { surface, shore } = basin(width, length, lava);
  checkGeometry(surface, 1000);
  checkGeometry(shore, 400);
  for (let i = 0; i < surface.attributes.normal.count; i++) assert.ok(surface.attributes.normal.getY(i) > 0);
}
for (const create of [controlBlock, radarDish, shieldBattery]) {
  const obj=create(), other=create();
  assert(obj.children.length<=3);
  for (const [i,part] of obj.children.entries()) {
    assert(part.geometry.userData.shared && part.material.userData.shared);
    assert.equal(part.geometry,other.children[i].geometry);
    assert.notEqual(part,other.children[i]);
    checkGeometry(part.geometry,30);
  }
}
const bowl=radarDish().getObjectByName('Segmented parabolic reflector');
const vertices=bowl.geometry.attributes.position;
for(let i=0;i<vertices.count;i++) {
  assert(Math.abs(vertices.getZ(i)*9-vertices.getX(i)**2-vertices.getY(i)**2)<1e-5);
}

for (const seed of [0, 1, 2, 3]) checkGeometry(cloudBank(seed), 3000);
checkGeometry(gunTube(7, .94), 400);
const shutters = stationVents();
const [plates, slats] = shutters.group.children;
assert.equal(plates.count, 16);
assert.equal(slats.count, 64);
const closed = plates.instanceMatrix.array.slice();
shutters.setCharge(1);
assert.notDeepEqual(plates.instanceMatrix.array, closed);
assert.ok(slats.instanceMatrix.array.every(Number.isFinite));
shutters.setCharge(0);
assert.deepEqual(plates.instanceMatrix.array, closed);
checkGeometry(lanceShell(4, .25), 500);
const blast = new BlastVolume(2);
for (let i = 0; i < 3; i++) blast.ignite(i, 14, -70, 6, 1, 1);
blast.advance(.1);
assert.equal(blast.count, 18);
assert.ok(blast.instanceMatrix.array.every(Number.isFinite));
blast.advance(1);
assert.equal(blast.count, 0);
assert.equal(blast.visible, false);
blast.ignite(0, 0, 0, 3, .5, .4);
blast.advance(.1);
assert.equal(blast.count, 4);
console.log('Flight hardware, terrain clearance, route scoring, clouds and effects passed.');
