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
  for(let i=0;i<=steps;i++){
    const lat=(i/steps-.5)*Math.PI,alt=Math.sin(lat),radius=Math.cos(lat);
    const first=g.kind.length;
    for(let j=0;j<slices;j++){
      const a=j*tau/slices;
      const x=Math.cos(a),z=Math.sin(a);
      const stratum=alt*31+2*Math.sin(a*3+seed)+1.2*Math.sin(a*7-alt*6);
      const cleft=Math.sin(a*11+Math.cos(alt*4))*Math.sin(a*5+seed);
      const grit=Math.sin(stratum)*.49+.24*Math.sin(2.9*stratum)+cleft*.57;
      const worn=1+grit*Math.min(.081,3.7/w);
      const y=h*alt+radius*grit*Math.min(h*.033,1.68);
      const level=r.y+y;
      tone.copy(base).lerp(ridge,.29+.25*alt+.16*grit+.13*Math.cos(a*7));
      if(!orbit && !hot && (island || alt>.84)){
        const beach=island && level<9+2*grit;
        tone.lerp(beach?seam:moss,beach?.82:.46+.18*grit);
      }else if(Math.cos(stratum*.47)>.87)tone.lerp(seam,.18);
      const vent=hot && (level<6 || (Math.sin(8*a+alt*3+seed)>.952 && alt>.18));
      g.add(w*x*radius*worn,y,d*z*radius*worn,vent?seam:tone,vent?3:0,.88+.21*grit+.11*x);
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
function dock(scene){
  const root=new T.Group();
  const iron=new T.MeshStandardMaterial({color:0x4a586d,metalness:.72,roughness:.36});
  const steel=new T.MeshStandardMaterial({color:0xbabfb7,metalness:.64,roughness:.42});
  const signal=new T.MeshBasicMaterial({color:0x65f9ff});
  const amber=new T.MeshBasicMaterial({color:0xff922d});
  const rib=new T.BoxGeometry(32,34,74,2,3,5);
  const cap=new T.BoxGeometry(36,8,59);
  const latch=new T.BoxGeometry(24,12,9);
  const lamp=new T.BoxGeometry(20,3,3);
  const dummy=new T.Object3D();
  for(const [geometry,material,r,z,number] of [[rib,iron,141,0,24],[cap,steel,145,0,24],
    [latch,steel,141,37,48],[lamp,signal,134,42,48],[lamp,amber,150,42,48]]){
    const section=new T.InstancedMesh(geometry,material,number);
    for(let i=0;i<number;i++){
      const a=i*tau/24;
      dummy.position.set(Math.cos(a)*r,Math.sin(a)*r,i<24?z:-z);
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
    if(orbit){
      dock(scene);
      this.stars=starfield(scene);
      this.sky.skyDecor.visible=true;
      this.decor=this.sky.skyDecor.children.filter(o=>o!==this.sky.giant.root && o.visible);
      for(const o of this.decor)o.visible=false;
      this.sky.giant.rings.visible=true;
    }else{
      const mat=arenaFluid(map.base);
      const surface=new T.Mesh(new T.PlaneGeometry(6000,6000,164,164),mat);
      surface.rotation.x=-Math.PI/2;
      this.water=mat.uniforms.uTime;
      scene.add(surface);
    }
    this.vista=vistaMaterial(this.clock);
    this.vista.uniforms.fogTint.value.setHex(zone.fog.color);
    this.vista.uniforms.fogEnd.value=zone.fog.far;
    this.vista.uniforms.leafSun=this.sky.uniforms.uSunDir;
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
        const geo=group.children[0].geometry;
        if(geo.userData.distant)this.details.push({group,geo,r});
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
    for(const {geo,group,r} of this.details){
      const d=group.position.distanceTo(camera.position)-Math.max(r.h,r.w);
      geo.setDrawRange(0,d<(quality>1?196:350)?geo.index.count:geo.userData.distant);
    }
  }
  dispose(){
    this.sky.weather.group.position.set(0,0,0);
    if(this.decor)for(const o of this.decor)o.visible=true;
    this.sky.releasePhotos();
    this.vista.dispose();
  }
}
