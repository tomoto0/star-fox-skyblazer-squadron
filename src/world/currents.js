import * as THREE from 'three';
import { animalGeometry } from './wildlife.mjs';

// A common clock drives three offset flocks. Primaries flex behind the
// wrists and the birds coast between short bursts of flapping.
export function seabirds(clock) {
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.74});
  material.onBeforeCompile=shader=>{
    shader.uniforms.birdTime=clock;
    shader.vertexShader='uniform float birdTime;\n'+shader.vertexShader.replace(
      '#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float id=float(gl_InstanceID);
        float outer=smoothstep(.65,1.8,abs(position.x));
        float span=max(0.,abs(position.x)-.13);
        float cycle=birdTime*(6.41+.34*cos(id))+id*2.41;
        float beat=smoothstep(-.41,.39,sin(birdTime*1.41+id*.31));
        float a=.066+beat*(.58*sin(cycle-.69*span)+.14*outer*sin(cycle-1.77));
        float cs=cos(a), sn=sin(a)*sign(position.x);
        mat2 wing=mat2(cs,sn,-sn,cs);
        objectNormal.xy=wing*objectNormal.xy;`
    ).replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.xy=wing*vec2(sign(position.x)*span,position.y);
        transformed.x+=clamp(position.x,-.13,.13);
        transformed.y+=.057*beat*sin(cycle-.84);
        transformed.z-=outer*.23*beat*(.5+.5*cos(cycle));`);
  };
  const birds=new THREE.InstancedMesh(animalGeometry('Tern'),material,24);
  birds.frustumCulled=false;
  birds.name='Terns';
  birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return birds;
}

// A single dynamic draw call. Flocks stay above the flight corridor. Wind
// streamers follow the valley walls so their silhouettes don't mask shots.
export class Currents {
  constructor(scene) {
    this.buffer = new THREE.BufferAttribute(new Float32Array(36 * 18), 3);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.buffer);
    this.mesh=new THREE.Group();
    this.clock={value:0};
    this.pose=new THREE.Object3D();
    this.flock=seabirds(this.clock);
    this.streams = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true
    }));
    this.streams.frustumCulled = false;
    this.mesh.add(this.flock,this.streams);
    scene.add(this.mesh);
  }
  reset(zone, wave) {
    this.zone = zone;
    this.travel = wave * 43;
    this.flock.visible=['sea','gorge','jade'].includes(zone);
    this.streams.visible=!this.flock.visible;
    this.detail(this.detailed??true);
    const mat = this.streams.material;
    mat.color.setHex(({sea:0x29465b,gorge:0x192f3d,ember:0xffb665,ice:0xaffaff,dune:0xffedbc})[zone] ?? 0xffedbc);
    mat.opacity = zone === 'ice' ? .54 : zone === 'dune' ? 0.38 : zone === 'ember' ? 0.85 : 0.78;
  }
  detail(on){
    this.mesh.visible=on||this.flock.visible;
    this.flock.count=on?24:8;
    this.detailed=on;
  }
  fly(time){
    this.clock.value=time;
    const pose=this.pose;
    for(let i=0;i<this.flock.count;i++){
      const band=Math.floor(i/8),rank=i%8-3;
      const v=Math.abs(rank),side=band%2?-1:1;
      const u=(this.travel+band*290+v*7+842)%870;
      const phi=.54*time+band*2.11-.066*v;
      const roll=Math.sin(phi);
      // Keep a clear sight line to the reticle. Each flock traces a
      // shallow bank above one shoulder of the valley.
      pose.position.set(side*(86+38*roll)+rank*6.9,68+12*band+11*Math.cos(phi)+2.4*Math.sin(time*1.8+i),u-837);
      pose.rotation.set(-.11*roll,side*(.64*Math.cos(phi)+.13),side*.35*roll+.08*Math.cos(2*phi+i),'YXZ');
      pose.scale.setScalar((1.72+.21*Math.sin(i*3.62))*Math.min(1,u/83,(870-u)/121));
      pose.updateMatrix();
      this.flock.setMatrixAt(i,pose.matrix);
    }
    this.flock.instanceMatrix.needsUpdate=true;
  }
  update(dt, speed, time) {
    if (!this.mesh.visible) return;
    this.travel += dt * speed;
    if(this.flock.visible){this.fly(time);return;}
    const hot = this.zone === 'ember' || this.zone === 'rift';
    for (let i=0;i<36;i++) {
      const group = Math.floor(i/9), n = i%9, side = group%2 ? -1 : 1;
      const phase = time*(hot ? 1.1 : 0.43) + 2.3*group + n*0.24;
      const d = (this.travel + group*273 + n*9) % 1092;
      const z = d - 1040;
      const k = Math.min(1,d/100,(1092-d)/110);
      const x = side*(125+n*10+Math.cos(phase)*18);
      const y = hot ? 18+((time*22+i*17)%93) : 14+n*4+Math.sin(phase)*5;
      const w = (hot ? 0.48 : 1.4)*k;
      const tail = hot ? 5 : 42;
      const a = i*6, b = this.buffer;
      for(let j=0;j<2;j++) {
        const sign = j ? 1 : -1, q = a+j*3;
        b.setXYZ(q,x,y,z);
        b.setXYZ(q+1,x+w*sign,y,z+1);
        b.setXYZ(q+2,x+side*tail*0.3,y-(hot ? 7 : 0),z+tail);
      }
    }
    this.buffer.needsUpdate = true;
  }
}
