import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

// Extract a continuous billowing surface once, including an anvil, a cool
// condensation base and smaller windward lobes. No camera-facing polygons.
export function cloudBank(seed, resolution = 38) {
  const sampler = new MarchingCubes(resolution, new THREE.MeshBasicMaterial(), false, false, 21000);
  sampler.isolation = 0;
  const lobes = [];
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * .127;
    const y = -.19 + .41 * (.56+.44*Math.sin(seed + i*.94)) * (1-1.64*x*x);
    const r = .126 + (.18 + .067 * Math.cos(i*2.49 + seed)) * (1 - 1.48*Math.abs(x));
    const z=.15*Math.sin(i*3.75+seed);
    lobes.push([x,y,z,r]);
    lobes.push([x+.4*r,y-.16,z+.86*r,r*.66]);
    if (i%3) lobes.push([x-.31*r,y+r*.82,z-.31*r,r*.53]);
  }
  const n = resolution;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = 2*i/n-1, y = 2*j/n-1, z = 2*k/n-1;
    const below = y + .185;
    let d = .16 - Math.sqrt(.058*x*x + .76*below*below + .32*z*z);
    for (const p of lobes) {
      const a = x-p[0], b = y-p[1], c = z-p[2];
      const l = p[3] - Math.sqrt(a*a + .89*b*b + c*c);
      const h = Math.max(.075 - Math.abs(d-l), 0);
      d = Math.max(d, l) + h*h / .30;
    }
    const ridge = Math.sin(x*29 + y*9 + seed) * Math.sin(z*19 + y*17);
    sampler.setCell(i,j,k, Math.min(d + .025*ridge + .012*Math.cos(x*44 - z*27 + y*26),
      below + .23 + .066*Math.sin(x*11 + seed + z*7)+.034*ridge, .86-Math.max(Math.abs(x),Math.abs(y),Math.abs(z))));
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
        float depth=roll*.63+tuft*.37;
        float height=local.y+.45*(depth-.51);
        float light=smoothstep(-.55,.61,dot(N,S)*.32+height+.19+.43*(tuft-.48));
        vec3 shade=mix(sky,horizon,.37)*.48+vec3(.046,.04,.066);
        vec3 col=mix(shade,tint*1.13,light);
        float scatter=smoothstep(-.35,.9,dot(V,-S));
        float silver=pow(edge,2.)*scatter*(.12+.22*tuft);
        col+=glow*(silver+smoothstep(.13,.57,height)*.28);
        col*=.64+.65*depth;
        float opacity=smoothstep(.04,.63,depth+.21-.34*edge);
        float mist=smoothstep(600.,1740.,length(viewDir));
        gl_FragColor=vec4(mix(col,horizon,.28*mist),min(.89,alpha*1.33)*(1.-.26*mist)*opacity);
        ${output}
      }`,
  });
  const group = new THREE.Group();
  group.renderOrder = -94;
  const shapes = [cloudBank(.8,30),cloudBank(2.4),cloudBank(5.2,34),cloudBank(7.5,28)];
  for (let i=0; i<19; i++) {
    const bank = new THREE.Mesh(shapes[i%4],mat);
    bank.name = 'Cumulus';
    const far = i < 11, dist = far ? 1290 : 820;
    const a = far ? (i-5)*.22+.041 : (i-14.5)*.35;
    const size = (far ? 278 : 170) * (1 + .17*Math.sin(i*4.1));
    bank.scale.set(size, size*(.61+.26*Math.cos(i*1.57)), size*.88);
    bank.position.set(Math.sin(a)*dist, (far ? 181 : 259)+ Math.sin(i*3.88)*73, -dist*Math.cos(a));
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
  const climate={value:0}, phase={value:0};
  const world = new THREE.Mesh(new THREE.SphereGeometry(radius,96,56),
    new THREE.ShaderMaterial({
      uniforms: { tint:{value:planet}, light:uniforms.uSunGlow, sky:uniforms.uMid, climate, phase, time:uniforms.uDrift },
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
        uniform float climate,phase,time;
        ${skyNoise}
        varying vec3 local, eye, N;
        void main(){
          vec3 p=normalize(local), n=normalize(N);
          float rim=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),2.);
          vec3 sunDir=normalize(vec3(-.88,.40,phase));
          float sun=smoothstep(-.12,.88,dot(n,sunDir));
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
          if(climate>.5) {
            // A spherical projection without a longitude seam. Coasts and
            // weather turn at different speeds above the solid surface.
            vec2 map=p.xy+vec2(.48,-.43)*p.z;
            vec2 q=map*3.8;
            float plate=cloudField(q+1.49*cloudField(q*1.81));
            float ridges=cloudField(map*27.+plate);
            float land=smoothstep(.5,.545,plate);
            float polar=smoothstep(.64,.94,abs(p.y)+.24*(ridges-.46));
            vec3 continent=mix(vec3(.046,.18,.113),vec3(.56,.41,.26),smoothstep(.46,.82,plate));
            vec3 ocean=mix(vec3(.017,.056,.18),vec3(.038,.36,.41),smoothstep(.26,.544,plate));
            vec3 ground=mix(ocean,continent,land);
            if(climate>1.5) {
              ground=mix(tint*.21,vec3(.89,.46,.25),plate)*(.27+.98*ridges);
              if(climate>2.5)ground=mix(vec3(.016,.13,.33),vec3(.74,.91,1.),plate*.71+.57*ridges);
            }
            float bands=cloudField(map*vec2(4.,9.)+vec2(.017*time,0.));
            float fog=cloudField(map*vec2(17.,31.)+bands*4.7+vec2(.022*time,0.));
            float clouds=smoothstep(.41,.72,fog*.62+bands*.38)*(climate>1.5?.46:.92);
            vec3 caps=mix(ground*(.67+.59*ridges),vec3(.89,.95,1.),polar);
            gas=mix(caps,vec3(.92,.96,1.),clouds);
          } else {
            // Faint penumbra at the ring plane.
            gas*=.79+.21*smoothstep(.012,.063,abs(p.y+.12*p.z+.14));
          }
          vec3 surface=mix(sky*.094+vec3(.01,.016,.043),gas,sun);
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
  return { root, planet, belt, orbit, world, rings, climate, phase };
}
