// node tools/tests/flight-visuals.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3, Triangle, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stoneSpan } from '../../src/world/stoneSpan.mjs';
import { ChargeWake } from '../../src/refit/chargeWake.mjs';

const file = await readFile(new URL('../../assets/models/flight_hardware.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
const tri = new Triangle();
for (const name of ['Latch', 'Stator', 'Winglet', 'PulseCharge', 'Shutter', 'Scutes']) {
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
console.log('Flight hardware, arch clearance and charge wake tests passed.');
