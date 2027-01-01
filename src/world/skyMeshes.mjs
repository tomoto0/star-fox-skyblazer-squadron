import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

// Extract a continuous billowing surface once, including an anvil, a cool
// condensation base and smaller windward lobes. No camera-facing polygons.
export function cloudBank(seed, resolution = 38, type = 'cumulus') {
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
  if (type === 'tower') {
    // A vertical updraft and a wind-sheared anvil.
    for(let i=0;i<5;i++){
      const x=.067*Math.sin(seed+i),y=.08+.098*i;
      lobes.push([x,y,.04,.29-.019*i]);
      lobes.push([x+.17,y-.036,.08,.23-.018*i]);
      lobes.push([-.38+.151*i,.51+.033*Math.sin(i),0,.146+.035*Math.sin(i*.85)]);
    }
  } else if(type === 'streets'){
    lobes.length=0;
    for(let j=-1;j<=1;j++)for(let i=-4;i<=4;i++){
      const x=i*.152, z=j*.34+.043*Math.cos(i*1.2+seed);
      lobes.push([x,-.13+.054*Math.cos(i*2.3+j),z,.122+.063*Math.cos(i+j+seed)]);
    }
  }
  // Subsidiary cauliflower lobes develop on the illuminated side of
  // the upper billows. Their roots overlap the parent isosurface.
  if(type==='cumulus'||type==='tower'){
    const count=lobes.length;
    for(let i=0;i<count;i+=2){
      const [x,y,z,r]=lobes[i];
      const a=i*2.399+seed;
      lobes.push([x+.61*r*Math.cos(a),y+.72*r,z+.36*r*Math.sin(a),r*.46]);
      lobes.push([x+.54*r*Math.cos(a+.91),y+.33*r,z+.76*r,r*.419]);
    }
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
    if(type==='lens'){
      // Partially separated stacked condensation lenses.
      d=-1;
      for(let l=0;l<3;l++){
        const h=y-.19*l+.19, u=x-.081*l+.049;
        const r=.81-.162*l;
        const lens=r*r-u*u-1.7*z*z-41*h*h;
        d=Math.max(d,lens*.27);
      }
    }
    const ridge = Math.sin(x*29 + y*9 + seed) * Math.sin(z*19 + y*17);
    sampler.setCell(i,j,k, Math.min(d + (type==='lens'?.19:1)*(.013*ridge + .007*Math.cos(x*44 - z*27 + y*26)),
      below + .23 + .066*Math.sin(x*11 + seed + z*7)+.034*ridge, .86-Math.max(Math.abs(x),Math.abs(y),Math.abs(z))));
  }
  sampler.update();
  const g = new THREE.BufferGeometry();
  for (const key of ['position','normal']) {
    const a = sampler.geometry.attributes[key];
    g.setAttribute(key, new THREE.BufferAttribute(a.array.slice(0, 3*sampler.count), 3));
  }
  g.normalizeNormals();
  // Sample the actual density of the neighbouring lobes once per shared
  // cloud. Three short rays account for backlight from either side and
  // light from above. Interpolate the result as the sun crosses the sky.
  const transmission=new Uint8Array(3*sampler.count);
  const thickness=new Uint8Array(sampler.count);
  const pos=g.getAttribute('position');
  for (let i=0;i<pos.count;i++) {
    const x=Math.round((pos.getX(i)+1)*.5*n);
    const y=Math.round((pos.getY(i)+1)*.5*n);
    const z=Math.round((pos.getZ(i)+1)*.5*n);
    // Integrate into the cloud away from the viewer. Thin filaments
    // transmit more skylight than a deep lobe, even face-on. Sample the
    // continuous surface, avoiding density steps from rounded voxel indices.
    const fx=(pos.getX(i)+1)*.5*n,fy=(pos.getY(i)+1)*.5*n,fz=(pos.getZ(i)+1)*.5*n;
    const u0=Math.floor(fx),v0=Math.floor(fy);
    const fx1=fx-u0,fy1=fy-v0;
    let column=0;
    for(let w=Math.floor(fz);w>0;w--){
      const j=u0+n*(v0+n*w),field=sampler.field;
      const top=field[j]+fx1*(field[j+1]-field[j]);
      const bottom=field[j+n]+fx1*(field[j+n+1]-field[j+n]);
      column+=Math.min(1,Math.max(0,.5+10*(top+fy1*(bottom-top))));
    }
    thickness[i]=Math.round(255*(1-Math.exp(-column*5/n)));
    for (let side=-1;side<=1;side++){
      let density=0;
      for(let k=1;k<=6;k++){
        const u=x+k*side, v=y+k, w=z-2*k;
        if (u<0 || u>=n || v>=n || w<0) break;
        const d=sampler.field[u+n*(v+n*w)];
        density+=Math.min(1,Math.max(0,.46+d*6.5))*(1-.075*k);
      }
      transmission[3*i+side+1]=Math.round(255*Math.exp(-density*.62));
    }
  }
  g.setAttribute('thickness',new THREE.BufferAttribute(thickness,1,true));
  g.setAttribute('transmission',new THREE.BufferAttribute(transmission,3,true));
  sampler.geometry.dispose();
  sampler.material.dispose();
  g.name=type;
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
      varying vec2 climate;
      attribute vec3 transmission;
      attribute float thickness;
      varying float column;
      uniform vec3 sun;
      uniform float drift;
      void main() {
        // Advect a continuous displacement field. Adjacent triangles
        // carry identical displacement at every shared edge.
        // Size stays fixed while the front drifts. Each instance samples
        // a different part of the vapour field without sliding over it.
        column=thickness;
        vec3 east=modelMatrix[0].xyz;
        float seed=length(east)*.179;
        float lightSide=clamp(dot(normalize(east),sun)*1.6,-1.,1.);
        climate=vec2(seed,mix(transmission.y, lightSide<0.?transmission.x:transmission.z,abs(lightSide)));
        float action=smoothstep(-.29,.32,position.y);
        vec3 cloud=position;
        cloud.y+=action*(.038*sin(position.x*9.+position.z*4.+drift*.8+seed)
                       +.019*cos(position.z*17.-drift*1.3+seed));
        cloud.x+=action*action*.065*sin(drift*.41+seed);
        vec4 mv=modelViewMatrix*vec4(cloud,1.);
        n = normalize(normalMatrix*normal);
        viewDir = -mv.xyz;
        local = position;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform vec3 tint, sun, horizon, sky, glow;
      varying float column;
      uniform float alpha, drift;
      ${skyNoise}
      varying vec3 n, viewDir;
      varying vec3 local;
      varying vec2 climate;
      void main() {
        vec3 N = normalize(n), V = normalize(viewDir);
        vec3 S = normalize(mat3(viewMatrix)*normalize(sun + vec3(0.,.58,0.)));
        float edge = mix(1.-clamp(dot(N,V),0.,1.),1.-column,.54);
        vec2 pos=vec2(local.x+.39*local.z,local.y-.14*local.z);
        vec2 wind=pos*4.8+vec2(.043*drift+climate.x,.28*climate.x);
        float roll=cloudField(wind);
        float tuft=cloudField(wind*3.9+roll*2.);
        // Shading follows the cloud interior rather than the triangles on
        // the marching-cubes surface. March two short steps toward the sun.
        vec2 lightStep=(S.xy+vec2(.025,.33))*.68;
        float cover=noise2(wind*.7+lightStep)*.63+noise2(wind*1.48+lightStep*2.)*.37;
        float depth=roll*.53+tuft*.28+.19*cover;
        float height=local.y+.45*(depth-.51);
        float beam=climate.y*.75+.25*(1.-column);
        float light=smoothstep(-.48,.64,dot(N,S)*.08+height*.78+.12+.22*(tuft-.48)+.34*(.48-cover)+.53*(beam-.51));
        vec3 shade=mix(sky,horizon,.22)*.39+vec3(.039,.061,.106);
        vec3 col=mix(shade,tint*1.13,light);
        float scatter=smoothstep(-.35,.9,dot(V,-S));
        float silver=pow(edge,2.)*scatter*(.13+.29*tuft);
        col+=glow*(silver+smoothstep(.13,.57,height)*.28);
        col*=.81+.32*depth;
        float wisps=cloudField(wind*7.2+tuft*1.14);
        float optical=max(0.,depth+.125-.55*edge+.33*(wisps-.5)-.12*beam*edge);
        float opacity=(1.-exp(-3.35*optical))*smoothstep(.015,.345,optical);
        opacity*=smoothstep(.005,.49,column+.081*wisps);
        float scallop=smoothstep(.24,.85,tuft+.27*(wisps-.5));
        float lining=pow(edge,2.6)*smoothstep(-.42,.43,dot(S,N)+.45*depth);
        col*=.84+.14*wisps+.15*scallop;
        col+=mix(tint,glow,.42)*lining*(.13+.36*wisps)*(.53+.78*beam);
        float footprint=length(fwidth(wind));
        float filament=noise2(vec2(wind.x*6.,wind.y*12.)+tuft*2.7+vec2(drift*.44,0.));
        float ragged=(1.-smoothstep(.06,.38,footprint))*(filament-.5);
        float passing=1.-smoothstep(-.09,.19,local.y+.13*tuft);
        col=mix(col,shade,.27*(1.-light)*(1.-scallop)+.18*passing);
        col+=glow*(.21*lining+.17*light*light)*(.61+ragged);
        opacity*=smoothstep(.018,.58,optical+.14+.54*ragged+.26*scallop);
        col*=.94+.091*ragged+.14*scallop;
        float diffusion=pow(max(dot(V,-S),0.),4.)*(1.-column);
        col+=glow*(.43*diffusion+.22*beam*beam*(1.-column));
        col=mix(col,shade,.21*column*cover);
        float mist=smoothstep(500.,1700.,length(viewDir));
        // A cool skirt under the cloud makes its sunlit lobe stand out.
        col*=1.-.16*passing*(.61+.39*cover);
        col=mix(col,mix(horizon,sky,.37),.22*(1.-beam)*passing);
        col=mix(col,mix(horizon,tint,.65),.096+.16*mist);
        gl_FragColor=vec4(mix(col,horizon,.28*mist),min(.89,alpha*1.33)*(1.-.26*mist)*opacity);
        ${output}
      }`,
  });
  const group = new THREE.Group();
  group.renderOrder = -94;
  const shapes = [cloudBank(.8,36),cloudBank(2.4,40),cloudBank(5.2,42,'tower'),
    cloudBank(7.5,36,'streets'),cloudBank(9.8,40,'lens')];
  for (let i=0; i<19; i++) {
    const bank = new THREE.Mesh(shapes[i%4],mat);
    bank.name = 'Cumulus';
    const far = i < 11, dist = far ? 1290 : 820;
    const a = far ? (i-5)*.22+.041 : (i-14.5)*.35;
    const size = (far ? 314 : 184) * (1 + .24*Math.sin(i*4.1));
    bank.scale.set(size*(1.16+.11*Math.sin(i*2.2)), size*(.65+.19*Math.cos(i*1.57)), size*.88);
    bank.position.set(Math.sin(a)*dist, (far ? 181 : 259)+ Math.sin(i*3.88)*73, -dist*Math.cos(a));
    bank.rotation.y = -.19*Math.cos(i*2.1) - a;
    bank.userData.drift = far ? 1.3 : 3.65;
    group.add(bank);
  }
  function setWeather(wave) {
    // Assign a dominant profile per front, preserving clear sky near the planet.
    const alpine=[4,6,17,19,23].includes(wave), humid=[1,2,5,7,9,22,24].includes(wave);
    const primary=alpine?4:humid?2:3;
    for(let j=0;j<group.children.length;j++){
      const bank=group.children[j];
      const profile=(j+wave)%3===0?primary:(j+wave)%2===0?j%2:3;
      bank.geometry=shapes[profile];
      bank.name=bank.geometry.name;
    }
  }
  return { group, tint, alpha, setWeather };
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
  const world = new THREE.Mesh(new THREE.SphereGeometry(radius,144,88),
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
          vec3 sunDir=normalize(mat3(viewMatrix)*vec3(-.87,.43,.46+.59*phase));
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
          vec2 extra=(p.xy-vec2(.31,.36))*vec2(1.,1.9);
          float eddy=exp(-48.*dot(extra,extra))*smoothstep(.16,.76,p.z);
          uv+=.042*eddy*vec2(-extra.y,extra.x)*sin(17.*length(extra)+time*.31);
          vec3 fires=vec3(0.);
          uv.y+=.5*((cos(swirl)-1.)*v.y+sin(swirl)*v.x);
          float wave=cloudField(uv*vec2(4.,19.));
          float y=uv.y+.045*(wave-.48)+.006*sin(uv.x*15.+time*.23+uv.y*36.);
          float filaments=cloudField(vec2(uv.x*10.,y*71.));
          float jet=.52+.21*sin(y*28.+.8*sin(y*14.))+.11*sin(y*73.)+.46*(filaments-.5);
          float fineWeight=1.-smoothstep(.005,.024,fwidth(y));
          float bandsFine=mix(.5,cloudField(vec2(uv.x*17.+time*.065,y*151.+wave)),fineWeight);
          float narrow=fineWeight*(.051*cos(y*119.+filaments*3.)+.027*sin(y*231.+wave*3.));
          float temperate=smoothstep(.19,.84,jet+narrow+.34*(bandsFine-.48));
          vec3 ochre=mix(vec3(.238,.077,.041),vec3(1.,.79,.51),temperate);
          vec3 highCloud=mix(vec3(.78,.51,.26),vec3(1.,.966,.82),smoothstep(.37,.77,filaments+.23*bandsFine));
          vec3 gas=mix(ochre,highCloud,.26+.49*exp(-12.*abs(y)));
          gas*=.47+.15*tint+.1*light;
          float equator=exp(-37.*abs(y-.19))+.63*exp(-54.*abs(y+.34));
          gas=mix(gas,gas*vec3(.66,.47,.39),equator);
          gas=mix(gas,vec3(.16,.27,.43)+.23*bandsFine,smoothstep(.74,1.43,abs(y)));
          gas=mix(gas,vec3(.93,.67,.34)*(.69+.41*bandsFine),.64*storm);
          gas+=vec3(.29,.28,.23)*exp(-67.*abs(length(v)-.175))*smoothstep(.2,.7,p.z);
          float eyewall=exp(-84.*abs(length(extra)-.118))*smoothstep(.5,.8,p.z);
          gas=mix(gas,vec3(.94,.82,.64),.58*eyewall+.13*eddy);
          gas*=1.-.26*pow(eddy,3.);
          if(climate>.5) {
            // A spherical projection without a longitude seam. Coasts and
            // weather turn at different speeds above the solid surface.
            vec2 map=p.xy+vec2(.32,-.21)*p.z;
            vec2 storms=(map-vec2(-.21,.23))*vec2(1.,1.53);
            float twist=5.6*exp(-12.*dot(storms,storms));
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
            float clouds=smoothstep(.438,.712,fog*.62+bands*.38)*(climate>1.5?.44:.87);
            vec3 caps=mix(ground*(.67+.59*ridges),vec3(.89,.95,1.),polar);
            float whorl=cloudField(spiral*52.+fog*.71);
            float shade=cloudField(spiral*vec2(17.,31.)+bands*2.37+vec2(.022*time+.31,-.17));
            caps*=1.-.39*smoothstep(.42,.76,shade);
            // High cirrus shears ahead of the storm deck. The displaced
            // shadow follows the same circulation, including the terminator.
            vec2 jet=spiral*vec2(38.,96.)+vec2(time*.051,bands*7.1)+whorl*1.9;
            float anvil=noise2(jet)*.58+noise2(jet*2.41)*.42;
            float frost=smoothstep(.57,.79,anvil*.46+fog*.39+.27*whorl);
            caps*=.79+.21*(1.-clouds*anvil);
            gas=mix(caps,vec3(.84,.94,1.)*(.48+.69*whorl+.31*anvil),clouds);
            // The sunward wall of the cyclone catches the light above a
            // dark eye. Optical depth decreases into strands of cirrus.
            float spiralR=length(storms);
            float eyeBand=exp(-390.*pow(abs(spiralR-.113),2.));
            float hole=1.-smoothstep(.018,.079,spiralR);
            float bandsCurved=sin(dot(spiral,vec2(32.,23.))+whorl*4.+time*.26);
            float cyclone=.72*eyeBand+.53*exp(-13.*spiralR*spiralR)*bandsCurved;
            float veil=clamp(.39*frost+cyclone*(.53+.42*fog),0.,.92);
            gas=mix(gas,vec3(.84,.91,1.06)*(.84+.27*whorl),veil);
            gas=mix(gas,ground*.51,.86*hole);
            gas*=.86+.18*whorl-.22*clouds*shade;
            if(climate<1.5) {
              float coast=smoothstep(.06,.76,shelf+.19*ridges);
              float towns=hash21(floor(map*356.));
              fires=vec3(1.43,.69,.23)*coast*smoothstep(.875,1.,towns)*(1.-clouds)*(1.-sun)*smoothstep(.33,.69,ridges);
              // Warm shallows, cloud-shadow parallax and high-altitude haze.
              gas+=vec3(.045,.25,.22)*coast*(1.-land)*(1.-clouds);
              gas+=vec3(.16,.27,.41)*pow(whorl,3.)*(.48+.52*clouds);
            }
            if(climate>2.5) {
              float fault=abs(plate-.47+.08*(whorl-.5));
              gas*=.61+.39*smoothstep(.006,.026,fault);
              gas+=vec3(.16,.29,.39)*smoothstep(.6,.78,ridges);
            }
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
            float t=-height/(abs(slope)<.01?.01:slope);
            float radius=length(n+t*sunDir);
            float shadow=smoothstep(1.14,1.33,radius)*(1.-smoothstep(1.81,1.925,radius));
            shadow*=.37+.63*smoothstep(.009,.033,abs(radius-1.71));
            if(t>0.)gas*=1.-.56*shadow;
            float stormBelt=noise2(vec2(p.x*49.+p.z*21.,y*202.+filaments*3.4));
            float bandMask=1.-smoothstep(.004,.039,fwidth(y));
            float ribbon=.5+.5*cos(83.*y+3.7*filaments+.59*sin(9.*uv.x+time*.29));
            gas*=.78+.22*mix(.45,stormBelt,fineWeight)+.088*filaments+.134*ribbon*bandMask;
            float eyeCore=exp(-298.*dot(v,v))*smoothstep(.2,.67,p.z);
            // Two spiral arms of ice cloud curl around the oval. Use the
            // same latitude warp as the bands, retaining a clear central eye.
            float radial=length(v);
            float arm=cos(2.*atan(v.y,v.x+.00001)+radial*43.+time*.26+1.7*wave);
            float wall=exp(-148.*(radial-.139)*(radial-.139))*smoothstep(.19,.66,p.z);
            gas=mix(gas,vec3(.99,.72,.42),wall*(.25+.21*arm)*(.42+.58*filaments));
            gas*=1.-.18*wall*(1.-smoothstep(-.8,.4,arm));
            gas=mix(gas,vec3(.49,.125,.052),eyeCore*.83);
            sun=.022+.978*sun;
          }
          vec3 night=sky*.057+vec3(.009,.022,.042);
          float pathLength=1./max(.12,abs(dot(n,V))+.067);
          vec3 transmission=exp(-vec3(.016,.032,.055)*pathLength);
          vec3 surface=mix(night,gas*transmission,sun)+fires;
          surface+=vec3(.57,.75,1.)*(1.-transmission)*(.13+.82*sun);
          float dusk=smoothstep(-.52,.3,cosine);
          vec3 air=climate<.5 ? vec3(.73,.59,.49) : vec3(.21,.54,.98);
          float twilight=exp(-abs(cosine+.013)*14.);
          surface+=air*rim*(.14+.81*dusk)+light*.094*rim;
          surface+=vec3(.14,.075,.04)*twilight*(.64+.36*rim);
          surface+=air*pow(rim,4.)*(.18+.52*dusk);
          float upper=pow(rim,6.)*(.31+.69*dusk);
          surface+=mix(air,vec3(.68,.92,1.),dusk)*upper*.36;
          surface*=1.-.17*smoothstep(.25,.99,rim)*(1.-dusk);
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
        float filament=.75+.08*cos(r*.21)+resolve*(.084*sin(r*.47)+.12*cos(r*.82))
              +resolve*(.073*cos(2.17*r)+.079*sin(3.96*r+.7*cos(2.4*r)));
        vec3 light=normalize(mat3(viewMatrix)*vec3(-.87,.43,.46+.59*phase));
        vec3 local=(p-origin)/scale;
        float lit=smoothstep(radius*.94,radius*1.05,length(local-light*min(0.,dot(local,light))));
        float shade=smoothstep(-.9,.5,-radial.x/r);
        float a=smoothstep(0.,.18,d)*(1.-smoothstep(.88,1.,d));
        vec3 dust=mix(vec3(.43,.33,.29),vec3(1.,.855,.64),smoothstep(.18,.4,d));
        dust=mix(dust,vec3(.64,.64,.67),smoothstep(.73,.79,d));
        dust*=mix(tint,vec3(1.),.67);
        // Density waves and a thinner secondary ring share a penumbra.
        float w=sin(139.*d+24.*d*d+.26*cos(r*.67));
        float lanes=smoothstep(.02,.105,abs(d-.584))*.26+.74;
        float grain=(.38+.67*filament)*lanes*(1.+.114*w*resolve);
        float inner=smoothstep(.17,.27,d)*(1.-smoothstep(.48,.56,d));
        grain*=.82+.29*inner+.14*sin(28.*d+.34*sin(r*.23));
        gap*=.52+.48*smoothstep(.002,.009,abs(d-.84));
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
  const moon = new THREE.Mesh(new THREE.SphereGeometry(27,56,32), new THREE.ShaderMaterial({
    uniforms:{phase},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 N,local;
      void main(){
        N=normalMatrix*normal;local=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N,local;
      uniform float phase;
      ${skyNoise}
      void main(){
        float sun=max(.0,dot(normalize(N),normalize(mat3(viewMatrix)*vec3(-.87,.43,.46+.59*phase))));
        vec2 p=normalize(local).xy+.45*local.z;
        float rock=cloudField(p*4.);
        vec2 craterMap=p*4.+.38*rock;
        vec2 tile=floor(craterMap);
        vec2 crater=fract(craterMap)-.3-.4*vec2(hash21(tile),hash21(tile+2.));
        float rim=length(crater)/(.092+.18*hash21(tile-1.));
        float edge=exp(-27.*(rim-1.)*(rim-1.));
        vec3 dust=mix(vec3(.26,.27,.37),vec3(.95,.83,.68),rock);
        dust*=.51+.37*smoothstep(.39,.87,rim)+.23*noise2(p*19.);
        dust+=edge*vec3(.44,.37,.29)*(.49-1.5*crater.x);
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
