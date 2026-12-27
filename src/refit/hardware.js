import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import optics from './optics.js';
import gantry from './gantry.js';

// Bake the rigid Pascal parts once per finish. Leave animated parents independent.
const templates = new Map();
export function hardware(kind, size, glow) {
  const key = kind + ':' + glow;
  if (!templates.has(key)) {
    const model = (kind === 'optics' ? optics : gantry)({ THREE, params: {} });
    const batches = new Map();
    for (const mesh of model.children) {
      mesh.updateMatrix();
      const mat = mesh.material;
      if (!batches.has(mat)) batches.set(mat, []);
      batches.get(mat).push(mesh.geometry.applyMatrix4(mesh.matrix));
    }
    const group = new THREE.Group();
    group.name = kind;
    for (const [mat, parts] of batches) {
      if (mat.name === 'slot_lamp' && glow != null) {
        mat.color.setHex(glow);
        mat.emissive.setHex(glow);
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts), mat);
      mesh.name = mat.name;
      group.add(mesh);
      parts.forEach(p => p.dispose());
    }
    templates.set(key, group);
  }
  const clone = templates.get(key).clone();
  clone.scale.setScalar(size);
  return clone;
}
