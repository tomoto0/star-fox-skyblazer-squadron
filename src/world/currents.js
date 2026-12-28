import * as THREE from 'three';

// A single dynamic draw call. Flocks stay above the flight corridor; wind
// streamers follow the valley walls so their silhouettes don't mask shots.
export class Currents {
  constructor(scene) {
    this.buffer = new THREE.BufferAttribute(new Float32Array(36 * 18), 3);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.buffer);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  reset(zone, wave) {
    this.zone = zone;
    this.travel = wave * 43;
    const mat = this.mesh.material;
    mat.color.setHex(({sea:0x29465b,gorge:0x192f3d,ember:0xffb665,ice:0xaffaff,dune:0xffedbc})[zone] ?? 0xffedbc);
    mat.opacity = zone === 'ice' ? .54 : zone === 'dune' ? 0.38 : zone === 'ember' ? 0.85 : 0.78;
  }
  update(dt, speed, time) {
    if (!this.mesh.visible) return;
    this.travel += dt * speed;
    const birds = this.zone === 'sea' || this.zone === 'gorge' || this.zone === 'jade';
    const hot = this.zone === 'ember' || this.zone === 'rift';
    for (let i=0;i<36;i++) {
      const group = Math.floor(i/9), n = i%9, side = group%2 ? -1 : 1;
      const phase = time*(hot ? 1.1 : 0.43) + 2.3*group + n*0.24;
      const d = (this.travel + group*273 + n*9) % 1092;
      const z = d - 1040;
      const k = Math.min(1,d/100,(1092-d)/110);
      const x = side*(birds ? 110+Math.abs(n-4)*9+Math.sin(phase)*35 : 125+n*10+Math.cos(phase)*18);
      const y = birds ? 82 + group*10 + Math.sin(phase)*11 :
        hot ? 18+((time*22+i*17)%93) : 14+n*4+Math.sin(phase)*5;
      const w = (birds ? 4.8 : hot ? 0.48 : 1.4)*k;
      const lift = birds ? (0.48+Math.sin(time*4.7+i*1.7)*1.35)*k : 0;
      const tail = birds ? 2.3 : hot ? 5 : 42;
      const a = i*6, b = this.buffer;
      for(let j=0;j<2;j++) {
        const sign = j ? 1 : -1, q = a+j*3;
        b.setXYZ(q,x,y,z);
        b.setXYZ(q+1,x+w*sign,y+lift,z+1);
        b.setXYZ(q+2,x+(birds ? 0 : side*tail*0.3),y-(hot ? 7 : 0),z+tail);
      }
    }
    this.buffer.needsUpdate = true;
  }
}
