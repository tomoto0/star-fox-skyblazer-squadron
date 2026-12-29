import * as T from 'three';
import data from './kestrelData.mjs';

const [paint, parts] = data;
const hull = new T.MeshStandardMaterial({ vertexColors: true, roughness: .41, metalness: .28 });
const skin = parts.map(([vertices, indices], i) => {
  const g = new T.BufferGeometry();
  const pos = [], normals = [], colors = [];
  for (let j = 0; j < vertices.length; j += 7) {
    for (let k = 0; k < 3; k++) {
      pos.push(vertices[j+k] * .001);
      normals.push(vertices[j+3+k] * .001);
      colors.push(paint[vertices[j+6]][k] * .001);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  if (i) g.translate(i === 1 ? -.58 : .58, 0, 0);
  return g;
});
const white = new T.MeshBasicMaterial({ color: 0xffefd0, fog: false });
const jet = new T.ConeGeometry(.39, 1, 16).rotateX(Math.PI/2).translate(0, 0, .5);
const forward = new T.Vector3(0, 0, -1);
const direction = new T.Vector3();

// The parent remains axis-aligned for the world-space trail and swept contacts.
export class Kestrel extends T.Group {
  constructor(halo) {
    super();
    this.name = 'Kestrel';
    this.port = new T.Mesh(skin[2], hull);
    this.starboard = new T.Mesh(skin[1], hull);
    this.port.position.x = -.58;
    this.starboard.position.x = .58;
    this.flame = new T.Mesh(jet, white);
    this.flame.position.z = 3.85;
    this.halo = halo;
    halo.position.z = 4.24;
    this.add(new T.Mesh(skin[0], hull), this.port, this.starboard, this.flame, halo);
  }

  orient(velocity, seconds) {
    if (velocity.lengthSq() > 1e-6)
      this.quaternion.setFromUnitVectors(forward, direction.copy(velocity).normalize());
    const fold = Math.pow(Math.max(0, 1 - seconds / .145), 2);
    this.port.rotation.y = 1.06 * fold;
    this.starboard.rotation.y = -this.port.rotation.y;
    const ripple = Math.sin(seconds * 79) + .58 * Math.sin(seconds * 123);
    this.flame.scale.z = 2.4 + .58 * ripple;
    this.halo.scale.setScalar(2.25 + .27 * ripple);
  }

  exhaust(offset) {
    return offset.set(0, 0, 4.05).applyQuaternion(this.quaternion);
  }
}
