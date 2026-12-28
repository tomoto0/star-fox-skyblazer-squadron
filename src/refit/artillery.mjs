import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Recess the bore behind a flared lip and turn the heat sinks in one draw.
// The original cannon points down the local +Z axis.
export function gunTube(length, scale) {
  const profile = [
    [.32,0],[.38,.035],[.38,.26],[.32,.28],[.29,.46],
    [.37,.47],[.37,.51],[.31,.52],[.31,.55],[.37,.56],[.37,.6],
    [.28,.61],[.26,.78],[.36,.805],[.36,.845],[.3,.86],
    [.41,.88],[.41,.965],[.36,1],[.24,1],[.195,.97],[.195,.85],[.01,.85],
  ].map(([r,t]) => new THREE.Vector2(r*scale, length*t));
  return new THREE.LatheGeometry(profile, 18).rotateX(Math.PI/2);
}

// Hinged, slotted tiles over the fore face of the final station. The hinges
// sit between its eight fixed keels, with the inner edges clear of the pylons.
export function stationVents() {
  const group = new THREE.Group();
  group.name = 'Vortex shutters';
  group.position.set(0, 10, 6.1);
  const outline = new THREE.Shape();
  outline.moveTo(0,-4.5);
  for (const [x,y] of [[1,-5.7],[6,-6.5],[8.4,-4.7],[8.4,4.7],[6,6.5],[1,5.7],[0,4.5]]) {
    outline.lineTo(x,y);
  }
  outline.closePath();
  const plate = new THREE.ExtrudeGeometry(outline, {
    depth: 1.15, bevelThickness: .32, bevelSize: .23, bevelSegments: 3,
  });
  const paint = new THREE.MeshStandardMaterial({color:0x475977, metalness:.62, roughness:.29});
  const hot = new THREE.MeshStandardMaterial({color:0x33536d, emissive:0x69eaff});
  const armor = new THREE.InstancedMesh(plate, paint, 16);
  const vents = new THREE.InstancedMesh(new RoundedBoxGeometry(5.1,.62,.55,2,.22), hot, 64);
  for (const mesh of [armor, vents]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 48);
    group.add(mesh);
  }
  const hinge = new THREE.Object3D(), slat = new THREE.Object3D();
  const cyan = new THREE.Color(0x59dfff), gold = new THREE.Color(0xff5d12);
  function setCharge(charge) {
    hot.emissive.copy(cyan).lerp(gold, Math.min(1, charge*1.5));
    hot.emissiveIntensity = .56 + 1.45*charge;
    for (let i = 0; i < 16; i++) {
      const a = (i+.5)*Math.PI/8;
      hinge.position.set(35.4*Math.cos(a), 35.4*Math.sin(a), 0);
      hinge.rotation.set(0, -.52*charge, a, 'ZYX');
      hinge.updateMatrix();
      armor.setMatrixAt(i, hinge.matrix);
      for (let k = 0; k < 4; k++) {
        slat.position.set(4.15, (k-1.5)*2.12, 1.55);
        slat.rotation.z = (i%2 ? 1 : -1)*.21;
        slat.rotation.x = .74*charge;
        slat.updateMatrix();
        vents.setMatrixAt(4*i+k, slat.matrix.premultiply(hinge.matrix));
      }
    }
    armor.instanceMatrix.needsUpdate = vents.instanceMatrix.needsUpdate = true;
  }
  setCharge(0);
  return {group, setCharge};
}
