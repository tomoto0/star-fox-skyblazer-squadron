import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Keep the local Blender pivots, discarding only the workbench layout.
// A single vertex-colour primitive covers all the metals on each part.
const library = new Map();
try {
  const url = new URL('../../assets/models/flight_hardware.glb?v=11', import.meta.url);
  const { scene } = await new GLTFLoader().loadAsync(url.href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.userData.shared = true;
    library.set(o.name, o.geometry);
  });
} catch (err) {
  console.warn('Flight hardware unavailable, using flight-safe silhouettes', err);
}

export function fitting(name, scale, color = 0xffffff) {
  if (!library.has(name)) {
    const shape = {
      Stator: () => new THREE.TorusGeometry(.98, .12, 8, 32),
      Latch: () => new THREE.BoxGeometry(.48, .34, .4),
      Tailplane: () => new THREE.BoxGeometry(1.9, .12, .85).translate(.85, .16, .34).rotateZ(.29),
      Scanner: () => new THREE.TorusGeometry(.68, .12, 8, 24),
      Inductor: () => new THREE.TorusGeometry(.7, .075, 8, 32),
      Winglet: () => new THREE.BoxGeometry(.2, 1.5, .92).translate(0, .58, 0).rotateZ(-.4),
      PulseCharge: () => new THREE.SphereGeometry(1.1, 20, 12),
      Shutter: () => new THREE.BoxGeometry(.78, 1.6, .1),
      Scutes: () => new THREE.CylinderGeometry(.91, .83, 1.42, 10).rotateX(Math.PI / 2),
    }[name]();
    shape.userData.shared = true;
    library.set(name, shape);
  }
  const geometry = library.get(name);
  // Damage and squadron paint belong to one instance, unlike the vertex data.
  const material = new THREE.MeshStandardMaterial({
    vertexColors: !!geometry.attributes.color, color,
    metalness: name === 'Winglet' ? .24 : .48, roughness: .35,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.scale.setScalar(scale);
  return mesh;
}
