import { laserTint } from '../game/flightWeapons.mjs';
import * as T from 'three';
import { frames } from './vectorFleetData.mjs';
import { buildThrusterPlume } from './plume.js';

// The parts are indexed around Blender's hinge origins. Decode only the selected
// design. Its two instances of each mirrored part share a single geometry.
const COAT=7, ION=10;
const finishes=[
  // roughness, metalness, emission, panel map strength (-1 is canopy glass)
  [.78,.16,0,0],[.59,.23,0,0],[.48,.49,0,.29],[.31,.66,0,.22],
  [.23,.54,0,.13],[.32,.17,0,.64],[.4,.31,0,.76],[.3,.23,.035,.64],
  [.36,.31,0,.47],[.32,.5,0,.18],[.25,.06,1.36,0],[.18,.3,.12,-1],
  [.125,.24,.24,-1],[.17,.05,1.9,0],[.36,.23,.04,.1],
];
let plating;
function panelMap() {
  if (plating) return plating;
  // Brushed skin, inspection panels and recessed fasteners. Keep the texture
  // monochrome so the same surface can carry all liveries, including Solar.
  const n=256, pixels=new Uint8Array(n*n);
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const u=x%128,v=(y+(x<128?0:49))%256;
    const edge=Math.min(u,127-u,v,255-v,Math.abs(v-78),Math.abs(u-41)+Math.max(0,v-78));
    const screw=(u-9)**2+(v-89)**2<8 || (u-118)**2+(v-242)**2<8;
    const hatch=u>84&&u<110&&v>101&&v<130&&v%6<3;
    const grain=Math.sin(x*56.2+y*.038)*5+Math.sin(x*25.75+y*9.34)*4;
    pixels[y*n+x]=screw?66:hatch?92:edge<1?100:edge<3?255:(v>78?228:209)+grain;
  }
  plating=new T.DataTexture(pixels,n,n,T.RedFormat);
  plating.wrapS=plating.wrapT=T.RepeatWrapping;
  plating.generateMipmaps=true;
  plating.magFilter=T.LinearFilter;
  plating.minFilter=T.LinearMipmapLinearFilter;
  plating.needsUpdate=true;
  return plating;
}

function enamel() {
  const mat=new T.MeshStandardMaterial({vertexColors:true,map:panelMap(),metalness:1,roughness:1});
  // One draw per moving part. A material border splits the vertex, preserving
  // Blender normals but preventing the bright nozzle from bleeding onto armour.
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 finish; varying vec4 coating;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n coating=finish;');
    shader.fragmentShader='varying vec4 coating;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float skin=texture2D(map,vMapUv).r;
        float foil=texture2D(map,vMapUv*vec2(1.9,.64)+vec2(.241,.527)).r;
        diffuseColor.rgb*=mix(1.,skin*(.93+.09*foil),max(0.,coating.w));
      `)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=coating.x; roughnessFactor=clamp(roughnessFactor + max(0.,coating.w)*(.21*(.86-skin)+.145*(.75-foil)),.10,.96);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=coating.y;')
      .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance+=diffuseColor.rgb*coating.z;
        if (coating.w<0.) {
          vec3 eye=normalize(vViewPosition);
          float light=dot(reflect(-eye,normal),normalize(vec3(-.43,.76,.46)));
          float rim=pow(1.-max(0.,dot(normal,eye)),3.);
          vec3 reflected=reflect(-eye,normal);
          float sky=smoothstep(-.34,.72,reflected.y);
          float glint=smoothstep(.89,.995,light);
          float band=1.-smoothstep(.005,.025,abs(reflected.y+.18*reflected.x-.27));
          totalEmissiveRadiance+=vec3(.38,.64,1.)*(.47*rim+.115*sky+.16*band)
            +vec3(1.,.91,.77)*(.48*glint+.57*pow(glint,8.));
        }
      `);
  };
  return mat;
}

function decode(encoded,palette) {
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const buffer=new DataView(bytes.buffer);
  const n=buffer.getUint16(0,true);
  const position=new Float32Array(n*3),normal=new Int8Array(n*3),uv=new Float32Array(n*2);
  const color=new Float32Array(n*3),finish=new Float32Array(n*4);
  let p=2;
  for(let i=0;i<n;i++,p+=10){
    for(let j=0;j<3;j++) {
      position[3*i+j]=buffer.getInt16(p+2*j,true)/3000;
      normal[3*i+j]=buffer.getInt8(p+6+j);
    }
    const slot=bytes[p+9];
    palette[slot].toArray(color,3*i);
    finish.set(finishes[slot],4*i);
    uv[2*i]=(position[3*i]+.46*position[3*i+1])*.34;
    uv[2*i+1]=position[3*i+2]*.28;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(position,3));
  geo.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geo.setAttribute('color',new T.BufferAttribute(color,3));
  geo.setAttribute('finish',new T.BufferAttribute(finish,4));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  const indices=new Uint16Array((buffer.byteLength-p)/2);
  for(let i=0;i<indices.length;i++)indices[i]=buffer.getUint16(p+2*i,true);
  geo.setIndex(new T.BufferAttribute(indices,1));
  return geo;
}

function lamp(map,tint,diameter,opacity) {
  const glow=new T.Sprite(new T.SpriteMaterial({map,color:tint,transparent:true,opacity,
    depthWrite:false,blending:T.AdditiveBlending}));
  glow.scale.setScalar(diameter);
  glow.userData.glowSize=diameter;
  return glow;
}

export function assembleAirframe(ship,extras=[],map=null) {
  const design=frames[ship.id];
  const palette=design.palette.map(c=>new T.Color('#'+c));
  if (extras.includes('solar')) palette[COAT].setHex(0xffbb36);
  if (extras.includes('ion')) palette[ION].setHex(0x378bff);
  const model=new T.Group(), hull=new T.Group();
  model.name=ship.name;
  hull.name=ship.code+' flight surfaces';
  model.add(hull);
  const d=model.userData;
  Object.assign(d,{airframe:ship.id,irises:[],rails:[],spars:[],hull,engineGlows:[],enginePlumes:[],engineTint:palette[ION],
    airBrakes:[],tailplanes:[],weaponPods:[],rotors:[],racks:[]});
  const body=enamel(),coil=enamel();
  const components={};
  for(const [name,[origin,paired,encoded]] of Object.entries(design.parts)) {
    const geometry=decode(encoded,palette);
    components[name]=(paired?[1,-1]:[1]).map(s=>{
      const node=new T.Mesh(geometry,name==='Coil'?coil:body);
      node.name=ship.code+' '+name+(paired?(s===1?' L':' R'):'');
      node.position.fromArray(origin);
      node.position.x*=s;
      node.scale.x=s;
      hull.add(node);
      return node;
    });
  }
  const anchor=(name,p)=>{
    const joint=new T.Object3D();
    joint.name=name;
    joint.position.fromArray(p);
    hull.add(joint);
    return joint;
  };
  d.noseAnchor=anchor('Charge socket',[0,0,design.nose]);
  for (const [i,side] of ['L','R'].entries()) {
    const s=i?-1:1;
    const wing=d['wing'+side]=components.Wing[i];
    const flap=d['flap'+side]=components.Flap[i];
    const fin=wing.userData.fin=components.Fin[i];
    const tip=d['tip'+side]=anchor('Contact probe '+side,design.tip);
    tip.position.x*=s;
    wing.userData.baseRotZ=0;
    // Rig in neutral plane before animation. Preserve the world-space socket
    // transforms as we parent the mirrored hinge chains.
    const spar=anchor('Wing edge '+side,design.spar);
    spar.position.x*=s;
    wing.attach(spar);
    d.spars.push(spar);
    wing.attach(flap);
    wing.attach(fin);
    fin.attach(tip);
    tip.add(lamp(map,s>0?0x43ffae:0xff3448,.54,.87));
    d.tailplanes.push(components.Pitch[i]);
    d.airBrakes.push(components.Brake[i]);
    if (components.Rotor) d.rotors.push(components.Rotor[i]);
    if (components.Rack) {
      const rack=components.Rack[i];
      d.racks.push(rack);
      design.rails.forEach((p,j)=>{
        const port=anchor('Launch tube '+side+(j+1),p);
        port.position.x*=s;
        rack.attach(port);
        d.rails[2*j+i]=port;
      });
    }
    const gunCoil=components.Coil[i],slide=new T.Group();
    const muzzle=lamp(map,laserTint(extras.includes('violet')?'violet':ship.id,1),.48,.7);
    muzzle.position.fromArray(design.gun);
    muzzle.position.x*=s;
    slide.add(components.Slide[i],gunCoil,muzzle);
    hull.add(slide);
    d.weaponPods.push({slide,gunCoil,muzzle,coilMat:coil});
  }
  for (let i=0;i<design.jets.length;i++) d.irises.push(...components['Iris'+i]);
  for(const [x,y,z,r,paired] of design.jets) for(const s of paired?[1,-1]:[1]){
    const flare=lamp(map,palette[ION],r*2.13,.66);
    const plume=buildThrusterPlume(palette[ION],r*.64,3.7*r);
    flare.position.set(s*x,y,z+.04);
    plume.position.set(s*x,y,z-.07);
    hull.add(flare,plume);
    d.engineGlows.push(flare);
    d.enginePlumes.push(plume);
  }
  return model;
}

export function animateAirframe(d,time,charge=0,boost=0,brake=0) {
  if (!d.airframe) return;
  // Keep the sign of the mirrored half as the nozzle contracts and opens.
  for (const iris of d.irises) {
    const aperture=1+.093*boost-.081*brake;
    iris.scale.set(Math.sign(iris.scale.x)*aperture,aperture,1+.32*boost-.17*brake);
  }
  if (d.rotors?.length) {
    d.rotors[0].rotation.z=time;
    d.rotors[1].rotation.z=-time;
  }
  // Viper elevates its actual rail pivots as the missile lock builds.
  if (d.racks) for (const rack of d.racks) {
    rack.rotation.x=charge*.095;
    rack.rotation.z=Math.sign(rack.scale.x)*charge*.085;
  }
}
