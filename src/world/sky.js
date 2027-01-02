import { convoy } from './convoy.mjs';
import { cumulus, gasGiant, skyNoise } from './skyMeshes.mjs';
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/**
 * Scattering, cirrus, cumulus, orbital planets and the eclipse sky.
 */
// Changing altitude, weather fronts and orbital angle over a sortie.
// Zenith, horizon, mist tint, planet azimuth, mountain relief, aurora.
const vistas=[null,
  [0x243d82,0xffb26e,0xfab790,.40,.88,0],
  [0x145497,0x8eeae6,0x93dbea,-.47,1.12,0],
  [0x192855,0xe68d8c,0x828bc8,.19,1.24,.12],
  [0x165ab7,0xb7efff,0xa2eeeb,-.36,1.32,0],
  [0x30549d,0x8bddce,0x5bbcca,.56,1.56,0],
  [0x214787,0xffcd84,0xffae88,.27,1.68,.10],
  [0x3e1d56,0xffad56,0xff8437,.52,1.16,0],
  [0x241d50,0xe95543,0xeb7160,-.31,1.42,.09],
  [0x180f32,0xff6642,0xb94268,.38,1.85,.26],
  [0x006cb8,0xffedab,0xffc584,-.51,.95,0],
  [0x2c669f,0xffb058,0xffcc68,.36,1.21,0],
  [0x142450,0xeb8682,0xab76b5,-.23,1.47,.18],
];
fullGame: vistas.push(
  [0x111f51,0xfe8757,0xa45bbe,-.46,1.27,.31],
  [0x160f35,0xec5363,0xfe4878,.28,1.68,.45],
  [0x281651,0xe4a3ec,0xac62df,.44,1.34,.64],
  [0x060f30,0x51bada,0x8087ff,-.32,1.82,.90],
  [0x042554,0x7eeed4,0x69c9fe,.43,1.66,1.45],
  [0x21104e,0xf88bba,0x9d86fe,-.26,1.28,1.14],
  [0x05173e,0x64c3f9,0x409cff,-.44,1.98,1.27],
  [0x0b2451,0xffbe90,0x8096fd,.16,1.58,1.56],
  [0x12062c,0xfc957b,0xa679e1,.37,1.24,1.79],
  [0x036299,0xfff3cb,0x78f4da,.56,1.66,0],
  [0x301955,0xffbc6e,0xd97583,-.33,1.23,0],
  [0x180c24,0xff5220,0xd93022,.46,1.55,0],
  [0x010318,0x5673af,0x133b6c,-.26,.54,0],
  [0x0b0316,0xf79574,0xff9744,.34,.23,0],
);

export class Sky {
  constructor(scene) {
    this.scene = scene;

    this.uniforms = {
      uTop: { value: new THREE.Color(0x1c4b8f) },
      uMid: { value: new THREE.Color(0xc46b88) },
      uHorizon: { value: new THREE.Color(0xffbe74) },
      uSunColor: { value: new THREE.Color(0xfff6cf) },
      uSunGlow: { value: new THREE.Color(0xffa64d) },
      uSunSize: { value: 0.056 },
      uAurora: { value: 0 }, uDrift: { value: 0 }, uOrbit:{value:0},
      uSunDir: { value: new THREE.Vector3(0.14, 0.13, -1).normalize() },
    };
    this._target = null; this._from = null; this._blend = 1;

    const geo = new THREE.SphereGeometry(1650, 36, 24);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uMid, uHorizon, uSunColor, uSunGlow;
        uniform float uSunSize, uAurora, uDrift, uOrbit;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        ${skyNoise}
        // Point spread in angular coordinates. Each magnitude class has
        // different density, colour temperatures and subpixel falloff.
        vec3 starlight(vec2 p,float density,float threshold) {
          vec2 cell=p*density;
          vec2 id=floor(cell);
          float mag=hash21(id);
          vec2 uv=fract(cell)-.22-.56*vec2(hash21(id+32.),hash21(id-8.));
          float r2=dot(uv,uv);
          float bright=clamp((mag-threshold)/(1.-threshold),0.,1.);
          float pixel=clamp(length(fwidth(p))*.68,.00038,.0041);
          float width=min(.19,density*pixel*(.49+.47*bright));
          float core=exp(-r2/(width*width));
          float bloom=exp(-r2/(width*width*5.9));
          float spike=exp(-min(abs(uv.x),abs(uv.y))*188.-sqrt(r2)*19.);
          vec3 temp=mix(vec3(.49,.72,1.),vec3(1.,.96,.84),hash21(id+8.6));
          temp=mix(temp,vec3(1.,.56,.32),.7*smoothstep(.89,.998,hash21(id-24.)));
          return temp*bright*bright*(core*(.92+1.17*bright)+.14*bloom+.58*spike*step(.94,bright));
        }
        vec3 orbitalSky(vec3 d) {
          vec2 p=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
          vec2 q=vec2(p.x,p.y-.34*p.x-.22);
          float cloud=cloudField(q*vec2(4.,9.)+.002*uDrift);
          vec2 dustPos=q*vec2(7.,14.)+1.7*cloud;
          float dust=cloudField(dustPos*1.8+cloudField(dustPos));
          float haze=exp(-6.2*abs(q.y+.39*(cloud-.52)));
          float filaments=smoothstep(.25,.76,dust*cloud*1.73);
          vec3 nebula=mix(vec3(.07,.17,.52),vec3(.56,.135,.32),smoothstep(.37,.74,cloud));
          vec3 col=vec3(.003,.007,.029)+haze*nebula*(.1+filaments*.44);
          col+=mix(vec3(.15,.31,.63),vec3(.74,.52,.42),cloud)*pow(haze,3.)*dust*dust*.64;
          col*=1.-.66*haze*smoothstep(.54,.82,dust);
          vec2 spine=vec2(q.x,q.y+.18*(dust-.42)+.17*(cloud-.48));
          float lanes=cloudField(spine*vec2(13.,42.)+dust*1.7);
          float band=exp(-13.*abs(spine.y))*smoothstep(.24,.69,lanes);
          float knots=cloudField(spine*vec2(45.,76.)+cloud*2.);
          col+=vec3(.35,.32,.59)*band*(.18+1.22*knots)*haze;
          col*=1.-.72*smoothstep(.49,.76,dust)*haze*lanes;
          col+=starlight(p,31.,.964)*1.18+starlight(p+.74,84.,.921)*.89;
          col+=starlight(p,191.,.932)*(.26+.67*haze+band);
          col+=starlight(p-.38,252.,.91)*(.12+.63*band);
          bool eclipse=uOrbit>1.5;
          vec2 center=eclipse?vec2(.14,.21):vec2(-.17,-.53);
          float radius=eclipse?.138:.671;
          vec2 disk=(p-center)/radius;
          float r=length(disk);
          if(eclipse){
            vec2 arc=disk/max(r,.001);
            float ray=cloudField(arc*37.+uDrift*.04+disk*1.1);
            float radial=abs(r-1.);
            float spikes=.05+.26*pow(abs(arc.x),7.)*ray+.07*noise2(arc*8.);
            col+=vec3(.28,.15,.23)*exp(-radial*2.4)*ray;
            vec3 rim=vec3(1.,.34,.087)*(1.1+1.55*ray);
            col+=rim*exp(-radial/(spikes+.14*ray));
            float flare=cloudField(arc*vec2(83.,74.)+5.*ray+disk*2.);
            col+=vec3(.94,.32,.073)*pow(flare,2.)*exp(-radial*3.7)*(.45+spikes*3.);
            col+=vec3(1.,.82,.54)*exp(-radial*53.);
            col+=vec3(.83,.18,.32)*exp(-abs(disk.y-.13)*90.-abs(disk.x-.97));
            vec3 moon=vec3(disk,sqrt(max(0.,1.-r*r)));
            float relief=cloudField(moon.xy*5.+moon.z*2.1);
            float ejecta=cloudField(moon.xy*23.+relief*2.);
            vec3 face=vec3(.022,.014,.059)*(.29+relief+.65*ejecta);
            face+=vec3(.19,.053,.025)*pow(max(0.,moon.x*.81+moon.y*.58),6.)*relief;
            // Glancing light on the eclipse limb and a broken chromosphere.
            float flareArc=cloudField(arc*83.+vec2(.08*uDrift,1.3));
            float ridge=abs(r-1.015-.034*sin(arc.x*31.+arc.y*26.+uDrift*.14)*ray);
            col+=vec3(.93,.28,.096)*exp(-ridge*133.)*smoothstep(.42,.81,flareArc);
            face+=vec3(.16,.049,.031)*pow(min(r,1.),11.)*ejecta;
            col=mix(face,col,smoothstep(.976,1.,r));
          } else {
            float rim=abs(r-1.);
            if(r<1.){
              // Map the ocean, the rotating cloud deck and the terminator
              // over one sphere so surface features compress at the limb.
              vec3 n=vec3(disk,sqrt(max(0.,1.-r*r)));
              vec2 uv=vec2(atan(n.x,n.z),asin(n.y))*vec2(5.,6.);
              uv.x+=.011*uDrift;
              float landField=cloudField(uv+1.28*cloudField(uv*1.8));
              float watershed=cloudField(uv*11.+landField*3.);
              landField+=.087*(watershed-.5);
              float land=smoothstep(.51,.56,landField);
              vec3 ground=mix(vec3(.009,.064,.18),vec3(.033,.21,.32),landField);
              ground=mix(ground,mix(vec3(.14,.38,.29),vec3(.64,.56,.33),smoothstep(.54,.86,landField)),land);
              float coast=1.-smoothstep(.0,.046,abs(landField-.505));
              ground+=coast*vec3(.04,.22,.21);
              float ridge=smoothstep(.51,.76,watershed)*land;
              ground+=vec3(.36,.33,.31)*ridge;
              ground*=.82+.37*watershed;
              float day=smoothstep(-.18,.64,dot(n,normalize(vec3(.82,-.31,.55))));
              vec2 wind=uv*1.38+vec2(.019*uDrift,0.);
              vec2 cyclone=wind-vec2(2.5,8.7);
              float spin=3.7*exp(-dot(cyclone,cyclone)*.81);
              wind+=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*cyclone-cyclone;
              float cloudCover=cloudField(wind*.64);
              float storm=cloudField(wind*3.+cloudCover*4.);
              float wisps=cloudField(wind*17.+storm*3.);
              float vapour=smoothstep(.38,.75,storm*.50+cloudCover*.34+wisps*.16);
              float shadow=cloudField(wind*3.+cloudCover*4.+vec2(.14,-.17));
              ground*=1.-.41*smoothstep(.41,.65,shadow);
              ground+=vec3(.42,.31,.25)*pow(max(0.,dot(n,normalize(vec3(.49,.41,.76)))),46.)*(1.-land);
              float ice=smoothstep(.88,.99,n.y+.14*(landField-.5));
              ground=mix(ground,vec3(.71,.91,.99),ice*.77);
              float white=cloudField(wind*12.+storm*3.);
              vec3 air=mix(ground*(1.-.35*vapour),vec3(.78,.89,1.)*(.69+.65*white),vapour);
              col=air*(.045+.92*day)+vec3(.026,.081,.22)*(1.-n.z);
              col+=vec3(.12,.39,.77)*pow(1.-n.z,2.);
              col+=vec3(1.,.54,.23)*coast*step(.97,hash21(floor(uv*46.)))*(1.-day)*.73;
            }
            col+=vec3(.17,.56,1.)*(.54*exp(-rim*31.)+1.2*exp(-rim*158.));
          }
          return col;
        }
        void main() {
          vec3 dir = normalize(vDir);
          if (uOrbit>.5) {
            gl_FragColor=vec4(orbitalSky(dir),1.);
            return;
          }
          float h = clamp(dir.y, -0.14, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
          col = mix(col, uTop, smoothstep(0.18, 0.72, h));

          // Radiant atmospheric horizon scatter band
          float horizonBand = exp(-81.0*(h-.02)*(h-.02));
          col = mix(col, uSunGlow, horizonBand * 0.22);

          float d = distance(dir, uSunDir);
          if (uSunSize > 0.001) {
            float disc = 1.0 - smoothstep(uSunSize * 0.80, uSunSize, d);
            float halo = pow(clamp(1.0 - d * 1.75, 0.0, 1.0), 3.6);
            float outerGlow = pow(clamp(1.0 - d * 0.62, 0.0, 1.0), 3.6);
            col = mix(col, uSunGlow, halo * 0.69 + outerGlow * 0.15);
            col = mix(col, uSunColor, disc);
          } else {
            float halo = pow(clamp(1.0 - d * 0.85, 0.0, 1.0), 3.6);
            col = mix(col, uSunGlow, halo * 0.35);
          }

          if (uAurora>0. && h>0.) {
            float a=atan(dir.x,-dir.z);
            float crest=.23+.081*sin(a*5.+uDrift)+.031*cos(a*11.-uDrift);
            float dy=h-crest;
            float sheet=smoothstep(-.028,.01,dy)*exp(-max(0.,dy)*7.);
            float ripple=cloudField(vec2(a*17.+dy*2.,dy*6.+uDrift*.14));
            float rays=.41+.53*ripple+.18*sin(a*162.+ripple*9.+uDrift)+.11*cos(a*81.-uDrift);
            col+=mix(vec3(.1,.9,.93),vec3(.62,.22,.99),smoothstep(0.,.16,dy))*uAurora*sheet*rays;
          }
          if(uAurora>1. && h>0.){
            float a=atan(dir.x,-dir.z);
            float fold=a+.08*sin(8.*a-uDrift*.4)+.025*sin(24.*a+uDrift);
            fold+=.045*noise2(vec2(a*34.+h,uDrift));
            float t=h-.15-.06*sin(fold*6.+uDrift*.55);
            float curtain=smoothstep(-.01,.012,t)*exp(-max(0.,t)*12.);
            float strand=.70+.21*sin(fold*171.+4.*h)+.09*cos(fold*370.-uDrift);
            col+=smoothstep(1.,1.3,uAurora)*vec3(.02,.72,.48)*curtain*strand;
          }
          if(h>.015) {
            // Wind stretches the upper cirrus over the lower cloud banks.
            vec2 p=vec2(atan(dir.x,-dir.z),h);
            float dark=1.-smoothstep(.035,.31,dot(uTop,vec3(.21,.72,.07)));
            float night=smoothstep(.04,.39,h)*dark*mix(.067,1.,smoothstep(.86,.995,dark));
            col+=(starlight(p,58.,.94)+starlight(p,134.,.943)*.63)*night;
            if(uAurora>.1) {
              float dust=cloudField(p*vec2(6.,24.)+.57);
              float band=exp(-13.*abs(h-.33+.19*p.x+.11*dust));
              col+=vec3(.095,.136,.27)*night*band*dust;
              col+=starlight(p,224.,.93)*night*(.22+.61*band);
            }
            vec2 wind=dir.xz/(h+.11)*vec2(1.78,4.8)+vec2(.041*uDrift,0.);
            float w=cloudField(wind*.51);
            float lace=cloudField(wind+vec2(w,w*.6)*2.45);
            float cover=smoothstep(.39,.76,.65*lace+.35*w);
            vec3 cirrus=mix(uMid*.41,uSunGlow*.77+vec3(.36),.42+.51*lace);
            // Sheared ice wisps and forward scattering at cloud edges.
            float thread=noise2(wind*vec2(1.8,9.)+vec2(w,lace*5.));
            float torn=smoothstep(.22,.71,thread*.45+lace*.55);
            float fringe=cover*(1.-cover)*4.*torn;
            float rays=noise2(normalize(dir.xz-uSunDir.xz+.0001)*12.+w*1.8);
            float sunward=exp(-d*4.9);
            cirrus+=vec3(.108,.115,.127)*(thread-.42)+uSunGlow*fringe*(.093+.4*sunward);
            col=mix(col,cirrus,cover*(.57-.31*dark)*smoothstep(.015,.12,h)*(.74+.38*torn));
            col+=uSunGlow*sunward*(.28+.5*cover+.41*rays*(1.-cover));
          }
          // Subtle painterly grain so smooth gradients never band
          col += (fract(sin(dot(dir.xy, vec2(12.9898,78.233))) * 43758.5453) - 0.5) * 0.009;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -100;
    scene.add(this.dome);

    this._initPhotoSky();
    this._buildPlanetAndHorizon();
    this._buildClouds();
  }

  _initPhotoSky() {
    this.skyLoader = new RGBELoader();
    this.skyPaths = {
      sky_sea: './assets/skyboxes/sea_harbour_sunset_1k.hdr',
      sky_day: './assets/skyboxes/gorge_valley_1k.hdr',
      sky_sunset: './assets/skyboxes/ember_industrial_sunset_1k.hdr',
      sky_desert: './assets/skyboxes/dune_goegap_1k.hdr',
    };
    const geo = new THREE.SphereGeometry(1560, 40, 28);
    this.photoDomes = [];
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        side: THREE.BackSide, transparent: true, opacity: 0,
        depthWrite: false, fog: false, toneMapped: true, color: 0xf5f0ea,
      });
      // The photographic sun can exceed display white by orders of magnitude.
      // Keep the HDR original for reflections, but limit its backdrop contribution.
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\ndiffuseColor.rgb = min(diffuseColor.rgb, vec3(.93));');
      };
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = -99;
      m.frustumCulled = false;
      m.userData = { op: 0, dur: 2.5, key: null };
      m.visible = false;
      this.scene.add(m);
      this.photoDomes.push(m);
    }
    this._photoFront = 0;
  }

  /** Sci-fi Lylat sky signature: giant hazy ringed planet in upper-right sky + mountain horizon ridge */
  _buildPlanetAndHorizon() {
    this.skyDecor = new THREE.Group();
    this.skyDecor.renderOrder = -95;

    this._moonAngle = .5;
    this.giant = gasGiant(this.uniforms);
    this.skyDecor.add(this.giant.root);

    const fleet=convoy(this.uniforms.uDrift);
    this.fleetGroup=fleet.root;
    this.fleetMat=fleet.material;
    this.skyDecor.add(this.fleetGroup);

    // Distant sculpted 3-layer shaded panoramic mountain ranges (alpine snow peaks, coastal headlands, volcanic spires, desert mesas!)
    this.mountainUniforms = {
      uClock:this.uniforms.uDrift,
      uBase: { value: new THREE.Color(0x524b6b) },
      uMid: { value: new THREE.Color(0x7e6d88) },
      uPeak: { value: new THREE.Color(0xf6c9a0) },
      uSunColor: { value: new THREE.Color(0xffd699) },
      uHorizon: { value: new THREE.Color(0xffbe74) },
      uSunDir: { value: new THREE.Vector3(0.14, 0.28, -1).normalize() },
      uSnowLine: { value: 0.72 },
    };
    const makeMountainLayer = ({ r, h, yPos, segs, f1, f2, f3, seed, notchWidth, notchDepth, opacity, haze, renderOrder }) => {
      const geo = new THREE.CylinderGeometry(r, r - 76, h, segs*4, 20, true);
      const pos = geo.attributes.position;
      const elev = new Float32Array(pos.count);
      const ridge = (t) => 1.0 - Math.abs(Math.sin(t));
      for (let i = 0; i < pos.count; i++) {
        const y0 = pos.getY(i);
        const yn = (y0 / h) + 0.5; // 0 = base, 1 = ridge crest
        const x = pos.getX(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        // Warp the watershed rather than repeating the same sawtooth
        // around the horizon. Integer angular frequencies meet at the seam.
        const slope=a+.049*Math.sin(5*a+seed)+.018*Math.sin(11*a-2*seed);
        const shoulder=ridge(slope*f1+seed);
        const basin=.5+.5*Math.sin(3*a+seed*2.1);
        const spine=slope*f2+seed*2.1+.68*Math.sin(a*7+yn*1.2);
        const saddle=.5+.5*Math.cos(spine*2);
        const ridgelet=ridge(slope*f3+seed*3.7+.7*Math.cos(yn*2.4+13*a));
        const talus=saddle*(.55+.45*basin);
        const buttress=.47*shoulder+.18*talus+.14*ridgelet+.15*basin;
        const frontNotch=1-Math.exp(-Math.pow(Math.cos(a)*notchWidth,2))*notchDepth;
        const peak=.09*ridge(67*slope+seed)+.032*ridge(139*slope-3*seed);
        const profile=(.644+1.17*buttress+peak)*(.5+.5*frontNotch);
        // Branching gullies descend diagonally then widen into talus fans.
        const shelf=yn*(1-yn);
        const gully=44*slope+1.2*Math.sin(8*a+seed)+.93*yn+yn*yn*Math.sin(13*a);
        const ribs=ridge(gully)+.45*ridge(gully*2+yn*2.4)+.19*ridge(gully*4-yn);
        const cleft=Math.pow(ridge(gully+yn*.68),4);
        // Split the summit into neighbouring teeth. Continue the split
        // downslope as a paired buttress and a recessed avalanche chute.
        const tooth=ridge(29*slope+seed+ridgelet)-.48;
        const chute=ridge(29*slope+seed-.57*yn+saddle)**3;
        const sculptedY=-h*.5+h*(yn*profile+.26*shelf*(ribs-.53)
          +yn*yn*(.061*(ridgelet-.42)-.077*cleft+.082*tooth)-.11*shelf*chute);
        const spur=-(1-yn)*(62*talus+32*Math.sin(a*f2+yn*3.1))
          -134*ribs*(shelf+.12)-22*yn*(ridgelet-cleft)+67*chute*shelf;
        const lenXZ = Math.hypot(x, z) || 1;
        pos.setX(i, x + (x / lenXZ) * spur);
        pos.setZ(i, z + (z / lenXZ) * spur);
        pos.setY(i, sculptedY);
        elev[i] = Math.min(1.0, Math.max(0.0, yn * profile * .68));
      }
      geo.setAttribute('aElev', new THREE.BufferAttribute(elev, 1));
      geo.computeVertexNormals();
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uClock:this.mountainUniforms.uClock,
          uBase: this.mountainUniforms.uBase,
          uMid: this.mountainUniforms.uMid,
          uPeak: this.mountainUniforms.uPeak,
          uSunColor: this.mountainUniforms.uSunColor,
          uHorizon: this.mountainUniforms.uHorizon,
          uSunDir: this.mountainUniforms.uSunDir,
          uSnowLine: this.mountainUniforms.uSnowLine,
          uHaze: { value: haze },
          uOpacity: { value: opacity },
          uYPos: { value: yPos },
        },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        vertexShader: /* glsl */`
          attribute float aElev;
          uniform float uYPos;
          varying float vElev;
          varying float vRelY;
          varying vec3 vNorm;
          varying vec3 vDir;
          varying float vAngle;
          void main() {
            vElev = aElev;
            vRelY = position.y + uYPos;
            vNorm = normalize(-normal);
            vDir = normalize(vec3(position.x, position.y + uYPos, position.z));
            vAngle = atan(position.z, position.x);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uBase, uMid, uPeak, uSunColor, uHorizon, uSunDir;
          uniform float uSnowLine, uHaze, uOpacity, uClock;
          ${skyNoise}
          varying float vElev;
          varying float vRelY;
          varying vec3 vNorm;
          varying vec3 vDir;
          varying float vAngle;
          void main() {
            vec3 N = normalize(vNorm);
            vec3 L = normalize(uSunDir);
            // Crisp cel-painterly ridge lighting + backlit sunset rim glow near the sun!
            float ndl = dot(N, normalize(vec3(L.x+.69,.38,.07))) * 0.5 + 0.5;
            float sunStep = smoothstep(0.21, 0.82, ndl);
            float backlit = pow(max(dot(normalize(vDir), L), 0.0), 5.0);
            // Subtle geological horizontal strata & vertical gully veins across mountain slopes
            float strata = sin(vRelY * 0.14 + sin(vAngle * 18.0) * 1.6) * 0.5 + 0.5;
            float gully = sin(vAngle * 64.0 + vRelY * 0.05) * 0.5 + 0.5;
            vec3 rockCol = mix(uBase, uMid, smoothstep(10.0, 150.0, vRelY));
            vec2 map=vec2(vAngle*57.,vRelY*.026);
            float flutes=cloudField(map+vElev);
            float erosion=cloudField(map*vec2(4.2,2.3)+flutes*2.);
            float vein=smoothstep(.31,.69,erosion*.77+flutes*.23);
            vec2 scar=vec2(map.x*11.+.52*map.y+flutes*1.71,map.y*3.1);
            float ravine=cloudField(scar+erosion*.83);
            float spurLight=smoothstep(.31,.72,ravine+.27*(erosion-.46));
            // Fine rock faces catch light independently of their parent
            // facet. Fade subpixel ledges before they shimmer in a bank.
            float relief=vein+.52*ravine+.16*strata;
            vec2 grade=vec2(dFdx(relief),dFdy(relief));
            float detail=1.-smoothstep(.19,.87,length(fwidth(map)));
            float ledge=clamp(dot(grade,vec2(-.86,.62)),-.45,.45)*detail;
            rockCol *= .46 + strata*.05+gully*.038+flutes*.32+vein*.31+spurLight*.36;
            // Warm directional sunlight & atmospheric shadow contrast
            float skylight=smoothstep(.22,.81,sunStep*.64+.36*vein+.43*ledge);
            rockCol = mix(rockCol * vec3(.32,.48,.63), rockCol * .92 + uSunColor*.14, skylight);
            rockCol += uSunColor*backlit*(.09+.19*smoothstep(.48,.99,vElev));
            // Altitude snow peaks / sunlit sandstone crowns / glowing volcanic ridge crests
            float snowLine=vElev+.17*(spurLight-.56)+.32*(flutes-.51)+.26*(erosion-.5)+.14*N.y;
            float snowMask=smoothstep(uSnowLine+.095,uSnowLine+.29,snowLine)*smoothstep(40.,112.,vRelY);
            snowMask*=.32+.68*smoothstep(.31,.63,vein+.41*N.y);
            vec3 ice=mix(uPeak*vec3(.11,.23,.36),mix(uPeak,uSunColor,.19),skylight);
            rockCol = mix(rockCol,ice,snowMask*(.63+.22*erosion+.15*spurLight));
            // Snow and scree collect inside steep gullies. Let the
            // opposite wall catch a soft wash of the horizon colour.
            float cleft=1.-smoothstep(.039,.17,abs(ravine-.49+.091*(erosion-.5)));
            float notch=detail*cleft*(1.-sunStep)*smoothstep(.16,.81,vElev);
            rockCol=mix(rockCol,rockCol*vec3(.48,.62,.81)+.047*uHorizon,.76*notch);
            float grit=(1.-snowMask)*smoothstep(.32,.87,snowLine)*detail;
            rockCol+=ice*grit*.15*smoothstep(.44,.77,ravine)*spurLight;
            // Wind draws spindrift over a saddle at a different rate
            // from the mist pooled at the foot of the mountain.
            float curl=noise2(vDir.xz*17.4+vec2(uClock*.22,uClock*.06));
            float ribbon=exp(-.0034*pow(abs(vRelY-79.-38.*flutes-25.*curl),2.));
            float spindrift=exp(-.0013*pow(abs(vRelY-174.-69.*curl),2.));
            rockCol=mix(rockCol,uHorizon,.17*spindrift*curl*(1.-snowMask));
            float pool=1.-smoothstep(36.,127.,vRelY+51.*(flutes-.59)+13.*erosion);
            float saddleMist=(1.-smoothstep(49.,150.,vRelY-28.*flutes))*(1.-sunStep);
            float haze=clamp(.23*ribbon*erosion+.29*pool*(1.-skylight)+.16*saddleMist,0.,.59);
            rockCol=mix(rockCol,mix(uHorizon,uPeak,.19),haze);
            rockCol+=uSunColor*max(0.,ledge)*.14*(.3+.7*skylight);
            // Atmospheric aerial perspective + misty valley base anchored right at horizon y=0..80
            float valleyMist = 1.0 - smoothstep(-8.0, 82.0, vRelY);
            vec3 col = mix(rockCol, uHorizon, clamp(uHaze*.48 + valleyMist*.73, 0.0, 0.94));
            float alpha = uOpacity * smoothstep(-30.0, 12.0, vRelY);
            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = yPos;
      mesh.renderOrder = renderOrder;
      return { mesh, mat };
    };

    const farMtn = makeMountainLayer({ r: 1470, h: 270, yPos: 44, segs: 192, f1: 5, f2: 13, f3: 27, seed: 0.6, notchWidth: 2.8, notchDepth: 0.68, opacity: 0.86, haze: 0.44, renderOrder: -96 });
    const midMtn = makeMountainLayer({ r: 1360, h: 180, yPos: 26, segs: 176, f1: 7, f2: 17, f3: 33, seed: 2.1, notchWidth: 2.5, notchDepth: 0.74, opacity: 0.82, haze: 0.26, renderOrder: -95 });
    const nearMtn = makeMountainLayer({ r: 1245, h: 112, yPos: 12, segs: 160, f1: 9, f2: 21, f3: 39, seed: 4.3, notchWidth: 2.3, notchDepth: 0.82, opacity: 0.76, haze: 0.14, renderOrder: -94 });
    this.mountainRanges = [farMtn, midMtn, nearMtn];
    this.horizonMat = { color: new THREE.Color(0x7e6d88) };
    this.skyDecor.add(farMtn.mesh, midMtn.mesh, nearMtn.mesh);

    this.scene.add(this.skyDecor);
  }

  // Keep one HDR panorama, plus the fading predecessor during a transition.
  // A late load fills its own DataTexture and cannot replace a newer dome.
  _retirePhoto(dome) {
    dome.visible = false;
    dome.userData.key = null;
    dome.userData.op = dome.material.opacity = 0;
    if (dome.material.map) {
      dome.material.map.dispose();
      dome.material.map = null;
      // The cached uniforms also reference the decoded HDR pixels.
      dome.material.dispose();
    }
  }

  releasePhotos() {
    for (const dome of this.photoDomes) this._retirePhoto(dome);
  }

  setPhoto(key, dur = 2.5, opacity = 0.22) {
    if (!this.skyPaths[key]) return;
    const front = this.photoDomes[this._photoFront];
    if (front.userData.key === key) {
      front.userData.op = opacity * .52;
      return;
    }
    const back = this.photoDomes[this._photoFront ^ 1];
    if (back.userData.key !== key) {
      this._retirePhoto(back);
      const map = this.skyLoader.load(this.skyPaths[key]);
      map.mapping = THREE.EquirectangularReflectionMapping;
      map.colorSpace = THREE.LinearSRGBColorSpace;
      map.anisotropy = 4;
      back.material.map = map;
      back.material.needsUpdate = true;
      back.userData.key = key;
    }
    back.userData.op = opacity * .52;
    front.userData.op = 0;
    front.userData.dur = back.userData.dur = Math.max(dur, .001);
    this._photoFront ^= 1;
  }

  _buildClouds() {
    this.weather = cumulus(this.uniforms);
    this.scene.add(this.weather.group);
  }

  setZone(zone, dur = 2.5) {
    const s = zone.sky;
    const mtnPresets = {
      ice:   { base: 0x192256, mid: 0x356396, peak: 0xc5feff, snow: .53 },
      sea:   { base: 0x2b4363, mid: 0x655e7c, peak: 0xffc494, snow: 0.76 },
      gorge: { base: 0x2f5e64, mid: 0x608a7e, peak: 0xf4fbff, snow: 0.62 },
      jade:  { base: 0x163e50, mid: 0x4b8077, peak: 0xb0c88c, snow: 0.83 },
      mesa:  { base: 0x573349, mid: 0xbd6c43, peak: 0xffd7a9, snow: 0.76 },
      ember: { base: 0x261529, mid: 0x612a3b, peak: 0xff823e, snow: 0.70 },
      dune:  { base: 0x7b5239, mid: 0xc28a54, peak: 0xfae3b4, snow: 0.74 },
    };
    const mp = mtnPresets[zone.id==='rift'?'ember':zone.id] ?? mtnPresets.dune;
    this._from = this._snapshot();
    this._target = {
      top: new THREE.Color(s.top), mid: new THREE.Color(s.mid), horizon: new THREE.Color(s.horizon),
      sun: new THREE.Color(s.sun), glow: new THREE.Color(s.sunGlow), size: s.sunSize,
      dir: new THREE.Vector3(...(zone.sun.pos)).normalize().setY(Math.max(zone.sky.sunY, 0.02)).normalize(),
      cloudTint: new THREE.Color(s.cloudTint), cloudOp: Math.min(.9,s.clouds*.92+.074),
      planet: new THREE.Color(s.planet ?? 0xc8c0e4),
      planetRing: new THREE.Color(s.planetRing ?? 0xffe0b8),
      horizonRidge: new THREE.Color(zone.fog?.color ?? s.mid).lerp(new THREE.Color(zone.rock?.base ?? 0x334455), 0.35),
      mtnBase: new THREE.Color(mp.base),
      mtnMid: new THREE.Color(mp.mid),
      mtnPeak: new THREE.Color(mp.peak),
      snowLine: mp.snow,
    };
    this._blend = dur <= 0 ? 1 : 0;
    this._dur = Math.max(dur, 0.0001);
    if (dur <= 0) this._apply(this._target);
    if (zone.skyImage) this.setPhoto(zone.skyImage, dur <= 0 ? 0.4 : dur, zone.photoOpacity ?? 0.2);
  }

  setStage(wave) {
    const [zenith,horizon,mist,azimuth,relief,aurora]=vistas[wave]??vistas[1];
    const target=this._target;
    const overcast=new THREE.Color(mist);
    this.uniforms.uOrbit.value=wave===26?2:wave===25?1:0;
    this.skyDecor.visible=wave<25;
    this.weather.group.visible=wave<25;
    this.weather.setWeather(wave);
    this.giant.root.visible=wave!==22;
    // Climate ids in the gasGiant shader: 0 ringed, 1 ocean, 2 rock, 3 ice.
    const climate=[0,0,1,2,1,0,1,2,2,0,1,2,0,0,2,1,0,3,0,3,1,0,1,2,0][wave]??0;
    this.giant.climate.value=climate;
    this.giant.rings.visible=climate===0;
    this.giant.phase.value=.19+.63*Math.cos(wave*1.81);
    this.weather.group.rotation.y=.17*Math.sin(wave*2.1);
    this.weather.group.scale.y=.91+.21*Math.cos(wave*.71);
    const dusk=wave>=13 && wave<=21 || wave===12 || wave===9;
    target.top.setHex(zenith);
    target.horizon.setHex(horizon);
    target.mid.lerp(new THREE.Color(zenith),dusk ? .84 : .29);
    target.cloudTint.lerp(overcast,dusk ? .57 : .3);
    target.cloudOp*=wave===5||wave===6||wave===22?.65:.88;
    target.horizonRidge.lerp(overcast,.42);
    target.planet.lerp(overcast,.26);
    target.glow.lerp(overcast,.46);
    target.size*=dusk ? .58 : 1;
    target.aurora=aurora;
    const root=this.giant.root;
    root.position.set(1340*Math.sin(azimuth),452+34*Math.cos(wave*1.7),-1340*Math.cos(azimuth));
    // Reserve some clear sky around the limb. Only low cloud is left in
    // front of each planet, retaining the scale cue of an intervening bank.
    for (const cloud of this.weather.group.children) {
      const az=Math.atan2(cloud.position.x,-cloud.position.z)-this.weather.group.rotation.y;
      const cover=Math.max(0,1-Math.abs(az-azimuth)/.5);
      cloud.userData.altitude??=cloud.position.y;
      cloud.position.y=cloud.userData.altitude*(1-.42*cover);
      cloud.userData.h??=cloud.scale.y;
      cloud.scale.y=cloud.userData.h*(1-.55*cover);
    }
    root.lookAt(0,0,0);
    root.scale.setScalar(.86+.057*(wave%5)+(climate===1?.09:0));
    for (const [index,range] of this.mountainRanges.entries()) {
      range.mesh.scale.y=relief*(1-index*.04);
      range.mesh.rotation.y=.06*Math.sin(wave+index);
    }
    if (this._blend===1) this._apply(target);
  }

  _snapshot() {
    const u = this.uniforms;
    const mu = this.mountainUniforms;
    return {
      top: u.uTop.value.clone(), mid: u.uMid.value.clone(), horizon: u.uHorizon.value.clone(),
      sun: u.uSunColor.value.clone(), glow: u.uSunGlow.value.clone(), size: u.uSunSize.value,
      dir: u.uSunDir.value.clone(), aurora:u.uAurora.value,
      cloudTint: this.weather.tint.clone(), cloudOp: this.weather.alpha.value,
      planet: this.giant.planet.clone(),
      planetRing: this.giant.belt.clone(),
      horizonRidge: this.horizonMat.color.clone(),
      mtnBase: mu.uBase.value.clone(),
      mtnMid: mu.uMid.value.clone(),
      mtnPeak: mu.uPeak.value.clone(),
      snowLine: mu.uSnowLine.value,
    };
  }

  _apply(t, f = null, k = 1) {
    const u = this.uniforms;
    const mix = (a, b) => a.clone().lerp(b, k);
    u.uTop.value.copy(f ? mix(f.top, t.top) : t.top);
    u.uMid.value.copy(f ? mix(f.mid, t.mid) : t.mid);
    u.uHorizon.value.copy(f ? mix(f.horizon, t.horizon) : t.horizon);
    u.uSunColor.value.copy(f ? mix(f.sun, t.sun) : t.sun);
    u.uSunGlow.value.copy(f ? mix(f.glow, t.glow) : t.glow);
    u.uSunSize.value = f ? f.size + (t.size - f.size) * k : t.size;
    u.uAurora.value=f ? f.aurora+((t.aurora??0)-f.aurora)*k : t.aurora??0;
    u.uSunDir.value.copy(f ? mix(f.dir, t.dir).normalize() : t.dir);
    this.giant.planet.copy(f ? mix(f.planet, t.planet) : t.planet);
    this.giant.belt.copy(f ? mix(f.planetRing, t.planetRing) : t.planetRing);
    const hr = f ? mix(f.horizonRidge, t.horizonRidge) : t.horizonRidge;
    this.horizonMat.color.copy(hr);
    if (this.mountainUniforms) {
      const mu = this.mountainUniforms;
      mu.uBase.value.copy(f ? mix(f.mtnBase, t.mtnBase) : t.mtnBase);
      mu.uMid.value.copy(f ? mix(f.mtnMid, t.mtnMid) : t.mtnMid);
      mu.uPeak.value.copy(f ? mix(f.mtnPeak, t.mtnPeak) : t.mtnPeak);
      mu.uSunColor.value.copy(u.uSunGlow.value);
      mu.uHorizon.value.copy(u.uHorizon.value);
      mu.uSunDir.value.copy(u.uSunDir.value);
      mu.uSnowLine.value = f ? f.snowLine + (t.snowLine - f.snowLine) * k : t.snowLine;
    }
    if (this.fleetMat) this.fleetMat.color.copy(hr).multiplyScalar(0.85);
    this.weather.tint.copy(f ? mix(f.cloudTint, t.cloudTint) : t.cloudTint);
    this.weather.alpha.value = f ? f.cloudOp + (t.cloudOp - f.cloudOp) * k : t.cloudOp;
  }

  update(dt, camera) {
    if (this._target && this._blend < 1) {
      this._blend = Math.min(1, this._blend + dt / this._dur);
      this._apply(this._target, this._from, this._blend * this._blend * (3 - 2 * this._blend));
    }
    this.uniforms.uDrift.value+=dt*.19;
    this.dome.position.copy(camera.position);
    this.skyDecor.position.set(camera.position.x, camera.position.y * 0.15, camera.position.z);
    this.giant.world.rotation.y += dt * .018;
    this.giant.orbit.children[0].position.set(-429 * Math.cos(this._moonAngle),
      429 * Math.sin(this._moonAngle), 14);
    // At superior conjunction the planet occults the moon.
    this.giant.orbit.children[0].visible=Math.sin(this._moonAngle)>0 || Math.abs(Math.cos(this._moonAngle))>.42;
    this._moonAngle += dt * .013;
    if (this.fleetGroup) {
      this.fleetGroup.position.y=9*Math.sin(this.uniforms.uDrift.value*.48);
      this.fleetGroup.rotation.z=.023*Math.sin(this.uniforms.uDrift.value*.72);
      this.fleetGroup.position.x += dt * 3.8;
      if (this.fleetGroup.position.x > 1100) this.fleetGroup.position.x = -750;
    }
    for (const m of this.photoDomes) {
      m.position.copy(camera.position);
      const u = m.userData;
      if (!m.material.map) continue;
      const step = dt / u.dur;
      m.material.opacity += Math.sign(u.op - m.material.opacity) * Math.min(step, Math.abs(u.op - m.material.opacity));
      if (u.op === 0 && m.material.opacity === 0) this._retirePhoto(m);
      else m.visible = !!m.material.map.image?.data;
    }
    for (const c of this.weather.group.children) {
      c.position.x += c.userData.drift * dt;
      if (c.position.x > 1550) c.position.x = -1550;
    }
  }
}
