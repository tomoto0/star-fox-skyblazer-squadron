import * as THREE from 'three';

const steps = 24, spacing = 1.65;
const tangent = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
const vertical = new THREE.Vector3(0, 1, 0), lateral = new THREE.Vector3(1, 0, 0);

// Two tapered plasma ribbons in a single dynamic buffer per pooled shot.
// Sample the actual flight path by distance so a slow frame does not lengthen
// the trail or cut a corner when a homing charge changes direction.
export class ChargeWake extends THREE.Mesh {
  constructor() {
    const geometry = new THREE.BufferGeometry();
    const points = new THREE.BufferAttribute(new Float32Array((steps + 1) * 12), 3);
    geometry.setAttribute('position', points.setUsage(THREE.DynamicDrawUsage));
    const indices = [], colors = [];
    for (let i = 0; i <= steps; i++) {
      const fade = 1 - i / steps;
      for (let j = 0; j < 4; j++) colors.push(1, 1, 1, fade * fade * 1.35);
      if (!i) continue;
      for (let k = 4 * (i - 1); k < 4 * i; k += 2) {
        indices.push(k, k + 1, k + 4, k + 1, k + 5, k + 4);
      }
    }
    geometry.setIndex(indices);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    super(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
    }));
    this.name = 'Charge wake';
    this.frustumCulled = false;
    this.path = Array.from({ length: steps + 1 }, () => new THREE.Vector3());
    this.last = new THREE.Vector3();
  }

  reset(p, color) {
    this.geometry.setDrawRange(0, 0);
    this.material.color.set(color);
    this.count = 0;
    this.offset = this.phase = 0;
    this.last.copy(p);
    this.path[1].copy(p);
  }

  advance(p, dt, scale) {
    const path = this.path;
    const distance = p.distanceTo(this.last);
    if (distance < 1e-6) return;
    const length = this.offset + distance;
    const added = Math.floor(length / spacing);
    this.offset = length - added * spacing;
    const samples = Math.min(steps, added);
    if (samples > 0) {
      for (let i = steps; i > samples; i--) path[i].copy(path[i - samples]);
      for (let i = 1; i <= samples; i++) {
        path[i].lerpVectors(p, this.last, (this.offset + spacing * (i - 1)) / distance);
      }
    }
    this.count = Math.min(steps, this.count + added);
    this.phase += dt * 13;
    path[0].copy(p);
    this.last.copy(p);
    const points = this.geometry.attributes.position;
    const end = Math.min(steps, this.count + 1);
    for (let i = 0; i <= end; i++) {
      const center = path[i];
      tangent.subVectors(path[Math.min(i + 1, end)], path[Math.max(i - 1, 0)]).normalize();
      side.crossVectors(Math.abs(tangent.y) > .98 ? lateral : vertical, tangent).normalize();
      up.crossVectors(tangent, side);
      const u = (i ? i - 1 + this.offset / spacing : 0) / steps;
      const angle = u * 10.6 + this.phase;
      const x = Math.cos(angle), y = Math.sin(angle);
      const orbit = (.94 + 2.45 * u) * (1 - u * u);
      for (let j = 0; j < 4; j++) {
        const r = (j < 2 ? 1 : -1) * (orbit + (j % 2 ? .23 : -.23) * (1 - u));
        points.setXYZ(i * 4 + j,
          (center.x - p.x) / scale + r * (x * side.x + y * up.x),
          (center.y - p.y) / scale + r * (x * side.y + y * up.y),
          (center.z - p.z) / scale + r * (x * side.z + y * up.z));
      }
    }
    points.needsUpdate = true;
    this.geometry.setDrawRange(0, end * 12);
  }
}
