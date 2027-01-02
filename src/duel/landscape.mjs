import { coastMask } from './shore.mjs';
import { landforms } from './relief.mjs';
import { paintMassif, horizon } from './scenery.mjs';
import { skin } from './stone.mjs';
import { seabirds } from '../world/currents.js';
import { Vapour } from '../world/vapour.mjs';
import * as T from 'three';
import { Landscape, vistaMaterial } from '../world/frontier.mjs';
import { meadow, cataract, skerries, scatter, tree } from '../world/ecology.mjs';
import { cliffGarden } from '../world/botany.mjs';
import { stratovolcano } from '../world/volcano.mjs';
import { facility } from '../world/airfield.mjs';
import { arenaFluid } from '../world/terrain.js';
import { ZONES } from '../world/palettes.js';

const tau=Math.PI*2;
const C=n=>new T.Color(n);

// Colour the same vertices used by the contact solver. Vegetation and
// waterfalls are anchored to the terraces, not an enclosing ellipsoid.
function carve(g,r,map,zone) {
  const {w,h,kind,seed}=r;
  const island=kind==='island',hot=map.base==='ember',orbit=map.base==='space';
  const {vertices,index,slices,rows}=skin(r);
  const base=C(orbit?0x4b4860:zone.rock.base),ridge=C(orbit?0xb5bac1:zone.rock.top);
  const seam=C(hot?0xe26527:island?0xffdd9a:0xb9b7a1),tone=new T.Color();
  const moss=C(map.base==='sea'?0x436b2b:0x405729),frost=C(0x9fcbde);
  for(const {p,a,alt,grit,split,stratum,pit} of vertices){
    const level=p.y;
    tone.copy(base).lerp(ridge,.29+.25*alt+.16*grit+.13*Math.cos(a*7));
    if(!orbit && !hot && (island || alt>.84)){
      const beach=island && level<9+2*grit;
      tone.lerp(beach?seam:moss,beach?.82:.46+.18*grit);
    }else if(orbit){
      tone.lerp(frost,Math.min(.84,Math.max(0,4.8*pit+.28*grit))).multiplyScalar(1+1.85*pit);
    }else if(Math.cos(stratum*.47)>.87)tone.lerp(seam,.18);
    if(!hot&&!island&&!orbit&&alt>.18){
      const lichen=split+.21*grit+.24*alt+.12*Math.sin(stratum*.67+seed);
      tone.lerp(moss,Math.max(0,Math.min(.88,lichen)));
    }
    const fracture=Math.sin(a*5+alt*4+seed+.53*grit);
    const heat=hot?Math.max(0,1-level*.044,alt>.05?(fracture-.83)*6:0):0;
    g.add(p.x-r.x,p.y-r.y,p.z-r.z,tone,hot?8:orbit?5:0,
      .88+.21*grit+.11*Math.cos(a)+.35*split,a,heat);
  }
  for(const i of index)g.index.push(i);
  if(hot||orbit)return;
  const top=vertices.at(-1).p;
  const size=Math.min(island?47:24,w*(island?.31:.32));
  meadow(g,g.detail,top.x-r.x,h-1.7,top.z-r.z,size,map.stage,island?6:3);
  if(island){
    for(let j=0;j<4;j++){
      const a=tau*j/4+.68;
      meadow(g,g.detail,Math.cos(a)*w*.53,h*.82,Math.sin(a)*r.d*.53,size*.58,map.stage,2,false);
    }
  }else{
    const anchor=(i,j)=>vertices[1+(i-1)*slices+j].p;
    for(let i=0;i<30;i++){
      const j=Math.floor(g.detail()*slices),a=j*tau/slices;
      const p=anchor(rows-1-Math.floor(12*g.detail()),j);
      const x=p.x-r.x,y=p.y-r.y,z=p.z-r.z;
      cliffGarden(g,x,y,z,a,3.5+g.detail()*6,true);
      if(i%3===0&&y>h*.63)tree(g,g.detail,x,y-1.3,z,5.4+3.4*g.detail(),map.stage);
    }
    if(kind==='falls'){
      const side=Math.sign(r.x);
      const p=anchor(Math.floor(rows*.76),side>0?slices/2:0);
      cataract(g,g.detail,p.x-r.x+side*4,p.y-r.y,p.z-r.z,side,w*.54,w*.52);
    }
  }
  if(r.y===0){
    skerries(g,0,0,w,1,!island);
    skerries(g,0,0,w,-1,!island);
  }
}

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
function starfield(scene,clock) {
  const rand=scatter(2309),data=[],colors=[],flux=[];
  for(let i=0;i<4900;i++){
    const a=rand()*tau;
    const y=i<3350?2*rand()-1:.26*Math.sin(a+.42)+(rand()+rand()-1)*.25;
    const r=Math.sqrt(1-y*y);
    data.push(2400*r*Math.cos(a),2400*y,2400*r*Math.sin(a));
    const f=rand()**5,warm=rand()>.77;
    colors.push(warm?.95:.48+f*.28,.57+f*.24,warm?.42:.96);
    flux.push(f*(i<3350?1:.55),a*5.44+i*.12);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('flux',new T.Float32BufferAttribute(flux,2));
  const stars=new T.Points(geo,new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`
      attribute vec2 flux;
      varying vec3 tint;
      varying float power;
      uniform float clock;
      void main(){
        tint=color;power=flux.x;
        gl_PointSize=1.42+6.7*flux.x*flux.x+.24*sin(clock*.82+flux.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float power;
      void main(){
        vec2 p=abs(gl_PointCoord-.5);
        float r=length(p);
        float spike=exp(-min(p.x,p.y)*41.)*max(0.,1.-r*2.)*power;
        float disc=exp(-r*r*(13.+73.*power));
        gl_FragColor=vec4(tint,(.49+.61*power)*disc+spike*.28);
      }`
  }));
  scene.add(stars);
  return stars;
}

// Small circling formations follow the warm air rising off the water.
function flock(scene,clock,coast){
  const birds=seabirds(clock),pose=new T.Object3D();
  const paths=coast?[[72,54,-233,93,46],[-185,65,254,81,51],[375,99,311,52,86]]:
    [[-13,78,-95,74,52],[-12,155,183,81,69],[39,99,391,65,57]];
  scene.add(birds);
  return (time,quality)=>{
    birds.count=quality>1?8:24;
    for(let i=0;i<birds.count;i++){
      const group=Math.floor(i/8),place=i%8-3;
      const [cx,cy,cz,w,d]=paths[group];
      const a=time*(.19+group*.041)+group*2.21-Math.abs(place)*.13;
      const x=w+place*3.2,z=d+place*3.2;
      pose.position.set(cx+x*Math.cos(a),cy+9*Math.sin(2*a)+1.93*place+2.1*Math.cos(1.6*time+i),cz+z*Math.sin(a));
      pose.rotation.set(.09*Math.cos(2*a),Math.atan2(x*Math.sin(a),-z*Math.cos(a)),.28+.15*Math.sin(a+i),'YXZ');
      pose.scale.setScalar(1.31+.24*Math.sin(i*4.2));
      pose.updateMatrix();birds.setMatrixAt(i,pose.matrix);
    }
    birds.instanceMatrix.needsUpdate=true;
  };
}

// Faint updrafts sit over the molten surface. A single transparent
// point batch drifts toward the crater rim and cools as it rises.
function embers(scene,clock,map){
  const random=scatter(425),positions=[],seeds=[];
  for(const r of map.rocks){
    if(r.kind!=='basalt')continue;
    for(let i=0;i<54;i++){
      const a=tau*random(),reach=1.04+.42*random();
      positions.push(r.x+Math.cos(a)*r.w*reach,2,r.z+Math.sin(a)*r.d*reach);
      seeds.push(random(),random());
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seeds,2));
  const material=new T.ShaderMaterial({
    uniforms:{clock},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      attribute vec2 seed;
      varying float intensity;
      void main(){
        float t=fract(clock*(.133+.086*seed.x)+seed.y);
        vec3 p=position;
        p.y+=t*(39.+136.*seed.x);
        p.xz+=t*vec2(36.+14.*sin(8.*t+seed.x*9.),9.*cos(seed.y*13.+11.*t));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=-eye.z;
        intensity=sin(t*3.14159)*smoothstep(12.,37.,d)*(1.-smoothstep(290.,670.,d));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(440./max(1.,d),1.,5.);
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.43,.093,intensity*(1.-smoothstep(.09,.5,r)));
      }`
  });
  const points=new T.Points(geometry,material);
  points.frustumCulled=false;
  scene.add(points);
}

// Beyond the turn-back boundary, a tilted debris belt gives a stable
// visual reference when the dock and planet leave the field of view.
function debrisBelt(scene){
  const rng=scatter(6037);
  const material=new T.MeshStandardMaterial({color:0x8b8a9d,flatShading:true,roughness:.9});
  // Reserve a denser, chipped silhouette for the large fragments. Tiny
  // grit still shares a single low-detail mesh at this viewing distance.
  const small=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,862);
  const stone=new T.IcosahedronGeometry(1,2);
  const pos=stone.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const worn=.9+.13*Math.sin(4*x-2*y)+.12*Math.cos(6*z+x)+.088*Math.sin(x*9-y*5+2*z);
    pos.setXYZ(i,worn*x,Math.min(.62,worn*y),worn*z);
  }
  stone.computeVertexNormals();
  const large=new T.InstancedMesh(stone,material,862);
  const belt=new T.Group();
  belt.add(small,large);
  small.count=large.count=0;
  const pose=new T.Object3D();
  for(let i=0;i<862;i++){
    const a=tau*rng(),r=1440+520*rng(),w=1.6+19*rng()**4;
    pose.position.set(r*Math.cos(a),(rng()-.5)*169+34*Math.sin(3*a),r*Math.sin(a));
    pose.rotation.set(rng()*tau,a,rng()*tau);
    pose.scale.set(w*(.8+.5*rng()),w*.6,w*1.42);
    pose.updateMatrix();
    const batch=w>9?large:small;
    batch.setMatrixAt(batch.count++,pose.matrix);
  }
  belt.rotation.set(.4,0,-.37);
  scene.add(belt);
  return belt;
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
    if(map.base==='ember')this.vista.defines.DUEL_BASALT=1;
    if(orbit)this.vista.defines.DUEL_REGOLITH=1;
    this.vista.uniforms.fogTint.value.setHex(zone.fog.color);
    this.vista.uniforms.fogEnd.value=zone.fog.far;
    this.vista.uniforms.leafSun=this.sky.uniforms.uSunDir;
    if(orbit){
      dock(scene,this.vista);
      this.stars=starfield(scene,this.clock);
      this.belt=debrisBelt(scene);
      this.sky.skyDecor.visible=true;
      this.decor=this.sky.skyDecor.children.filter(o=>o!==this.sky.giant.root && o.visible);
      for(const o of this.decor)o.visible=false;
      this.sky.giant.rings.visible=true;
    }else{
      if(map.base!=='ember')this.birds=flock(scene,this.clock,map.base==='sea');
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
        carve(g,r,map,zone);
        g.finish(group,this.vista);
        detailBounds(group);
      }
      scene.add(group);
    }
    if(map.base==='ember'){
      embers(scene,this.clock,map);
      const g=new Landscape(37);
      for(let i=0;i<6;i++){
        const a=tau*i/6;
        stratovolcano(g,g.detail,1430*Math.sin(a),1430*Math.cos(a),325,425+102*Math.sin(i*4),9);
      }
      g.finish(scene,this.vista);
    }
    if(!orbit){
      // Bake the offsets once. Spray and heat haze then remain attached
      // to the same rock from either side of the arena.
      const sources=[];
      for(const group of [scene,...scene.children]){
        const {x,y,z}=group.position;
        for(const [a,b,c,w,h,type] of group.userData.vapour||[]){
          sources.push([a+x,b+y,c+z,w,h,type]);
          if(type===0 && b<6)sources.push([a+x,b+y+9,c+z,1.35*w,1.9*h,0]);
        }
      }
      if(map.base==='ember')for(const r of map.rocks){
        if(r.kind==='basalt'){
          sources.push([r.x,r.y+r.h+4,r.z,r.w*.66,52,2]);
          sources.push([r.x-r.w,14,r.z,43,27,1]);
        }
      }
      if(sources.length){
        this.clouds=new Vapour(scene,this.clock);
        this.emitters=[{visible:true,userData:{vapour:sources}}];
      }
    }
  }
  update(dt,camera,quality){
    this.sky.update(dt,camera);
    this.sky.weather.group.position.copy(camera.position);
    this.clock.value+=dt;
    this.birds?.(this.clock.value,quality);
    this.clouds?.update(this.emitters,quality,camera.matrixWorldInverse);
    if(this.water)this.water.value=this.clock.value;
    if(this.stars){
      this.belt.rotation.y+=dt*.0022;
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
