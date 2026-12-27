import * as THREE from 'three';
import data from './vaneData.js';

const source = new THREE.BufferGeometry();
source.setAttribute('position', new THREE.Float32BufferAttribute(data[0], 3));
source.setIndex(data[1]);
const blade = source.toNonIndexed();
blade.computeVertexNormals();
blade.userData.shared = true;

export function vane(material, thickness, width, length) {
  const mesh = new THREE.Mesh(blade, material);
  mesh.name = 'thrust-vane';
  mesh.scale.set(thickness,width,length);
  return mesh;
}
