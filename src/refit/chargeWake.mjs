import * as THREE from 'three';

const steps = 24, spacing = 1.65;
const tangent = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
const vertical = new THREE.Vector3(0, 1, 0), lateral = new THREE.Vector3(1, 0, 0);

// Two crossed exhaust ribbons in a single dynamic buffer per pooled shot.
// Sample the actual flight path by distance so a slow frame does not lengthen
// the trail or cut a corner when a homing charge changes direction.
export class ChargeWake extends THREE.Mesh {
  constructor() {
    const geometry = new THREE.BufferGeometry();
    const points = new THREE.BufferAttribute(new Float32Array((steps + 1) * 12), 3);
    geometry.setAttribute('position', points.setUsage(THREE.DynamicDrawUsage));
    const indices = [], uv = [];
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j < 4; j++) uv.push(j % 2, i / steps);
      if (!i) continue;
      for (let k = 4 * (i - 1); k < 4 * i; k += 2) {
        indices.push(k, k + 1, k + 4, k + 1, k + 5, k + 4);
      }
    }
    geometry.setIndex(indices);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    super(geometry, new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color() }, phase: { value: 0 } },
      blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `
        varying vec2 plume;
        void main() {
          plume=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 plume;
        uniform vec3 tint;
        uniform float phase;
        void main() {
          float t=plume.y, x=plume.x*2.-1.;
          float ripple=sin(t*54.-phase*3.+x*2.)*.12+sin(t*33.+phase*2.)*.19;
          float d=abs(x+t*ripple);
          float core=exp(-17.*d*d-8.*t);
          float fog=(1.-smoothstep(0.,.86+.12*ripple,d))*pow(1.-t,2.);
          vec3 c=mix(tint,vec3(.65,.72,.83),smoothstep(.03,.43,t));
          float plumeShock=pow(.5+.5*cos(91.*t-phase*1.47),6.)*exp(-9.*t);
          float swirl=.5+.5*sin(56.*t+2.93*x+sin(39.*t-x)-phase*1.29);
          float filament=exp(-67.*pow(abs(x+.27*ripple+.19*sin(t*21.+phase)),2.));
          c+=vec3(.58,.74,1.)*plumeShock+.18*filament;
          gl_FragColor=vec4(c+vec3(.9,.72,.42)*core,core*.78+fog*(.23+.24*swirl+.26*filament));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.name = 'Charge wake';
    this.frustumCulled = false;
    this.path = Array.from({ length: steps + 1 }, () => new THREE.Vector3());
    this.last = new THREE.Vector3();
  }

  reset(p, color) {
    this.geometry.setDrawRange(0, 0);
    this.material.uniforms.tint.value.set(color);
    this.material.uniforms.phase.value = 0;
    this.count = 0;
    this.offset = this.phase = 0;
    this.last.copy(p);
    this.path[1].copy(p);
  }

  advance(p, dt, scale) {
    const path = this.path;
    const distance = p.distanceTo(this.last);
    if (distance < 1e-6) return;
    const length = this.offset + distance;
    const added = Math.floor(length / spacing);
    this.offset = length - added * spacing;
    const samples = Math.min(steps, added);
    if (samples > 0) {
      for (let i = steps; i > samples; i--) path[i].copy(path[i - samples]);
      for (let i = 1; i <= samples; i++) {
        path[i].lerpVectors(p, this.last, (this.offset + spacing * (i - 1)) / distance);
      }
    }
    this.count = Math.min(steps, this.count + added);
    this.phase += dt * 13;
    this.material.uniforms.phase.value = this.phase;
    path[0].copy(p);
    this.last.copy(p);
    const points = this.geometry.attributes.position;
    const end = Math.min(steps, this.count + 1);
    for (let i = 0; i <= end; i++) {
      const center = path[i];
      tangent.subVectors(path[Math.min(i + 1, end)], path[Math.max(i - 1, 0)]).normalize();
      side.crossVectors(Math.abs(tangent.y) > .98 ? lateral : vertical, tangent).normalize();
      up.crossVectors(tangent, side);
      const u = (i ? i - 1 + this.offset / spacing : 0) / steps;
      const angle = u * 2.6 + .1 * Math.sin(this.phase + 4 * u);
      const x = Math.cos(angle), y = Math.sin(angle);
      const orbit = .54 + 1.24 * u;
      for (let j = 0; j < 4; j++) {
        const r = (j % 2 ? 1 : -1) * orbit;
        const across = j < 2 ? x : -y, lift = j < 2 ? y : x;
        points.setXYZ(i * 4 + j,
          (center.x - p.x) / scale + r * (across * side.x + lift * up.x),
          (center.y - p.y) / scale + r * (across * side.y + lift * up.y),
          (center.z - p.z) / scale + r * (across * side.z + lift * up.z));
      }
    }
    points.needsUpdate = true;
    this.geometry.setDrawRange(0, end * 12);
  }
}
