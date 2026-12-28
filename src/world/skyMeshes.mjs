import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

// Extract a continuous billowing surface once, including an anvil, a cool
// condensation base and smaller windward lobes. No camera-facing polygons.
export function cloudBank(seed, resolution = 32) {
  const sampler = new MarchingCubes(resolution, new THREE.MeshBasicMaterial(), false, false, 14000);
  sampler.isolation = 0;
  const lobes = [];
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * .127;
    const y = .37 * Math.sin(seed + i * .83) * (1 - x*x) - .1;
    const r = .15 + (.22 + .09 * Math.cos(i*2.49 + seed)) * (1 - 1.9*Math.abs(x));
    lobes.push([x, y, .13*Math.sin(i*3.75 + seed), r]);
  }
  const n = resolution;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = 2*i/n-1, y = 2*j/n-1, z = 2*k/n-1;
    const below = y + .33;
    let d = .18 - Math.sqrt(.064*x*x + .76*below*below + .35*z*z);
    for (const p of lobes) {
      const a = x-p[0], b = y-p[1], c = z-p[2];
      const l = p[3] - Math.sqrt(a*a + .57*b*b + c*c);
      const h = Math.max(.075 - Math.abs(d-l), 0);
      d = Math.max(d, l) + h*h / .30;
    }
    const ridge = Math.sin(x*29 + y*9 + seed) * Math.sin(z*19 + y*17);
    sampler.setCell(i,j,k, Math.min(d + .025*ridge + .012*Math.cos(x*44 - z*27 + y*26),
      below + .134 + .022*Math.sin(x*18 + seed), .78-Math.max(Math.abs(x),Math.abs(y),Math.abs(z))));
  }
  sampler.update();
  const g = new THREE.BufferGeometry();
  for (const key of ['position','normal']) {
    const a = sampler.geometry.attributes[key];
    g.setAttribute(key, new THREE.BufferAttribute(a.array.slice(0, 3*sampler.count), 3));
  }
  g.normalizeNormals();
  sampler.geometry.dispose();
  sampler.material.dispose();
  return g;
}

const output = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export function cumulus(uniforms) {
  const tint = new THREE.Color();
  const alpha = { value: .6 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tint: { value: tint }, sun: uniforms.uSunDir, horizon: uniforms.uHorizon,
      sky: uniforms.uTop, glow: uniforms.uSunGlow, alpha },
    vertexShader: `
      varying vec3 n, viewDir;
      varying float height;
      void main() {
        vec4 mv = modelViewMatrix*vec4(position,1.);
        n = normalize(normalMatrix*normal);
        viewDir = -mv.xyz;
        height = position.y;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform vec3 tint, sun, horizon, sky, glow;
      uniform float alpha;
      varying vec3 n, viewDir;
      varying float height;
      void main() {
        vec3 N = normalize(n), V = normalize(viewDir);
        vec3 S = normalize(mat3(viewMatrix)*normalize(sun + vec3(0.,.58,0.)));
        float edge = 1.-clamp(dot(N,V),0.,1.);
        float light = smoothstep(-.64,.66,dot(N,S)*.64 + .72*height + .15);
        vec3 shade = mix(sky,horizon,.28)*.39 + vec3(.035,.037,.075);
        vec3 col = mix(shade,tint*1.13,light*light);
        col += glow * (edge*edge*.48 + smoothstep(.18,.6,height)*.28);
        float mist = smoothstep(600.,1740.,length(viewDir));
        gl_FragColor = vec4(mix(col,horizon,.26*mist),alpha*(1.08-.35*mist)*(1.-edge*edge*.36));
        ${output}
      }`,
  });
  const group = new THREE.Group();
  group.renderOrder = -94;
  const shapes = [cloudBank(.8),cloudBank(2.4),cloudBank(5.2),cloudBank(7.5,24)];
  for (let i=0; i<19; i++) {
    const bank = new THREE.Mesh(shapes[i%4],mat);
    bank.name = 'Cumulus';
    const far = i < 11, dist = far ? 1290 : 820;
    const a = far ? (i-5)*.22+.041 : (i-14.5)*.35;
    const size = (far ? 278 : 170) * (1 + .17*Math.sin(i*4.1));
    bank.scale.set(size, size*(.46+.15*Math.cos(i*1.57)), size*.88);
    bank.position.set(Math.sin(a)*dist, (far ? 224 : 267)+ Math.sin(i*3.88)*73, -dist*Math.cos(a));
    bank.rotation.y = -.19*Math.cos(i*2.1) - a;
    bank.userData.drift = far ? 1.3 : 3.65;
    group.add(bank);
  }
  return { group, tint, alpha };
}

// The planetary limb, belt system and moving moon share one centre.
// Occlude the rear arcs analytically without writing depth over the sky.
export function gasGiant(uniforms) {
  const root = new THREE.Group();
  root.position.set(578,435,-1340);
  root.lookAt(0,0,0);
  root.renderOrder = -96;
  const planet = new THREE.Color(0xd8a8c6), belt = new THREE.Color(0xffd2a0);
  const radius = 198;
  const world = new THREE.Mesh(new THREE.SphereGeometry(radius,96,56),
    new THREE.ShaderMaterial({
      uniforms: { tint:{value:planet}, light:uniforms.uSunGlow, sky:uniforms.uMid },
      transparent:true, depthWrite:false,
      vertexShader: `
        varying vec3 local, eye, N;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          local=normal; eye=-p.xyz; N=normalMatrix*normal;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        uniform vec3 tint, light, sky;
        varying vec3 local, eye, N;
        void main(){
          vec3 p=normalize(local), n=normalize(N);
          float rim=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),2.);
          float sun=smoothstep(-.35,.78,dot(n,normalize(vec3(-.88,.48,.21))));
          float y=p.y+.018*sin(p.x*16.+p.z*7.+sin(p.y*29.))+.005*sin(p.y*83.+p.x*27.);
          float stripes=.90+.085*sin(y*43.)+.046*sin(y*117.)+.022*sin(y*261.);
          vec3 surface=mix(tint*.09+sky*.10, tint*.56+light*.19, sun)*stripes;
          gl_FragColor=vec4(surface+rim*(light*.34+vec3(.32,.39,.49)),.95);
          ${output}
        }`,
    }));
  world.rotation.z = .38;
  world.name = 'Banded planet';
  root.add(world);
  const rings = new THREE.Mesh(new THREE.RingGeometry(232,379,192),new THREE.ShaderMaterial({
    side:THREE.DoubleSide, depthWrite:false, transparent:true,
    uniforms:{ tint:{value:belt}, radius:{value:radius} },
    vertexShader:`
      varying vec3 p, origin, radial;
      void main(){
        p=(modelViewMatrix*vec4(position,1.)).xyz;
        origin=modelViewMatrix[3].xyz;
        radial=position;
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p, origin, radial;
      uniform float radius;
      uniform vec3 tint;
      void main(){
        vec3 ray=normalize(p);
        float t=dot(origin,ray);
        if(t<length(p) && length(origin-ray*t)<radius)discard;
        float r=length(radial.xy);
        float d=(r-232.)/147.;
        float gap=smoothstep(.011,.021,abs(d-.73))*smoothstep(.002,.02,abs(d-.32));
        float filament=.78+.13*sin(r*.54)+.08*cos(r*1.5);
        float shade=smoothstep(-.9,.5,-radial.x/r);
        float a=smoothstep(0.,.18,d)*(1.-smoothstep(.88,1.,d));
        gl_FragColor=vec4(tint*(.46+shade*.98),a*filament*gap*.89);
        ${output}
      }`,
  }));
  rings.name = 'Orbital dust';
  rings.rotation.set(1.29,0,.38,'ZXY');
  rings.renderOrder = 1;
  root.add(rings);
  const orbit = new THREE.Group();
  orbit.rotation.copy(rings.rotation);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(27,32,18), new THREE.MeshBasicMaterial({
    color:0xe4dae6, transparent:true, opacity:.6, depthWrite:false,fog:false,
  }));
  moon.position.set(-429,0,14);
  orbit.add(moon);
  orbit.renderOrder = -96;
  root.add(orbit);
  return { root, planet, belt, orbit, world };
}
