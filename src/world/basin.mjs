import * as THREE from 'three';

// Two continuous contours meet just under the waterline. The outer bank
// descends through the floor, including where the ground is below the datum.
export function basin(width, length, lava) {
  const count = 96, rows = 12;
  const surface = [0, 0, 0], bank = [], uv = [], colors = [];
  const faces = [], rim = [];
  const wet = new THREE.Color(lava ? 0x4c1d16 : 0x8b6d44);
  const dry = new THREE.Color(lava ? 0x392837 : 0xe8b65e);
  const c = new THREE.Color();
  const seed = width * .73 + length * .21;
  const meander = lava ? .155 : .08;
  for (let i = 0; i < count; i++) {
    const a = Math.PI * 2 * i / count;
    const j = (i + 1) % count;
    const scale = 1 + .074*Math.cos(3*a+seed) + .05*Math.sin(5*a-seed)
      + .025*Math.sin(11*a+seed) + .013*Math.sin(19*a);
    const x0 = Math.cos(a) * width * .5 * scale;
    const z0 = Math.sin(a) * length * .5 * scale;
    const bend = z => meander * width * Math.sin(z * (lava ? .05 : .074));
    const wave = (x,z) => .08*Math.sin(z*.11 + x*.07) + .06*Math.sin(z*.29);
    for (let k = 0; k < rows; k++) {
      const t = (k+1) / rows, z = z0*t, x = x0*t + bend(z);
      surface.push(x, wave(x,z), z);
      const u = 1+i*rows+k, v = 1+j*rows+k;
      if (k === 0) faces.push(0,v,u);
      else faces.push(u-1,v-1,v, u-1,v,u);
    }
    const lip = .41+.15*Math.cos(a*4+seed)+.07*Math.sin(17*a);
    const profile = [[.94,-.23,0],[1.0,lip*.62,.25],[1.08,lip,.76],[1.19,-.12,1],[1.36,-7,1]];
    for (let k = 0; k < profile.length; k++) {
      const [t,h,mix] = profile[k], z = z0*t, x = x0*t + bend(z);
      bank.push(x, h+wave(x,z), z);
      uv.push(x/48,z/48);
      c.copy(wet).lerp(dry,mix).multiplyScalar(.96+.12*Math.sin(a*9+seed));
      colors.push(c.r,c.g,c.b);
      const u = i*profile.length+k, v = j*profile.length+k;
      if (k) rim.push(u-1,v-1,v, u-1,v,u);
    }
  }
  function geometry(positions, indices) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const shore = geometry(bank, rim);
  shore.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  shore.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  return { surface:geometry(surface,faces), shore };
}
