import { coastMask } from './shore.mjs';
import { landforms } from './relief.mjs';
import { paintMassif, horizon } from './scenery.mjs';
import { formation, weathering } from '../world/bedrock.mjs';
import * as T from 'three';
import { Landscape, vistaMaterial } from '../world/frontier.mjs';
import { meadow, cataract, skerries, scatter } from '../world/ecology.mjs';
import { cliffGarden } from '../world/botany.mjs';
import { stratovolcano } from '../world/volcano.mjs';
import { facility } from '../world/airfield.mjs';
import { arenaFluid } from '../world/terrain.js';
import { ZONES } from '../world/palettes.js';

const tau=Math.PI*2;
const C=n=>new T.Color(n);

// Closed rock bodies. The rendering and the segment solver share the
// same polar section, with small variations for erosion and exposed beds.
function carve(g,r,map,zone,seed) {
  const {w,h,d,kind}=r;
  const island=kind==='island',hot=map.base==='ember',orbit=map.base==='space';
  const slices=orbit?29:48,steps=orbit?21:32;
  const base=C(orbit?0x36384b:zone.rock.base),ridge=C(orbit?0xa69d9d:zone.rock.top);
  const seam=C(hot?0xe26527:island?0xffdd9a:0xb9b7a1),tone=new T.Color();
  const moss=C(map.base==='sea'?0x3e7b3e:0x486028);
  const geology=formation(map.base,seed);
  for(let i=0;i<=steps;i++){
    const lat=(i/steps-.5)*Math.PI,alt=Math.sin(lat),radius=Math.cos(lat);
    const first=g.kind.length;
    for(let j=0;j<slices;j++){
      const a=j*tau/slices;
      const x=Math.cos(a),z=Math.sin(a);
      const stratum=alt*31+2*Math.sin(a*3+seed)+1.2*Math.sin(a*7-alt*6);
      const cleft=Math.sin(a*11+Math.cos(alt*4))*Math.sin(a*5+seed);
      const grit=Math.sin(stratum)*.49+.24*Math.sin(2.9*stratum)+cleft*.57;
      const split=weathering(geology,seed,a,alt*.5+.5);
      const worn=1+Math.max(-.17,Math.min(.17,split*.45+grit*.053))*Math.min(1,5.4/(.17*w));
      const y=h*alt+radius*grit*Math.min(h*.033,1.68);
      const level=r.y+y;
      tone.copy(base).lerp(ridge,.29+.25*alt+.16*grit+.13*Math.cos(a*7));
      if(!orbit && !hot && (island || alt>.84)){
        const beach=island && level<9+2*grit;
        tone.lerp(beach?seam:moss,beach?.82:.46+.18*grit);
      }else if(Math.cos(stratum*.47)>.87)tone.lerp(seam,.18);
      const vent=hot && (level<7 || (Math.sin(5*a+alt*4+seed+.53*grit)>.925 && alt>.05));
      if(!hot&&!island&&!orbit&&alt>.35)tone.lerp(moss,Math.max(0,split+.27*grit+.2*alt));
      if(hot&&level<60)tone.lerp(seam,Math.max(0,.6-level*.01));
      if(vent)tone.lerp(seam,.78);
      // Keep one shader branch across each triangle. Heat is interpolated
      // separately from the material ID to avoid bright white bands.
      const heat=vent?.98+.32*grit:0;
      g.add(w*x*radius*worn,y,d*z*radius*worn,tone,hot?8:0,
        .88+.21*grit+.11*x+.35*split,a,heat);
      if(i){
        const m=first+j,n=first+(j+1)%slices;
        g.index.push(m-slices,m,n,n,n-slices,m-slices);
      }
    }
  }
  if(!hot&&!orbit&&kind!=='span'){
    const top=h-1.7;
    const size=Math.min(island?47:24,w*(island?.31:.32));
    meadow(g,g.detail,0,top,0,size,map.stage,island?6:3);
    if(island){
      for(let j=0;j<4;j++){
        const a=tau*j/4+.68;
        meadow(g,g.detail,Math.cos(a)*w*.53,h*.82,Math.sin(a)*d*.53,size*.58,map.stage,2,false);
      }
    }else for(let i=0;i<16;i++){
      const a=i*2.399+seed,v=.24+.69*g.detail(),s=Math.sqrt(1-v*v);
      cliffGarden(g,xAt(a,s,w),v*h,zAt(a,s,d),a,3+g.detail()*4,true);
    }
    if(r.y===0){
      skerries(g,0,0,w,1,!island);
      skerries(g,0,0,w,-1,!island);
    }
    if(kind==='falls'){
      const side=Math.sign(r.x);
      cataract(g,g.detail,-side*w*.66,h*.72,0,side,w*.46,w*.44);
    }
  }
}
function xAt(a,s,w){return Math.cos(a)*s*w;}
function zAt(a,s,d){return Math.sin(a)*s*d;}

// Mechanical service ring. Each pair of luminous guide strips follows
// the actual inner bore, which remains traversable on both approaches.
function dock(scene,material){
  const root=new T.Group();
  const iron=new T.MeshStandardMaterial({color:0x4a586d,metalness:.72,roughness:.36});
  const steel=new T.MeshStandardMaterial({color:0xbabfb7,metalness:.64,roughness:.42});
  const signal=new T.MeshBasicMaterial({color:0x65f9ff});
  const rib=new T.BoxGeometry(32,34,74,2,3,5);
  const cap=new T.BoxGeometry(36,8,59);
  const dummy=new T.Object3D();
  for(const [geometry,finish,r] of [[rib,iron,141],[cap,steel,145]]){
    const section=new T.InstancedMesh(geometry,finish,24);
    for(let i=0;i<24;i++){
      const a=i*tau/24;
      dummy.position.set(Math.cos(a)*r,Math.sin(a)*r,0);
      dummy.rotation.set(0,0,a);
      dummy.updateMatrix();section.setMatrixAt(i,dummy.matrix);
    }
    root.add(section);
  }
  for(const z of [-28,28]){
    for(const [r,t,mat] of [[158,5,steel],[125,4,iron],[120,1.35,signal]]){
      const ring=new T.Mesh(new T.TorusGeometry(r,t,10,96),mat);
      ring.position.z=z;root.add(ring);
    }
  }
  // Recessed service bays and heat fins are batched together, including
  // the reverse face seen when circling back underneath the station.
  const g=new Landscape(204);
  const hull=C(0x343952),panel=C(0x808e9f),white=C(0xc4d1d4),trim=C(0xa15b27);
  const dark=C(0x101625),blue=C(0x59dcff),amber=C(0xff8130);
  for(let i=0;i<24;i++){
    const a=i*tau/24,c=Math.cos(a),s=Math.sin(a);
    const box=(r,t,z,w,h,d,paint,lit=false)=>{
      const first=g.kind.length;
      g.put('box',c*r-s*t,s*r+c*t,z,w,h,d,paint,lit?11:10,0,0,a);
      if(lit)for(let j=first;j<g.kind.length;j++)g.local[2*j]=a*3;
    };
    const bay=i%3===0;
    box(124,0,0,4,30,45,dark);
    for(const q of [-1,1]){
      box(122,q*9,0,3,2.7,38,panel);
      box(122,q*5,0,2.4,1,29,blue,true);
      box(158,q*13,0,5,4,49,panel);
      box(158,q*8,0,4,1.5,53,trim);
      box(141,0,q*37,31,32,2,hull);
      box(141,-4,q*38,24,19,2,dark);
      box(141,11,q*38,29,9,3,i%4?panel:trim);
      box(144,11,q*40,15,5,2,hull);
      box(130,11,q*40,4,6,2,white);
      for(let j=0;j<5;j++)box(133+j*4,-4,q*39,1.6,16,2,panel);
      box(126,0,q*39,4,28,4,white);
      box(126,0,q*41,1.4,bay?22:12,1.1,bay?amber:blue,true);
      box(155,0,q*38,4,33,3,panel);
      box(155,-8,q*40,1.4,8,.6,amber,true);
      if(bay){
        box(142,-1,q*40,17,19,4,trim);
        box(142,-1,q*42,12,13,2,hull);
        box(142,-1,q*43,7,7,.8,blue,true);
      }
    }
  }
  g.finish(root,material);
  scene.add(root);
}
function starfield(scene) {
  const rand=scatter(2309),data=[],colors=[];
  for(let i=0;i<3600;i++){
    const a=rand()*tau,y=2*rand()-1,r=Math.sqrt(1-y*y);
    data.push(2400*r*Math.cos(a),2400*y,2400*r*Math.sin(a));
    const f=rand()**3;
    colors.push(.25+f*.71,.33+f*.54,.55+f*.45);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const stars=new T.Points(geo,new T.PointsMaterial({size:1.45,sizeAttenuation:false,
    vertexColors:true,fog:false,transparent:true,opacity:.82,depthWrite:false}));
  scene.add(stars);
  return stars;
}

export class ArenaWorld{
  constructor(game,scene,map){
    this.clock={value:0};this.details=[];
    // Foliage and spray occupy only a small part of most cliffs. Measure
    // their actual bounds once instead of using the whole rock's height.
    const detailBounds=group=>{
      const geo=group.children[0].geometry,first=geo.userData.distant;
      if(!first)return;
      const box=new T.Box3(),point=new T.Vector3();
      const {index,attributes}=geo;
      for(let i=first;i<index.count;i++){
        box.expandByPoint(point.fromBufferAttribute(attributes.position,index.getX(i)));
      }
      this.details.push({geo,box:box.translate(group.position)});
    };
    const orbit=map.base==='space';
    const zone=orbit?{...ZONES.dune,skyImage:null,sky:{...ZONES.dune.sky,top:0x060619,mid:0x102243,horizon:0x362452,
      planet:0xeeb782,planetRing:0xffe0ac},sun:{color:0xffd7bb,pos:[.4,.4,-1],i:2.3},
      fog:{color:0x1d2348,near:740,far:2400}}:ZONES[map.base];
    this.sky=game.sky;
    this.sky.setZone(zone,0);
    this.sky.setStage(map.stage);
    game._applyEnv(orbit?ZONES.dune:zone);
    scene.environment=game.scene.environment;
    scene.fog=new T.Fog(zone.fog.color,zone.fog.near,zone.fog.far);
    const key=new T.DirectionalLight(zone.sun.color,2.12);
    key.position.set(...zone.sun.pos).multiplyScalar(380);
    const fill=new T.DirectionalLight(0x91ceff,1.18);
    fill.position.set(-9,4,8);
    scene.add(key,fill,new T.HemisphereLight(0xfff9ee,0x536388,1.72));
    this.vista=vistaMaterial(this.clock);
    this.vista.uniforms.fogTint.value.setHex(zone.fog.color);
    this.vista.uniforms.fogEnd.value=zone.fog.far;
    this.vista.uniforms.leafSun=this.sky.uniforms.uSunDir;
    if(orbit){
      dock(scene,this.vista);
      this.stars=starfield(scene);
      this.sky.skyDecor.visible=true;
      this.decor=this.sky.skyDecor.children.filter(o=>o!==this.sky.giant.root && o.visible);
      for(const o of this.decor)o.visible=false;
      this.sky.giant.rings.visible=true;
    }else{
      this.coast=coastMask(map,zone.sun.pos);
      const mat=arenaFluid(map,this.coast);
      const surface=new T.Mesh(new T.PlaneGeometry(6000,6000,164,164),mat);
      surface.rotation.x=-Math.PI/2;
      this.water=mat.uniforms.uTime;
      scene.add(surface);
    }
    if(!orbit){
      const g=new Landscape(map.stage);
      horizon(g,map,zone);
      g.finish(scene,this.vista);
    }
    for(const shape of landforms(map)){
      const group=new T.Group(),g=new Landscape(shape.spec.seed);
      paintMassif(g,shape,map,zone);
      g.finish(group,this.vista);
      detailBounds(group);
      scene.add(group);
    }
    for(const [i,r] of map.rocks.entries()){
      if(r.kind==='dock')continue;
      const group=new T.Group();
      group.position.set(r.x,r.y,r.z);
      if(r.kind==='tower'){
        const radar=facility('satellitedish_large');
        const box=new T.Box3().setFromObject(radar);
        const s=box.getSize(new T.Vector3());
        radar.scale.set(r.w*1.72/s.x,r.h*2/s.y,r.d*1.72/s.z);
        radar.position.copy(box.getCenter(new T.Vector3())).multiply(radar.scale).negate();
        group.add(radar);
      }else{
        const g=new Landscape(309+i*17);
        carve(g,r,map,zone,i*.64);
        g.finish(group,this.vista);
        detailBounds(group);
      }
      scene.add(group);
    }
    if(map.base==='ember'){
      const g=new Landscape(37);
      for(let i=0;i<6;i++){
        const a=tau*i/6;
        stratovolcano(g,g.detail,1430*Math.sin(a),1430*Math.cos(a),325,425+102*Math.sin(i*4),9);
      }
      g.finish(scene,this.vista);
    }
  }
  update(dt,camera,quality){
    this.sky.update(dt,camera);
    this.sky.weather.group.position.copy(camera.position);
    this.clock.value+=dt;
    if(this.water)this.water.value=this.clock.value;
    if(this.stars){
      this.stars.position.copy(camera.position);
      this.sky.skyDecor.position.copy(camera.position);
    }
    const range=quality>1?122:quality===1?176:235;
    for(const {geo,box} of this.details){
      const d=box.distanceToPoint(camera.position);
      geo.setDrawRange(0,d<range?geo.index.count:geo.userData.distant);
    }
  }
  dispose(){
    this.sky.weather.group.position.set(0,0,0);
    if(this.decor)for(const o of this.decor)o.visible=true;
    this.coast?.dispose();
    this.sky.releasePhotos();
    this.vista.dispose();
  }
}
