import * as THREE from 'three';

// Unit exhaust along +Z. Alternating compression and expansion make the jet
// narrow after the nozzle. Fade both skins to zero before the trailing tip.
function jetSkin(profile) {
  const segments = 20;
  const geo = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), segments);
  const color = new Float32Array(4 * geo.attributes.position.count);
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const alpha = profile[i % profile.length][2];
    color.set([1, 1, 1, alpha], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 4));
  geo.rotateX(Math.PI / 2);
  geo.userData.shared = true;
  return geo;
}

const mantle = jetSkin([
  [.92, 0, .84], [.98, .07, .64], [.56, .26, .34], [.68, .36, .24],
  [.33, .55, .19], [.4, .65, .12], [.03, 1, 0],
]);
const flame = jetSkin([
  [.55, 0, 1], [.48, .1, .88], [.16, .24, .54], [.34, .34, .62],
  [.11, .48, .25], [.18, .55, .19], [.01, .74, 0],
]);

export function buildThrusterPlume(color, radius, length, name = 'thrusterPlume') {
  const g = new THREE.Group();
  g.name = name;
  function skin(geometry, tint, opacity) {
    const mat = new THREE.MeshBasicMaterial({
      color: tint, vertexColors: true, transparent: true, opacity,
      side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.scale.set(radius, radius, length);
    g.add(mesh);
  }
  skin(mantle, color, .48);
  skin(flame, 0xf4fcff, .63);
  return g;
}
