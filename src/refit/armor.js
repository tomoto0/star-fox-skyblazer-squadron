import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fitting } from './fittings.js';
import collars from './collar.js';

const cache = new Map();
function shared(key, build) {
  if (!cache.has(key)) {
    const geo = build();
    geo.userData.shared = true;
    cache.set(key, geo);
  }
  return cache.get(key);
}

export function shield(count, radius) {
  const geo = shared('shield'+count, () => {
    const [vertices, indices] = collars[count];
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
    indexed.setIndex(indices);
    const g = indexed.toNonIndexed();
    g.computeVertexNormals();
    return g;
  });
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color:0x8296ae, metalness:.48, roughness:.36
  }));
  m.name = 'ceramic-shield-'+count;
  m.scale.setScalar(radius);
  return m;
}

// Preserve custom wedges, translated pivots, rigging and authored GLB surfaces.
export function refineEnemy(model) {
  let changed = 0;
  model.traverse(o => {
    const g = o.geometry;
    if (!o.isMesh || o.isSkinnedMesh || !g || g.attributes.color || g.morphAttributes.position) return;
    if (o.name.startsWith('ceramic-shield-')) { changed++; return; }
    if (o.name === 'combatSensorRing' && g.type === 'TorusGeometry') {
      const rim = fitting('Scanner', g.parameters.radius);
      rim.rotation.y = Math.PI;
      rim.position.z = -.035 * g.parameters.radius;
      o.add(rim);
      return;
    }
    if (g.type !== 'BoxGeometry' || g.attributes.position.count !== 24) return;
    const {width:w,height:h,depth:d} = g.parameters;
    const r = Math.min(w,h,d)*.17;
    if (r <= .002 || Math.max(w,h,d)<.25) return;
    const pos = g.attributes.position.array;
    if (!pos.every((v,i)=>Math.abs(v)===Math.fround([w,h,d][i%3]/2))) return;
    o.geometry = shared([w,h,d].join('/'),()=>new RoundedBoxGeometry(w,h,d,1,r));
    changed++;
  });
  return changed;
}
