import { deposit, wrapScarp } from './landforms.mjs';
import { formation, weathering } from './bedrock.mjs';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = 2*Math.PI;
const GOLD = 0xffae37, CYAN = 0x58edff;
const relief = {
  sea:   { top: 42, taper: .62, steps: 4, flute: 5, crown: 0x719d6c, strata: 0x90dace },
  gorge: { top: 77, taper: .38, steps: 7, flute: 4, crown: 0x77b452, strata: 0xd98e5d },
  ember: { top: 67, taper: .77, steps: 2, flute: 8, crown: 0x612c38, strata: 0xff5f24 },
  dune:  { top: 51, taper: .49, steps: 8, flute: 3, crown: 0xffc878, strata: 0xffaf5b },
};
fullGame: Object.assign(relief,{
  jade:   { top: 69, taper:.46, steps:8, flute:5, crown:0x90d053,strata:0x36bf97 },
  mesa:   { top: 82, taper:.69, steps:9, flute:6, crown:0xffb775,strata:0xdb7551 },
  rift:   { top: 72, taper:.55, steps:4, flute:8, crown:0x82353b,strata:0xff5421 },
  belt:   { top: 61, taper:.4, steps:5, flute:7, crown:0x7796bd,strata:0x6defff },
  syzygy: { top: 62, taper:.5, steps:7, flute:5, crown:0xffaa83,strata:0xb063fa },
  ice:   { top: 68, taper: .45, steps: 6, flute: 7, crown: 0xdaffff, strata: 0x57ecff },
});

const escarpment = {
  sea:['WaveNotch','foreshore'], gorge:['HangingBeds','river'],
  ember:['SlantPipes','caldera'], dune:['Scoop','sandstone'],
};
fullGame: Object.assign(escarpment,{
  jade:escarpment.gorge, rift:escarpment.ember, mesa:['Scoop','ochre'],
  ice:['SlantPipes','frost'], belt:['Scoop','nickel'], syzygy:['SlantPipes','nickel'],
});

// Both lanes have a clear flight envelope through the full 300-unit section.
// The gold lane rewards a low approach. Flying over the crest is always valid.
export function passPlan(zoneId, wave, index, center) {
  const side = (index + wave) % 2 ? -1 : 1;
  const profile = (index + wave - 1) % 3;
  const highY = [36, 46, 56][profile] + (wave >= 7 ? 5 : 0);
  const lowY = [15, 19, 13][profile];
  return {
    zoneId, center, index, profile, side, wave, z: -150,
    height: Math.min(88, relief[zoneId].top + profile * 5 + Math.floor(wave/3)),
    lanes: [
      { x: center+side*45, y: lowY, rx: 15, ry: 9, color: GOLD, score: 450, boost: 30 },
      { x: center-side*46, y: highY, rx: 17, ry: 13, color: CYAN, score: 200, boost: 15 },
    ],
  };
}

// Stagger the pair on the upper route. Keep the low scout just above
// the gold beacon so the pilot can still read the opening underneath.
export function squadLane(pass, role, out) {
  const lane=pass.lanes[role==='point' ? 0 : 1];
  out.x=lane.x;
  out.y=lane.y+(role==='cover' ? 22 : role==='point' ? 10 : 4);
  return out;
}

// Interpolate crossing at the collision plane, independent of boost and frame rate.
export function crossPass(pass, before, after, x0, y0, x1, y1) {
  if (pass.crossed || before >= 0 || after < 0) return null;
  pass.crossed = true;
  const t = -before / (after - before);
  const x = x0 + (x1-x0)*t, y = y0 + (y1-y0)*t;
  for (const lane of pass.lanes) {
    if (((x-lane.x)/lane.rx)**2 + ((y-lane.y)/lane.ry)**2 <= 1) return lane;
  }
  return null;
}

// One indexed surface for the entire pass. The same height profiles drive
// the visible ridges and the stacked collision cylinders.
export function carvePass(pass, rock, shouldersOnly = false) {
  const {zoneId, side, center, profile, height, index} = pass;
  const style = relief[zoneId];
  const obsidian=pass.wave===14, rift=pass.wave===15, crownRock=pass.wave===16;
  const late=obsidian || rift || crownRock;
  const p = [], colors = [], uv = [], indices = [], volumes = [];
  const base = new THREE.Color(rock.base), top = new THREE.Color(rock.top);
  const crown = new THREE.Color(style.crown), vein = new THREE.Color(style.strata);
  // Each final approach continues into the side walls of its arena.
  // Bands and veins follow the same bent rock as the collision slices.
  if (obsidian) {
    base.setHex(0x190f30); top.setHex(0x654058);
    crown.setHex(0x321c48); vein.setHex(0xff501c);
  } else if (rift) {
    base.setHex(0x563443); top.setHex(0xce7558); vein.setHex(0xfcc29b);
  } else if (crownRock) {
    base.setHex(0x75402f); top.setHex(0xe79c58); crown.setHex(0xffe1a6);
  }
  const c = new THREE.Color();
  const foot=[],cliff={xyz:p,rgb:colors,uv,index:indices};
  const rubble={...cliff,index:foot};
  const falls = [], coast = [], ledges = [];
  function pinnacle(cx, cz, radius, h, seed, core = false) {
    const type=formation(zoneId,seed);
    const flank=Math.abs(cx-center)>90;
    const slices = core ? 42 : late ? 34 : flank ? 35 : 26, levels = core ? 32 : late ? 28 : flank ? 26 : 19;
    const first = p.length/3;
    const radii = [];
    const bend = Math.sin(seed) * .19 * radius;
    const strata = style.steps + Math.floor(1.9*Math.sin(seed*3.2));
    const taper = style.taper + .078*Math.cos(seed*2.5);
    for (let j=0; j<=levels; j++) {
      const v = j / levels, t = Math.min(1, v/.94);
      // Longitudinal water erosion, columnar basalt or projecting sandstone ledges.
      const cap = v <= .94 ? 1 : .12+.88*Math.sqrt(Math.max(0,(1-v)/.06));
      const shelf = Math.sin(t * strata * tau + seed);
      let edge = 1 - taper*t + .09*Math.pow(1-t,7);
      if (zoneId === 'dune') {
        // Sandstone capstones overcut by wind below the resistant crown.
        edge += .13 * Math.exp(-(((t-.87)/.08)**2)) - .12*Math.exp(-(((t-.68)/.12)**2));
      } else if (zoneId === 'sea') {
        edge -= .10*Math.exp(-(((t-.23)/.12)**2));
      } else if (zoneId === 'ember') {
        edge += .074*Math.sin(t*7 + seed)*Math.sin(Math.PI*t);
      } else {
        edge -= .06*Math.sin(t*2.8+seed)*Math.sin(Math.PI*t);
      }
      if (obsidian) edge+=.08*Math.sin(t*13+seed)*Math.sin(Math.PI*t);
      if (rift) edge+=.055*Math.sin(t*28+seed)*Math.sin(Math.PI*t);
      if (crownRock) edge+=.065*Math.exp(-(((t-.57)/.045)**2));
      // The cap and shoulder share a tilted seam. Keep the marked slalom
      // and the silhouettes beside its beacons close to the nominal profile.
      const width=flank ? .091*Math.sin(1.7*seed)+.068*Math.cos(3.4*seed)*t : 0;
      const r = radius * cap * (edge + .022*shelf)*(1+width);
      const cy = -6+(h+6)*v;
      let sum = 0;
      for (let i=0; i<=slices; i++) {
        const a = (i%slices)*tau/slices;
        const cut = Math.sin(style.flute*a + seed + .6*t)*.08 + .047*Math.sin(3*a - t*5 + seed);
        const striation = Math.sin(tau*t*strata + Math.sin(a*3 + seed)*1.36 + seed);
        const fluting=obsidian ? .06*Math.cos(a*11+seed) :
          rift ? .048*Math.cos(a*5+v*9+seed) : crownRock ? .052*Math.cos(8*a+seed) : 0;
        const fracture=.044*Math.sin(a*11+seed+v*3)*Math.cos(v*16+a*3)+.032*Math.cos(7*a+seed+v*5.7);
        const relief=weathering(type,seed,a,v)*(flank?.89:.24);
        const rr = r*(1 + .67*cut + fluting + .029*striation + .023*Math.sin(a*9+v*11+seed)+.71*fracture+relief);
        const x = rr*Math.cos(a), z = rr*Math.sin(a);
        sum += rr;
        const y = cy + (Math.sin(a*2+seed)+.46*Math.sin(5*a+seed+v*5)+.21*Math.sin(a*9+v*9))*
          Math.sin(Math.PI*v)*Math.min(3.6,h*.043)
          + (flank ? Math.min(6.9,h*.065)*v*v*cap*(Math.sin(a+seed)+relief*2.6) : 0);
        p.push(cx+x+bend*v, y, cz+z);
        uv.push(i/slices*radius/11 + v*.10 + .05*seed, y/58 + .034*Math.sin(a*2+seed));
        c.copy(base).lerp(top, .12+.75*t)
          .multiplyScalar((.87+.28*t+.72*cut+.11*striation+.84*relief)*(.88+.12*Math.cos(a+seed)));
        const sediment = Math.pow(Math.max(0,striation),6);
        c.lerp(vein, sediment*(zoneId === 'ember' ? .25 : .12));
        if (obsidian) {
          const fissure=Math.max(0,Math.cos(a*9+seed+Math.sin(v*11+a)*.51));
          c.lerp(vein,Math.pow(fissure,18)*(.98-.55*v));
        }
        if (crownRock && v>.51 && v<.57) c.lerp(crown,.65);
        if (v>.85) c.lerp(crown, (v-.85)*5.8);
        if (zoneId==='sea' && y<4) c.lerp(vein,.48);
        colors.push(c.r,c.g,c.b);
        if (i && j) {
          const b = p.length/3-1, a0 = b-slices-1;
          indices.push(a0-1,b-1,b, a0-1,b,a0);
        }
      }
      radii.push(sum/(slices+1));
    }
    const gardens=[];
    if ((zoneId==='sea' || zoneId==='gorge') && Math.abs(cx-center)>90) {
      ledges.push({x:cx+bend, y:h, z:cz, radius:radii[levels-2], base:radius,gardens});
    }
    if (zoneId==='sea' || zoneId==='gorge') coast.push({cx,cz,r: radii[Math.round(6*levels/(h+6))]});
    if (zoneId==='gorge' && (shouldersOnly ? Math.abs(Math.abs(cz+150)-60)<12 && (cz+150)*(cx-center)>0 :
        (cz === -120 || cz === -180) && (cz+150)*(cx-center)>0 && radius<40)) {
      const sign = Math.sign(cx-center);
      falls.push({ x:cx+bend*.68-sign*radius*.32, z:cz, sign, height:h*.68, width:radius*.54, reach:radius*.61 });
    }
    // Pull overlapping slabs from the original rock faces. An independent
    // seam seed keeps all flight volumes and route placement unchanged.
    if(flank && !core && Math.abs(cx-center)-radius>76){
      // Drape the near-only fractures over the existing survey. Keep the
      // silhouettes and all radii of the main flight obstacles unchanged.
      if (radius>=21 && Math.sin(seed*4.7)>-.56) {
        const [face,scheme]=escarpment[zoneId];
        wrapScarp(rubble,face,scheme,first,slices,levels,radius,h,seed,cx>center);
      }
      const count=zoneId==='gorge'?17:12;
      for(let s=0;s<count;s++){
        const phase=seed+s*2.399963, length=2+s%5;
        const bed=Math.floor((.09+.68*(.5+.5*Math.sin(phase*3.04)))*levels);
        const azimuth=Math.floor((cx>center?.5:1)*slices+Math.cos(phase)*slices*.29);
        const projection=Math.min(4.6,.132*radius)*(.58+.49*Math.sin(phase*.61)**2);
        let prev;
        for(let j=0;j<=length;j++){
          const a=(azimuth+j+slices)%slices,angle=a*tau/slices;
          const ledge=projection*(.31+.71*Math.sin(j/length*Math.PI));
          const index=first+bed*(slices+1)+a,k=index*3;
          const offset=p.length/3;
          for(const [t,d,shade] of [[-1,-.46,.52],[-.65,.43,.41],[-.18,.88,.71],
              [0,1,.94],[.14,.82,1.23],[.55,-.57,.95]]){
            const u=t*projection*(1+.19*Math.sin(j+phase));
            p.push(p[k]+d*ledge*Math.cos(angle),p[k+1]+u,p[k+2]+d*ledge*Math.sin(angle));
            uv.push(uv[2*index]+.041*d,uv[2*index+1]+u/58);
            const moss=(zoneId==='gorge'||zoneId==='sea') && t>=.14 && s%3!==1;
            for(let b=0;b<3;b++)colors.push(colors[k+b]*shade*(moss?[.45,.98,.44][b]:1));
          }
          // Capture the exact upper edge instead of placing shrubs at
          // a nominal radius where an eroded cliff could leave them afloat.
          if(j===Math.floor(length*.5) && s%3===0 && (zoneId==='sea'||zoneId==='gorge')){
            const i=(offset+4)*3;
            if(p[i+1]>7 && Math.abs(p[i]-center)>85)
              gardens.push([p[i],p[i+1],p[i+2],angle,Math.min(4.1,projection*1.1)]);
          }
          if(j)for(let q=0;q<5;q++){
            indices.push(prev+q,prev+q+1,offset+q,prev+q+1,offset+q+1,offset+q);
          }
          prev=offset;
        }
      }
    }
    const end = first+levels*(slices+1);
    for (let i=1;i<slices-1;i++) indices.push(end,end+i+1,end+i,first,first+i,first+i+1);
    // Plant the outcrop on the uppermost bed, with its base sunk into
    // the ridge. Keep the shoulders of slalom pylons completely bare.
    if(flank && !core && radius>=24 && Math.abs(cx-center)>radius+92){
      const toe=cx-Math.sign(cx-center)*radius*.87;
      const azimuth=seed*2.4;
      if(zoneId==='dune'||zoneId==='mesa'){
        const cap=Math.cos(seed*2.64)>.38?'Pedestal':'Caprock';
        const w=radius*(cap==='Pedestal'?.32:.52);
        deposit(cliff,cap,'sandstone',cx+bend,h-4,cz,w,
          cap==='Pedestal'?Math.min(24,h*.21):Math.min(16,h*.16),w*.96,azimuth);
        deposit(rubble,'Talus','sandstone',toe,-.56,cz+radius*.28,
          radius*.47,6+3.8*Math.sin(seed),radius*.69,azimuth);
      }else if(zoneId==='ember'||zoneId==='rift'){
        const side=Math.sign(cx-center);
        const spread=radius*(.31+.13*Math.sin(seed));
        // Columns rise from the same contact with the lava, receding
        // into the host cliff at the back of the cluster.
        deposit(cliff,'Pipes','caldera',cx-side*radius*.71,0,cz+radius*.33,
          spread,h*(.31+.17*Math.sin(azimuth)),spread*1.6,azimuth);
        deposit(rubble,'BasaltLip','caldera',toe,0,cz-radius*.37,
          radius*.66,7,radius*.32,azimuth);
      }
    }
    // Average at mid-height prevents an oversized footprint at the summit.
    const sections = core || late ? 7 : 4;
    for (let j=0; j<sections; j++) {
      const t = (j+.5)/sections, hy = (h+6)/(2*sections);
      volumes.push({ x:cx+bend*t, y:-6+t*(h+6), z:cz,
        r:radii[Math.floor(t*levels)], hy });
    }
  }

  const seed = pass.wave*1.9+index*3.1;
  if (!shouldersOnly) pinnacle(center,pass.z,20,height,seed,true);
  // Shoulders overlap under the central tooth. The crest changes direction
  // from one pass to the next and the valley opens again toward the exit.
  for (const s of [-1,1]) {
    if (!shouldersOnly) pinnacle(center+3*s,pass.z+s*18,14,height*(s===side ? .45 : .62),seed+2*s);
    if (!shouldersOnly && profile !== 0) pinnacle(center+6*s,pass.z+s*33,10,height*.26,seed+6*s);
    for (let i=0; i<9; i+=shouldersOnly ? 2 : 1) {
      const u = (i-4)/4;
      const wallZ = -150 + 30*(i-4);
      const delta = Math.sin(seed + 2.34*i + s*4);
      const r = (shouldersOnly ? 38 : 24) + 7*delta;
      const shoulder = (pass.arena ? 185 : shouldersOnly ? 118 : 76) + 51*u*u + 12*(1+Math.sin(4*u + s + seed));
      const hh = (54+height*.6+27*delta+28*Math.cos(u*5+s))*(1-.26*Math.abs(u));
      const rise=obsidian ? 1.32 : crownRock ? 1.10+.22*Math.cos(u*6) : 1;
      const dz=shouldersOnly?Math.sin(3.7*i+seed)*11:0;
      const reliefScale=shouldersOnly?.93+.27*Math.sin(seed+2.7*i+s):1;
      pinnacle(center+s*(shoulder+r), wallZ+dz, r, hh*rise*reliefScale, seed+i*2.33+s);
      if (late && shouldersOnly && i%4===0) {
        // A second, taller line of organ pipes, fins or sandstone spires.
        const back=obsidian ? 1.82 : crownRock ? 1.61 : 1.35;
        for (let j=0;j<3;j++) pinnacle(center+s*(shoulder+r+60+j*9),wallZ+(j-1)*23,
          r*(.42+j*.075),hh*back*(1+.23*Math.cos(j*2.75+seed)),seed+i+j+s);
      }
      if (!shouldersOnly && i%2===0) pinnacle(center+s*(shoulder+82),wallZ,48,hh*1.24,seed+i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if(foot.length)geo.userData.distant=indices.length;
  geo.setIndex(indices.concat(foot));
  geo.computeVertexNormals();
  return {geo, volumes, coast, falls, ledges};
}

// Open flight cues, deliberately distinct from a solid torus or pickup ring.
export function courseBeacon(lane) {
  const parts = [];
  const mat = new THREE.MeshBasicMaterial({ color: lane.color, toneMapped:false });
  const arc = new THREE.TorusGeometry(1,.054,8,24,Math.PI*.32);
  for (let k=0; k<4; k++) {
    parts.push(arc.clone().rotateZ(Math.PI*(.5*k+.09)).scale(lane.rx,lane.ry,lane.ry));
  }
  arc.dispose();
  const point = new THREE.ConeGeometry(1.35,4,6);
  for (const sign of [-1,1]) {
    parts.push(point.clone().rotateZ(sign*Math.PI/2).translate(sign*lane.rx,0,0));
  }
  point.dispose();
  const beacon = new THREE.Mesh(mergeGeometries(parts),mat);
  for (const part of parts) part.dispose();
  beacon.position.set(lane.x,lane.y,0);
  beacon.name = lane.color === GOLD ? 'Low pass' : 'High pass';
  return beacon;
}

// Wrap the tide line around the bases instead of drawing a flat water decal
// across either flight lane. All beaches in a section share one draw.
export function surf(coast, time) {
  const p=[], uv=[], indices=[];
  for (const {cx,cz,r} of coast) {
    const first=p.length/3;
    for (let i=0;i<=48;i++) {
      const a=tau*i/48;
      const edge=r*(1+.073*Math.cos(a*5+cx)+.038*Math.sin(a*8+cz));
      for (const v of [0,1]) {
        const radius=edge*(.76+v*.68);
        p.push(cx+radius*Math.cos(a),.55,cz+radius*Math.sin(a));
        uv.push(i/48, v);
      }
      const a0=first+2*i;
      if (i) indices.push(a0-2,a0,a0-1,a0-1,a0,a0+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const mat=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{time},
    vertexShader:`
      varying vec2 v;
      varying float distanceToEye;
      uniform float time;
      void main(){
        v=uv;
        vec3 p=position;
        p.y+=.14*sin(time*2.1+position.x*.42+position.z*.18);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        distanceToEye=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float time;
      varying vec2 v;
      varying float distanceToEye;
      void main(){
        float a=v.x*6.2831853;
        float fold=sin(a*19.+time)*sin(a*4.-time*.5)+sin(a*51.+v.y*6.)*.32;
        float crest=.5+.5*sin(v.y*22.-3.*time+fold*2.);
        float foam=pow(crest,3.)*(.52+.34*fold)+.32;
        float shore=smoothstep(.10,.36,v.y)*(1.-smoothstep(.38,.93,v.y));
        gl_FragColor=vec4(mix(vec3(.082,.58,.62),vec3(.85,1.,1.),foam),shore*foam*(1.-smoothstep(280.,800.,distanceToEye)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(g,mat);
  mesh.userData.noCollide=true;
  mesh.name='Breaking surf';
  return mesh;
}
