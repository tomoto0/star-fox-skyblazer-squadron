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

export const skyNoise = `
        float hash21(vec2 p){
          vec3 s=fract(p.xyx*vec3(.1031,.103,.0973));
          s+=dot(s,s.yzx+33.33);
          return fract((s.x+s.y)*s.z);
        }
        float noise2(vec2 p) {
          vec2 id=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash21(id),hash21(id+vec2(1,0)),f.x),
                     mix(hash21(id+vec2(0,1)),hash21(id+1.),f.x),f.y);
        }
        float cloudField(vec2 p) {
          float v=0.,w=.55;
          for(int k=0;k<4;k++) {
            v+=noise2(p)*w;
            p=mat2(1.24,1.72,-1.72,1.24)*p;w*=.5;
          }
          return v;
        }
`;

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
      sky: uniforms.uTop, glow: uniforms.uSunGlow, drift:uniforms.uDrift, alpha },
    vertexShader: `
      varying vec3 n, viewDir;
      varying vec3 local;
      void main() {
        vec4 mv = modelViewMatrix*vec4(position,1.);
        n = normalize(normalMatrix*normal);
        viewDir = -mv.xyz;
        local = position;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform vec3 tint, sun, horizon, sky, glow;
      uniform float alpha, drift;
      ${skyNoise}
      varying vec3 n, viewDir;
      varying vec3 local;
      void main() {
        vec3 N = normalize(n), V = normalize(viewDir);
        vec3 S = normalize(mat3(viewMatrix)*normalize(sun + vec3(0.,.58,0.)));
        float edge = 1.-clamp(dot(N,V),0.,1.);
        vec2 pos=vec2(local.x+.39*local.z,local.y-.14*local.z);
        vec2 wind=pos*4.8+vec2(.043*drift,0.);
        float roll=cloudField(wind);
        float tuft=cloudField(wind*3.9+roll*2.);
        float depth=roll*.68+tuft*.32;
        float height=local.y+.4*(depth-.51);
        float light=smoothstep(-.52,.77,dot(N,S)*.61+height+.13+.31*(tuft-.48));
        vec3 shade = mix(sky,horizon,.28)*.39 + vec3(.035,.037,.075);
        vec3 col = mix(shade,tint*1.13,light*light);
        float scatter=smoothstep(-.55,.72,dot(V,-S));
        col+=glow*(edge*edge*scatter*(.25+.42*tuft)+smoothstep(.18,.6,height)*.31);
        col*=.68+.62*depth;
        float opacity=smoothstep(.06,.69,depth+.34-.41*edge);
        float mist = smoothstep(600.,1740.,length(viewDir));
        gl_FragColor = vec4(mix(col,horizon,.26*mist),alpha*(1.15-.29*mist)*opacity);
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
        ${skyNoise}
        varying vec3 local, eye, N;
        void main(){
          vec3 p=normalize(local), n=normalize(N);
          float rim=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),2.);
          vec3 sunDir=normalize(vec3(-.88,.40,.19));
          float sun=smoothstep(-.17,.79,dot(n,sunDir));
          // Latitude jets wrap continuously. Warp a local patch around
          // a vortex, then pick out fine, shear-aligned cloud filaments.
          vec2 v=(p.xy-vec2(-.19,-.22))*vec2(1.,2.);
          float storm=exp(-23.*dot(v,v))*smoothstep(0.,.5,p.z);
          float swirl=storm*2.7;
          vec2 uv=vec2(p.x+.55*p.z,p.y);
          uv.y+=.5*((cos(swirl)-1.)*v.y+sin(swirl)*v.x);
          float wave=cloudField(uv*vec2(4.,19.));
          float y=uv.y+.037*(wave-.48);
          float filaments=cloudField(vec2(uv.x*10.,y*71.));
          float jet=.52+.21*sin(y*28.+.8*sin(y*14.))+.11*sin(y*73.)+.46*(filaments-.5);
          vec3 gas=mix(tint*.37+sky*.13,tint*.72+light*.42,smoothstep(.14,.86,jet));
          gas=mix(gas,tint*vec3(.9,.43,.26),.67*storm);
          vec3 surface=mix(sky*.18+vec3(.018,.023,.043),gas,sun);
          float dusk=smoothstep(-.52,.3,dot(n,sunDir));
          gl_FragColor=vec4(surface+rim*(vec3(.16,.26,.47)+light*.41)*(.4+.9*dusk),.95);
          ${output}
        }`,
    }));
  world.rotation.set(0,0,.38,'ZYX');
  world.name = 'Banded planet';
  root.add(world);
  const rings = new THREE.Mesh(new THREE.RingGeometry(232,379,192),new THREE.ShaderMaterial({
    side:THREE.DoubleSide, depthWrite:false, transparent:true,
    uniforms:{ tint:{value:belt}, radius:{value:radius} },
    vertexShader:`
      varying vec3 p, origin, radial;
      varying float scale;
      void main(){
        p=(modelViewMatrix*vec4(position,1.)).xyz;
        origin=modelViewMatrix[3].xyz;
        radial=position; scale=length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p, origin, radial;
      varying float scale;
      uniform float radius;
      uniform vec3 tint;
      void main(){
        vec3 ray=normalize(p);
        float t=dot(origin,ray);
        if(t<length(p) && length(origin-ray*t)<radius*scale)discard;
        float r=length(radial.xy);
        float d=(r-232.)/147.;
        float gap=smoothstep(.011,.021,abs(d-.73))*smoothstep(.002,.02,abs(d-.32));
        float filament=.64+.18*sin(r*.45)+.08*cos(r*1.5)+.09*cos(r*.93);
        vec3 light=normalize(vec3(-.86,.37,.34));
        vec3 local=(p-origin)/scale;
        float lit=smoothstep(radius*.94,radius*1.05,length(local-light*min(0.,dot(local,light))));
        float shade=smoothstep(-.9,.5,-radial.x/r);
        float a=smoothstep(0.,.18,d)*(1.-smoothstep(.88,1.,d));
        gl_FragColor=vec4(tint*(.38+shade*.89)*(.29+.71*lit),a*filament*gap*.86);
        ${output}
      }`,
  }));
  rings.name = 'Orbital dust';
  rings.rotation.set(1.29,0,.38,'ZXY');
  rings.renderOrder = 1;
  root.add(rings);
  const orbit = new THREE.Group();
  orbit.rotation.copy(rings.rotation);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(27,40,24), new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 N,local;
      void main(){
        N=normalMatrix*normal;local=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N,local;
      ${skyNoise}
      void main(){
        float sun=max(.0,dot(normalize(N),normalize(vec3(-.87,.45,.24))));
        vec2 p=normalize(local).xy+.45*local.z;
        float rock=cloudField(p*4.);
        float crater=length(fract(p*3.)-.5);
        vec3 dust=mix(vec3(.26,.27,.37),vec3(.95,.83,.68),rock);
        dust*=.77+.18*smoothstep(.09,.24,crater)+.17*noise2(p*19.);
        gl_FragColor=vec4(dust*sun+vec3(.04,.036,.071),.82);
        ${output}
      }`,
  }));
  moon.position.set(-429,0,14);
  orbit.add(moon);
  orbit.renderOrder = -96;
  root.add(orbit);
  return { root, planet, belt, orbit, world };
}
