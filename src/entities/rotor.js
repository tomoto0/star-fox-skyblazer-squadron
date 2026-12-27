import * as THREE from 'three';
import positions from './rotorMesh.js';

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
geo.computeVertexNormals();
geo.computeBoundingSphere();
export function impeller(parent, radius, z, color) {
  const rotor = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x879bb6, metalness: 0.76, roughness: 0.31, emissive: color,
    emissiveIntensity: 0.13,
  }));
  rotor.name = 'Axial compressor';
  rotor.position.z = z;
  rotor.scale.setScalar(radius);
  parent.add(rotor);
  return rotor;
}
