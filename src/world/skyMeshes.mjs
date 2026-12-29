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
        float wisps=cloudField(wind*7.2+tuft*1.14);
        float opacity=smoothstep(.15,.68,depth+.18-.41*edge+.42*(wisps-.5));
        col*=.88+.21*wisps;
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
        varying vec3 local, eye, N, pole;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          local=normal; eye=-p.xyz; N=normalMatrix*normal;
          pole=normalize(normalMatrix*vec3(0.,1.,0.));
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        uniform vec3 tint, light, sky;
        uniform float climate,phase,time;
        ${skyNoise}
        varying vec3 local, eye, N, pole;
        void main(){
          vec3 p=normalize(local), n=normalize(N);
          float rim=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),2.);
          vec3 sunDir=normalize(vec3(-.87,.43,.46+.59*phase));
          float cosine=dot(n,sunDir);
          float sun=smoothstep(-.14,.58,cosine)*(.39+.61*max(.0,cosine));
          vec3 V=normalize(eye);
          float latitude=asin(clamp(p.y,-1.,1.));
          // Latitude jets wrap continuously. Warp a local patch around
          // a vortex, then pick out fine, shear-aligned cloud filaments.
          vec2 v=(p.xy-vec2(-.19,-.22))*vec2(1.,2.);
          float storm=exp(-29.*dot(v,v))*smoothstep(0.,.5,p.z);
          float swirl=storm*2.7;
          vec2 uv=vec2(p.x+.55*p.z,latitude);
          uv.y+=.5*((cos(swirl)-1.)*v.y+sin(swirl)*v.x);
          float wave=cloudField(uv*vec2(4.,19.));
          float y=uv.y+.045*(wave-.48)+.006*sin(uv.x*15.+time*.23+uv.y*36.);
          float filaments=cloudField(vec2(uv.x*10.,y*71.));
          float jet=.52+.21*sin(y*28.+.8*sin(y*14.))+.11*sin(y*73.)+.46*(filaments-.5);
          float bandsFine=cloudField(vec2(uv.x*17.+time*.065,y*151.+wave));
          float narrow=.051*cos(y*119.+filaments*3.)+.027*sin(y*231.+wave*3.);
          float temperate=smoothstep(.19,.84,jet+narrow+.34*(bandsFine-.48));
          vec3 ochre=mix(vec3(.39,.18,.087),vec3(1.,.86,.58),temperate);
          vec3 highCloud=mix(vec3(.78,.51,.26),vec3(1.,.966,.82),smoothstep(.37,.77,filaments+.23*bandsFine));
          vec3 gas=mix(ochre,highCloud,.26+.49*exp(-12.*abs(y)));
          gas*=.56+.18*tint+.12*light;
          gas=mix(gas,vec3(.16,.27,.43)+.23*bandsFine,smoothstep(.74,1.43,abs(y)));
          gas=mix(gas,vec3(.93,.67,.34)*(.69+.41*bandsFine),.64*storm);
          gas+=vec3(.29,.28,.23)*exp(-67.*abs(length(v)-.175))*smoothstep(.2,.7,p.z);
          if(climate>.5) {
            // A spherical projection without a longitude seam. Coasts and
            // weather turn at different speeds above the solid surface.
            vec2 map=p.xy+vec2(.32,-.21)*p.z;
            vec2 storms=(map-vec2(-.21,.23))*vec2(1.,1.53);
            float twist=4.*exp(-10.*dot(storms,storms));
            vec2 q=map*3.8;
            float plate=cloudField(q+1.49*cloudField(q*1.81));
            float ridges=cloudField(map*27.+plate);
            plate+=.107*(ridges-.5);
            float land=smoothstep(.509,.529,plate);
            float polar=smoothstep(.64,.94,abs(p.y)+.24*(ridges-.46));
            vec3 continent=mix(vec3(.046,.18,.113),vec3(.56,.41,.26),smoothstep(.46,.82,plate));
            vec3 ocean=mix(vec3(.017,.056,.18),vec3(.038,.36,.41),smoothstep(.26,.544,plate));
            vec3 ground=mix(ocean,continent,land);
            float shelf=1.-smoothstep(.002,.038,abs(plate-.51));
            float mountains=smoothstep(.54,.85,ridges);
            ground+=vec3(.035,.26,.22)*shelf*(1.-land);
            ground+=vec3(.38,.36,.26)*land*mountains;
            ground+=vec3(1.,.84,.64)*pow(max(0.,dot(reflect(-V,n),sunDir)),50.)*(1.-land);
            if(climate>1.5) {
              ground=mix(tint*.21,vec3(.89,.46,.25),plate)*(.27+.98*ridges);
              if(climate>2.5)ground=mix(vec3(.016,.13,.33),vec3(.74,.91,1.),plate*.71+.57*ridges);
            }
            vec2 spiral=map+(mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*storms-storms);
            float bands=cloudField(spiral*vec2(3.,7.)+vec2(.017*time,0.));
            float fog=cloudField(spiral*vec2(17.,31.)+bands*2.37+vec2(.022*time,0.));
            float clouds=smoothstep(.41,.72,fog*.62+bands*.38)*(climate>1.5?.46:.92);
            vec3 caps=mix(ground*(.67+.59*ridges),vec3(.89,.95,1.),polar);
            float whorl=cloudField(spiral*52.+fog*.71);
            float shade=cloudField(spiral*vec2(17.,31.)+bands*2.37+vec2(.022*time+.31,-.17));
            caps*=1.-.39*smoothstep(.42,.76,shade);
            gas=mix(caps,vec3(.84,.94,1.)*(.58+.72*whorl),clouds);
            if(climate<1.5) gas+=vec3(2.3,1.22,.41)*shelf*step(.946,hash21(floor(map*187.)))*(1.-clouds)*(1.-sun);
            if(climate>1.5&&climate<2.5) {
              vec2 craterMap=map*11.+vec2(.39,.22)*whorl;
              vec2 id=floor(craterMap);
              float size=.11+.28*hash21(id);
              vec2 centre=.28+.44*vec2(hash21(id-.47),hash21(id+12.3));
              float basin=length(fract(craterMap)-centre)/min(.267,size);
              float relief=smoothstep(.44,.97,basin)+.47*exp(-49.*(basin-1.)*(basin-1.));
              gas*=mix(1.,relief,.54*smoothstep(.41,.95,hash21(id+1.)));
            }
          } else {
            // Trace a ray towards the sun in the same equatorial plane as
            // the visible rings. The main division admits a shaft of sunlight.
            float height=dot(n,pole),slope=dot(sunDir,pole);
            float t=-height/max(.01,slope);
            float radius=length(n+t*sunDir);
            float shadow=smoothstep(1.14,1.33,radius)*(1.-smoothstep(1.81,1.925,radius));
            shadow*=.37+.63*smoothstep(.009,.033,abs(radius-1.71));
            if(t>0.)gas*=1.-.56*shadow;
            sun=.07+.93*sun;
          }
          vec3 night=sky*.057+vec3(.009,.022,.042);
          vec3 surface=mix(night,gas,sun);
          float dusk=smoothstep(-.52,.3,cosine);
          vec3 air=climate<.5 ? vec3(.73,.59,.49) : vec3(.21,.54,.98);
          surface+=air*rim*(.16+.94*dusk)+light*.094*rim;
          surface+=vec3(.28,.15,.063)*exp(-abs(cosine+.057)*14.)*rim;
          gl_FragColor=vec4(surface,1.);
          ${output}
        }`,
    }));
  world.rotation.set(1.22-Math.PI/2,0,.36,'ZXY');
  world.name = 'Banded planet';
  root.add(world);
  const halo=new THREE.Mesh(new THREE.SphereGeometry(radius*1.108,80,48),new THREE.ShaderMaterial({
    uniforms:{climate,phase},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec3 N,V;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal;V=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 N,V;
      uniform float climate,phase;
      void main(){
        vec3 n=normalize(N);
        float cosV=clamp(dot(n,normalize(V)),0.,1.);
        float d=sqrt(1.-cosV*cosV)*1.108-1.;
        float sun=dot(n,normalize(vec3(-.87,.43,.46+.59*phase)));
        float scatter=exp(-max(d,0.)*38.)*smoothstep(-.021,.001,d);
        vec3 glow=climate<.5 ? vec3(.93,.68,.38) : vec3(.18,.54,1.);
        gl_FragColor=vec4(glow,scatter*(.13+.53*smoothstep(-.26,1.,sun)));
        ${output}
      }`
  }));
  halo.name='Atmospheric limb'; halo.renderOrder=1;
  root.add(halo);
  const rings = new THREE.Mesh(new THREE.RingGeometry(232,379,288),new THREE.ShaderMaterial({
    side:THREE.DoubleSide, depthWrite:false, transparent:true,
    uniforms:{ tint:{value:belt}, radius:{value:radius},phase },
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
      uniform float radius,phase;
      uniform vec3 tint;
      void main(){
        vec3 ray=normalize(p);
        float t=dot(origin,ray);
        if(t<length(p) && length(origin-ray*t)<radius*scale)discard;
        float r=length(radial.xy);
        float d=(r-232.)/147.;
        float gap=smoothstep(.012,.027,abs(d-.73))*smoothstep(.003,.011,abs(d-.325));
        gap*=.23+.77*smoothstep(.002,.01,abs(d-.909));
        float resolve=1.-smoothstep(.72,3.8,fwidth(r));
        float filament=.75+.084*sin(r*.47)+.12*cos(r*.82)+.08*cos(r*.21)
              +resolve*(.073*cos(2.17*r)+.079*sin(3.96*r+.7*cos(2.4*r)));
        vec3 light=normalize(vec3(-.87,.43,.46+.59*phase));
        vec3 local=(p-origin)/scale;
        float lit=smoothstep(radius*.94,radius*1.05,length(local-light*min(0.,dot(local,light))));
        float shade=smoothstep(-.9,.5,-radial.x/r);
        float a=smoothstep(0.,.18,d)*(1.-smoothstep(.88,1.,d));
        vec3 dust=mix(vec3(.43,.33,.29),vec3(1.,.855,.64),smoothstep(.18,.4,d));
        dust=mix(dust,vec3(.64,.64,.67),smoothstep(.73,.79,d));
        dust*=mix(tint,vec3(1.),.67);
        float grain=.44+.59*filament;
        gl_FragColor=vec4(dust*(.68+shade*.67)*(.13+.87*lit)*grain,a*filament*gap);
        ${output}
      }`,
  }));
  rings.name = 'Orbital dust';
  rings.rotation.set(1.22,0,.36,'ZXY');
  rings.renderOrder = 2;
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
