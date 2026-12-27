import * as THREE from 'three';

// A continuous weathered vault. Both the swept mesh and its collision proxies
// sample this curve. The two open ends are buried in solid piers.
export function stoneSpan(span, rise, spring, depth, tube, base, top, material) {
  const segments = span > 90 ? 104 : 64;
  const sides = span > 90 ? 18 : 14;
  const stride = sides + 1;
  const positions = [], colors = [], uv = [], index = [], stonePoints = [];
  const low = new THREE.Color(base), high = new THREE.Color(top), tint = new THREE.Color();
  const phase = span * .78 + tube;
  const step = Math.max(1, Math.floor(segments * tube * .7 / (Math.PI * span)));
  const repeat = material.map?.repeat.y ?? 1;
  const loops = Math.max(1, Math.round(tube * Math.PI * 2 / 52));
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI * i / segments;
    const cos = Math.cos(a), sin = Math.sin(a);
    const x = cos * span, y = spring + rise * sin, z = depth * Math.sin(2 * a);
    // Ellipse normal in the projection plane, +Z points toward the pilot.
    const len = Math.hypot(rise * cos, span * sin);
    const nx = cos * rise / len, ny = sin * span / len;
    const shoulder = .11 * Math.sin(5 * a + phase) + .06 * Math.sin(13 * a - phase);
    const joint = Math.pow(.5 + .5 * Math.cos(27 * a + Math.sin(7 * a + phase)), 8);
    const r = tube * (1.03 + shoulder - .15 * joint);
    if (i % step === 0 || i === segments) {
      stonePoints.push({ x, y, z, rh: r * 1.04, hy: r * 1.02 });
    }
    for (let j = 0; j <= sides; j++) {
      const b = 2 * Math.PI * j / sides;
      const ledge = .082 * Math.sin(5 * b + 2 * a) + .055 * Math.sin(9 * b - 17 * a + phase);
      const chip = .047 * Math.cos(4 * b + 51 * a) + .035 * Math.sin(7 * b + 31 * a);
      const section = r * (1 + ledge + chip);
      const out = section * Math.cos(b);
      positions.push(x + nx * out, y + ny * out, z + section * Math.sin(b));
      const facing = ny * Math.cos(b);
      const light = .84 + .24 * facing + ledge + chip - .26 * joint;
      tint.copy(low).lerp(high, .32 + .25 * sin + .32 * facing).multiplyScalar(light);
      colors.push(tint.r, tint.g, tint.b);
      uv.push(a * span / (52 * repeat), (j / sides * loops + .04 * Math.sin(5 * a)) / repeat);
      if (i < segments && j < sides) {
        const k = i * stride + j;
        index.push(k, k + stride, k + stride + 1, k, k + stride + 1, k + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  // Weld lighting across the UV wrap.
  const n = geo.attributes.normal;
  const left = new THREE.Vector3(), right = new THREE.Vector3();
  for (let k = 0; k < n.count; k += stride) {
    left.fromBufferAttribute(n, k).add(right.fromBufferAttribute(n, k + sides)).normalize();
    n.setXYZ(k, left.x, left.y, left.z);
    n.setXYZ(k + sides, left.x, left.y, left.z);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Stone vault';
  return { mesh, stonePoints };
}
