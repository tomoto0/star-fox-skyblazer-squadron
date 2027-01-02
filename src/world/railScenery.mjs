import * as T from 'three';
import { reliefMap } from './bedrock.mjs';
import { buildSkyline, buildForecourt } from './sceneryForms.mjs';

// Distances are measured along the same rail as the terrain. Each headland
// moves as a unit, even when a blade, cloud or waterfall spans its boundary.
// A cycle ends entirely behind the chase camera; the next silhouette grows
// out of distant haze, not across the near edge of the frame.
const bands = {
  surface: { speed: 1,    depth: 310,  end: 74,  rise: 55 },
  near:    { speed: 1,    depth: 1040, end: 190, rise: 210 },
  middle:  { speed: .53,  depth: 1490, end: 225, rise: 310 },
  far:     { speed: .175, depth: 2090, end: 265, rise: 425 },
};
const capacity = 18;

function material(poses) {
  return new T.ShaderMaterial({
    name: 'Sunlit flanks', side: T.DoubleSide, vertexColors: true,
    uniforms: {
      pose: { value: poses }, time: { value: 0 }, mineral: reliefMap,
      mist: { value: new T.Color() }, horizon: { value: new T.Color() },
      sunlight: { value: new T.Vector3(.32,.45,-1) },
    },
    vertexShader: `
      uniform vec4 pose[${capacity}];
      uniform float time;
      attribute vec2 rail;
      varying vec3 local, tint;
      varying vec2 detail;
      varying float depth, kind;
      void main() {
        vec4 anchor = pose[int(rail.x)];
        vec3 p = position;
        kind = rail.y;
        detail = uv;
        tint = color;
        if (kind == 1.) {
          // Breaker lips roll over the crest, rather than bobbing rigidly.
          float phase = time*2.2 + .34*p.x + rail.x*2.3;
          p.y += .18*sin(phase)*uv.y;
          p.z += .33*cos(phase)*uv.y;
        } else if (kind == 5.) {
          // UV is the true spindle-relative blade section. Twist the vanes
          // in their tilted plane without moving the axle or the footings.
          float a = time*(.48+.08*mod(rail.x,3.)) + 2.47*rail.x;
          vec2 d = mat2(cos(a),sin(a),-sin(a),cos(a))*uv;
          p += vec3(.954*d.x,d.y,.30*d.x);
        } else if (kind == 6.) {
          float gust = time*1.35 + .041*p.y + .037*p.x + rail.x;
          p.x += 6.*uv.y*sin(gust);
          p.y += 3.*uv.y*cos(.53*gust);
        }
        local = p;
        vec4 eye = modelViewMatrix*vec4(anchor.xyz + anchor.w*p,1.);
        depth = -eye.z;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec3 mist, horizon, sunlight;
      uniform sampler2D mineral;
      varying vec3 local, tint;
      varying vec2 detail;
      varying float depth, kind;
      void main() {
        // Two filtered taps from the existing bedrock atlas, one at the scale
        // of whole formations and one for their surface relief. Both are local.
        vec2 stone = vec2(local.x+.62*local.z, local.y+.12*local.x);
        vec2 st = stone*vec2(.0024,.0031);
        if (kind > .5 && kind < 1.5) st = detail*vec2(.82,.095) + vec2(.031,-.046)*time;
        if (kind > 1.5 && kind < 3.5) st = detail*vec2(.43,.22) - vec2(0.,time*.083);
        if (kind > 5.5 && kind < 6.5) st -= vec2(.044,.027)*time;
        vec4 grain = texture2D(mineral, st);
        vec4 seams = texture2D(mineral, st*3.6 + grain.rg*.067);
        vec3 normal = cross(dFdx(local),dFdy(local));
        normal *= inversesqrt(max(.0000001,dot(normal,normal)));
        vec3 key = normalize(vec3(sunlight.x+.37,sunlight.y+.43,.26));
        float day = smoothstep(-.58,.92,dot(normal,key));
        float rim = 1.-abs(normal.z);
        vec3 col = tint*(.32 + .79*day + .13*rim);
        col += vec3(.012,.021,.044)*(1.-day);
        if (kind < .5 || (kind > 7.5 && kind < 8.5)) {
          float ledge = smoothstep(.26,.76,grain.b+.53*(grain.r-.5)+.41*(seams.r-.5));
          float fissure = smoothstep(.01,.16,grain.g+.08*(seams.b-.5));
          float strata = sin(.68*stone.y+grain.r*9.+seams.r*3.);
          col *= (.31+.38*grain.r+.42*fissure+.28*ledge+.17*strata)*(.6+.72*seams.b);
          if (kind > 7.5) {
            // The flow branches on the actual cone. No detached ribbon can
            // hang in the sky when a pilot is viewing the caldera side-on.
            float t = detail.y;
            float fault = abs(abs(detail.x+.12*sin(22.*t)+.21*(grain.r-.5))-.36-.14*sin(t*13.));
            float hot = 1.-smoothstep(.01,.054+.044*seams.r,fault);
            float run = .68+.25*sin(t*56.+3.7*time+grain.b*5.)+.25*grain.r;
            col += vec3(1.3,.14,.018)*run*max(hot,smoothstep(.93,.995,t));
            col += vec3(.8,.32,.026)*hot*hot*seams.r;
          }
        } else if (kind < 1.5) {
          float peak = detail.y + .32*grain.r + .23*seams.r;
          float lace = smoothstep(1.13,1.32,peak+.18*grain.g);
          col = mix(tint*vec3(.17,.54,.68),vec3(.83,.97,1.),lace);
          col *= .58+.68*seams.b+.42*grain.g;
        } else if (kind < 3.5) {
          float flow = sin(34.*detail.y-7.*time+4.*grain.r+detail.x*3.);
          float strands = smoothstep(.24,.71,grain.g+.53*seams.r);
          col = tint*(.14+.54*grain.r+.71*strands+.23*flow);
        } else if (kind < 4.5) {
          col = tint*(.92+.24*sin(.047*stone.x+.082*stone.y-1.8*time));
        } else if (kind < 5.5) {
          col = tint*(.89+.36*day);
        } else if (kind < 6.5) {
          col = mix(col,tint,.43*grain.r)*(.19+.78*seams.r+.57*grain.b);
        } else if (kind > 8.5) {
          // Raised rails, dark panel seams and recessed service bays.
          vec2 cell = vec2(stone.x*.084,local.y*.123);
          vec2 edge = abs(fract(cell)-.5);
          float line = smoothstep(.32,.47,max(edge.x,edge.y));
          float fade = 1.-smoothstep(.45,1.2,length(fwidth(cell)));
          col *= (.47+.4*grain.r+.36*seams.r)*(1.-.71*line*fade);
          col += vec3(.08,.13,.19)*seams.g*(1.-line)*fade;
        } else {
          col *= .39+.51*grain.b+.42*grain.r+.24*seams.g;
        }
        float air = smoothstep(282.,1910.,depth);
        vec3 haze = mix(mist,horizon,.11+.12*day);
        col = mix(col,haze,.59*air);
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A single additional indexed draw. The former terrain Group and its
// underlay mesh become one mesh with two material groups. This also keeps
// the count of Three r166 UUIDs (and hence Math.random calls) unchanged.
// The original horizontal sheet retains its own material, UVs and bounds.
export class RailScenery {
  constructor(underlayMaterial) {
    this.poses = new Float32Array(4*capacity);
    this.material = material(this.poses);
    this.mesh = new T.Mesh(new T.BufferGeometry(), [underlayMaterial, this.material]);
    this.mesh.name = 'Campaign horizon';
    this.mesh.userData.noCollide = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1; // Let nearer course surfaces reject covered fragments.
    this.blocks = [];
    this.tier = 3;
    this.travel = 0;
  }

  reflectSky(sky) {
    this.material.uniforms.horizon = sky.uHorizon;
    this.material.uniforms.sunlight = sky.uSunDir;
  }

  setStage(wave, zone) {
    this.clearGeometry();
    if (!zone) return;
    const surface = this.mesh.material[0];
    surface.visible = !zone.water && !zone.frontier;
    const u = this.material.uniforms;
    u.mist.value.setHex(zone.fog.color);
    this.travel = u.time.value = 0;
    const g = new Batch(this.blocks);
    const side = [2,4,6,8,10,12,13,16,18,19,23,25].includes(wave) ? 1 : -1;
    const offset = 33*Math.sin((wave-1)*1.72);
    // Leave the near half of the sky open on the planet side. A taller,
    // slower skyline on the opposite side is also visible on narrow screens.
    const stations = [
      ['near',   side*346,  -532+offset, 239, 0],
      ['near',  -side*335,  -369-offset, 156, 0],
      ['middle',-side*501,  -787+offset, 246, 0],
      ['far',    side*326, -1310-offset, 477, 0],
      ['middle', side*509,  -951-offset, 352, 1],
      ['near',  -side*589,  -854+offset, 186, 1],
      ['far',   -side*740, -1592+offset, 415, 2],
      ['middle', side*481, -1234+offset, 302, 3],
    ];
    for (const [i,[band,x,z,h,tier]] of stations.entries()) {
      g.start(band,x,0,z,tier);
      buildSkyline(g,zone,wave,i,h*(1+.071*Math.sin(1.7*(wave-1)+i)));
    }
    buildForecourt(g,zone,wave);
    this.counts = g.upload(this.mesh.geometry);
    this.mesh.visible = true;
    this.setTier(this.tier);
    this.update(0,0);
  }

  setTier(tier) {
    this.tier = tier;
    if (this.mesh.visible) this.mesh.geometry.setDrawRange(0,this.counts[tier]);
  }

  setDrawDistance(distance) {
    this.setTier(distance < 960 ? 0 : distance < 1200 ? 1 : distance < 1450 ? 2 : 3);
  }

  update(dt, step) {
    if (!this.mesh.visible) return;
    this.material.uniforms.time.value += dt;
    this.travel += step;
    const poses = this.poses;
    for (let i=0;i<this.blocks.length;i++) {
      const { x, y, z, band } = this.blocks[i];
      const { speed, depth, end, rise } = bands[band];
      const d = (z+depth+this.travel*speed)%(end+depth);
      const t = Math.min(1,d/rise);
      poses[i*4] = x;
      poses[i*4+1] = y;
      poses[i*4+2] = d-depth;
      poses[i*4+3] = t*t*(3-2*t);
    }
  }

  clearGeometry() {
    if (!this.mesh.visible) return;
    this.mesh.visible = false;
    const geo = this.mesh.geometry;
    // WebGL must see the old attributes when disposing the vertex buffers.
    geo.dispose();
    geo.clearGroups();
    for (const name of Object.keys(geo.attributes)) geo.deleteAttribute(name);
    geo.setIndex(null);
    geo.boundingSphere = null;
    this.blocks.length = 0;
    this.poses.fill(0);
    this.counts = null;
  }

  releaseStage() {
    if (!this.mesh.visible) return;
    this.clearGeometry();
    this.material.dispose();
  }
}

class Batch {
  constructor(blocks) {
    this.blocks = blocks;
    this.xyz = [-2200,-6.2,-2500, 2200,-6.2,-2500, -2200,-6.2,500, 2200,-6.2,500];
    this.uv = [0,1,1,1,0,0,1,0];
    this.rail = Array(8).fill(0);
    this.rgb = Array(12).fill(1);
    this.layers = [[0,2,1,2,3,1],[],[],[]];
    this.colors = new Map();
  }

  start(band,x,y,z,tier) {
    if (this.blocks.length >= capacity) throw new RangeError('Too many scenery anchors');
    this.block = this.blocks.push({band,x,y,z,tier})-1;
    this.side = Math.sign(x);
    this.tier = tier;
    this.detail(0);
  }

  detail(level) {
    this.indices = this.layers[Math.max(this.tier,level)];
  }

  vertex(x,y,z,color,kind=0,light=1,u=0,v=0) {
    let c = this.colors.get(color);
    if (!c) this.colors.set(color,c=new T.Color(color));
    this.rgb.push(c.r*light,c.g*light,c.b*light);
    this.uv.push(u,v);
    this.rail.push(this.block,kind);
    this.xyz.push(x,y,z);
    return this.xyz.length/3-1;
  }

  quad(a,b,c,d) {
    this.indices.push(a,b,c,a,c,d);
  }

  upload(geo) {
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geo.setAttribute('rail',new T.Uint8BufferAttribute(this.rail,2));
    let n=0;
    const counts = this.layers.map(layer=>n+=layer.length);
    const index = new Uint16Array(n);
    for (let i=0;i<this.layers.length;i++) index.set(this.layers[i],counts[i]-this.layers[i].length);
    geo.setIndex(new T.BufferAttribute(index,1));
    // Only the first four vertices use the original toon ground shader.
    // Relief normals for all other faces come from the animated positions.
    const normals = new Float32Array(this.xyz.length);
    normals[1] = normals[4] = normals[7] = normals[10] = 1;
    geo.setAttribute('normal',new T.BufferAttribute(normals,3));
    geo.addGroup(0,6,0);
    geo.addGroup(6,n-6,1);
    return counts;
  }
}
