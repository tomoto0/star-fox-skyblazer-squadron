import * as T from 'three';
import { hazardPlan } from './hazardPath.mjs';

const TAU=2*Math.PI;
const randomFor=seed=>()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
};
const C=n=>new T.Color(n);
const facets=new Map();
function template(type) {
  if(!facets.has(type)){
    const geo=type==='leaf'?new T.OctahedronGeometry(1,0):
      type==='crag'?new T.IcosahedronGeometry(1,4):
      type==='boulder'?new T.IcosahedronGeometry(1,1):
      type==='bush'?new T.IcosahedronGeometry(1,0):
      type==='hoop'?new T.TorusGeometry(1,.021,5,64):new T.BoxGeometry();
    facets.set(type,geo.index?geo.toNonIndexed().attributes.position:geo.attributes.position);
    geo.dispose();
  }
  return facets.get(type);
}

// Static cliff faces, individual leaves and far scenery share one
// indexed mesh per section. Kind 1 = foliage, 2 = falling water, 3 = lava,
// 4 = self-lit detail, 5 = pitted orbital iron, 6 = whitewater. Positions are local to avoid swimming textures.
class Landscape {
  constructor(seed) {
    this.rand=randomFor(seed);this.xyz=[];this.rgb=[];this.kind=[];this.index=[];
    this.m=new T.Matrix4();this.v=new T.Vector3();this.q=new T.Quaternion();
  }
  add(x,y,z,c,k=0,light=1) {
    this.xyz.push(x,y,z);this.rgb.push(c.r*light,c.g*light,c.b*light);
    return this.kind.push(k)-1;
  }
  quad(a,b,c,d,color,kind=0,shade=1) {
    const i=this.kind.length;
    for(const p of [a,b,c,d])this.add(...p,color,kind,shade);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  put(type,x,y,z,w,h,d,c,k=0,rx=0,ry=0,rz=0) {
    const p=template(type),v=this.v;
    this.q.setFromEuler(new T.Euler(rx,ry,rz));
    this.m.compose(v.set(x,y,z),this.q,new T.Vector3(w,h,d));
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      if(k===5){
        // A smooth field sampled at shared vertices keeps cracks closed
        // even on the unindexed, flat-shaded iron faces.
        const q=v.x*4+v.z*2+x*.51, latitude=v.y*5+z*.07;
        const rough=.128*Math.sin(q)*Math.sin(latitude)+.054*Math.cos(q*2.9-latitude*1.81);
        v.multiplyScalar(.972+rough);
      }
      v.applyMatrix4(this.m);
      this.index.push(this.add(v.x,v.y,v.z,c,k));
    }
  }
  // Layered rock contours with undercuts. Match each collider to the
  // adjacent pair of radial sections rather than the full pillar base.
  pillar(x,z,height,r,zone,collide) {
    const jade=zone.id==='jade',mesa=zone.id==='mesa',lava=zone.id==='rift';
    const base=C(zone.rock.base), top=C(zone.rock.top),hi=C(zone.rock.rim);
    const sides=mesa?28:24, teeth=this.rand()*19, twist=this.rand()*.41;
    const rings=jade?[1,.84,.75,.77,.66,.63,.73,.61,.63,.57,.65,.69,.51]:
      mesa?[1,.86,.69,.68,.72,.53,.54,.49,.52,.59,.56,.7,.73,.62]:
      [1,.79,.66,.57,.41,.37,.31,.25];
    let last=-1,y0=-5;
    for (let i=0;i<rings.length;i++) {
      const t=i/(rings.length-1);
      const y=-5+(height+5)*t;
      const color=base.clone().lerp(top,.18+.75*t);
      if(mesa && [4,7,11,12].includes(i))color.lerp(hi,.44);
      if(jade && i>=rings.length-2)color.lerp(hi,.68);
      if(lava && i===rings.length-1)color.copy(hi);
      const start=this.kind.length;
      for(let j=0;j<sides;j++){
        const angle=j*TAU/sides, a=angle+twist*t;
        const ridge=1+.043*Math.sin(11*angle+teeth+t*.9)+.082*Math.sin(4*angle+teeth)+.065*Math.cos(5*angle+teeth+t*4);
        const R=r*rings[i]*ridge;
        this.add(x+R*Math.cos(a),y+Math.sin(2*angle+teeth+1.31*t)*2.3,z+R*Math.sin(a),
          color,0,(.79+.21*this.rand())*(i%4===2?.76:1));
      }
      if(i) {
        for(let j=0;j<sides;j++){
          const b=(j+1)%sides;
          this.index.push(last+j,start+j,start+b,last+j,start+b,last+b);
        }
        if(collide && y0<128)collide(x,(y0+y)/2,z,r*(rings[i]+rings[i-1])*.498,(y-y0)*.5+.35,14);
      }
      last=start;y0=y;
    }
    const pole=this.add(x,height+1,z,jade?hi:top,lava?3:0);
    for(let j=0;j<sides;j++)this.index.push(last+j,pole,last+(j+1)%sides);
  }
  // Cooling basalt fractures into hexagonal columns. The largest stacks
  // stand in the background beyond the outer flight boundary.
  colonnade(x,z,height,zone) {
    const charcoal=C(zone.rock.base),purple=C(zone.rock.top),amber=C(zone.rock.rim);
    for(let j=0;j<13;j++){
      const u=j*2.4, radius=7+this.rand()*6, spread=12*Math.sqrt(j);
      const cx=x+spread*Math.cos(u),cz=z+spread*Math.sin(u);
      const h=height*(1.15-j*.044+this.rand()*.33);
      const ring=(k,y,r)=>[cx+Math.cos(k*TAU/6)*r,y,cz+Math.sin(k*TAU/6)*r];
      const tilt=1.2+this.rand()*1.6;
      for(let k=0;k<6;k++){
        const a=y=>ring(k,y,radius),b=y=>ring(k+1,y,radius);
        const rim=i=>ring(i,h+tilt*Math.cos(i*TAU/6),radius*.78);
        const shade=.72+.31*Math.cos(k*TAU/6);
        this.quad(a(-4),a(h-6),b(h-6),b(-4),charcoal.clone().lerp(purple,.54),0,shade);
        this.quad(a(h-6),a(h-4),b(h-4),b(h-6),j%4?purple:amber,j%4?0:4,shade);
        this.quad(a(h-4),rim(k),rim(k+1),b(h-4),purple,0,shade*1.36);
        if(k<2)this.quad(rim(k*3),rim(k*3+1),rim(k*3+2),rim(k*3+3),purple,0,1.48);
      }
    }
  }
  tree(x,y,z,s) {
    const r=this.rand;
    this.put('box',x,y+s*.6,z,s*.27,s*1.67,s*.23,C(0x462f29),0,.13,0,.08);
    for(let j=0;j<6;j++) {
      const a=TAU*j/6;
      const f=s*(.45+.59*r());
      this.put('bush',x+Math.cos(a)*s*.68,y+s*(1.69+.8*r()),z+Math.sin(a)*s*.68,
        f*1.25,f*.72,f,C([0x25814b,0x6fa942,0xbdce4d,0x17644c][j%4]),1,.17,a,.05);
    }
    for(let i=0;i<10;i++){
      const a=i*2.4;
      this.put('leaf',x+s*Math.cos(a),y+s*1.57,z+s*Math.sin(a),
        s*.83,s*.11,s*.4,C(i%2?0x9dc83d:0x339361),1,0,-a,.44);
    }
  }
  spill(x,y,z,side,hot) {
    const c=C(hot?0xff8624:0xb5fcff);
    for (let q=-2;q<=2;q++) {
      let prior;
      const width=hot?2.31:4.96;
      for(let j=0;j<=17;j++) {
        const t=j/17, along=side*(x-4-14*t-14*t*t),h=y*(1-t*t);
        const w=width*(.87+.48*t),offset=z+q*width*(1+.24*t);
        const section=[[along+side*Math.abs(q)*1.18,h,offset-w*.53],[along,h,offset+w*.53]];
        if(prior)this.quad(...prior,section[1],section[0],c,hot?3:2,.65+.35*this.rand());
        prior=section;
      }
    }
    // Broken water at the foot of a cataract, or a dark lava delta.
    // These are purely visual waves, flush with the water/rock surface.
    const toe=side*(x-32);
    for(let i=0;i<21;i++){
      const a=i*2.4;
      this.put('bush',toe+Math.sin(a)*8,.23,z+Math.cos(a)*14,3.3+i%4,1+i%3*.55,
        3.7+i%3,hot?C(0x391325):c,hot?0:6,.23,a);
    }
  }
  // An overhead span breaks above the pilot. Its intact shoulders sit
  // beyond the lateral limits and the crown above maximum flight height.
  bridge(z,rock) {
    const base=C(rock.base),rim=C(rock.rim);
    for(let i=-12;i<=12;i++){
      const u=i/12,x=u*232;
      this.put('boulder',x,174-15*u*u,z,17.5,14+this.rand()*8,17,base.clone().lerp(rim,.31+.39*this.rand()),0,u,u*.4,u*.1);
      for(let k=0;k<3;k++)this.put('bush',x+this.rand()*15-8,157-12*u*u,z+6,8,11,8,
        base.clone().lerp(rim,.24+this.rand()*.28),0,.23,k,.47);
    }
  }
  finish(group,material) {
    if(!this.index.length)return;
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',this.xyz,3],['color',this.rgb,3],['kind',this.kind,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    g.setIndex(this.index);g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);mesh.name='Strata and canopy';
    mesh.userData.noCollide=true;group.add(mesh);
  }
}

const noise=`
float hsh(vec2 p) {
  vec3 u=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  u+=dot(u,u.yxz+33.33);
  return fract((u.x+u.y)*u.z);
}
float grain(vec2 p) {
  vec2 f=fract(p);f=f*f*(3.-2.*f);
  vec2 a=floor(p);
  return mix(mix(hsh(a),hsh(a+vec2(1,0)),f.x),mix(hsh(a+vec2(0,1)),hsh(a+1.),f.x),f.y);
}`;

export function vistaMaterial(clock) {
  const m=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,uniforms:{clock},
    vertexShader:`
      attribute float kind;
      uniform float clock;
      varying vec3 pos,n,c;
      varying float type;
      void main(){
        pos=position;c=color;n=normal;type=kind;
        if(kind==1.) pos.x+=.6*sin(.09*pos.z+clock*1.4+pos.x*.06);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      ${noise}
      uniform float clock;
      uniform float fogEnd;uniform vec3 fogTint;
      varying vec3 pos,n,c;
      varying float type;
      void main() {
        vec3 N=normalize(n);
        vec2 uv=vec2((pos.x+pos.z)*.34,pos.y)*.23;
        float b=grain(uv*.39);
        float d=grain(uv*4.+3.*b);
        float v=.68+.2*d+.25*b+.14*grain(uv*12.);
        float strata=.69+.31*smoothstep(.03,.14,abs(fract(pos.y*.215+b*.73+.06*d)-.5));
        float diff=.43+.79*max(0.,dot(N,vec3(-.52,.68,.49)));
        // Wind-cut fissures run down the relief while sediment bends around it.
        float groove=grain(uv*vec2(6.3,.38)+.48*b);
        float fissure=abs(groove-.31+.08*d);
        float cut=smoothstep(.012,.067,fissure);
        float face=.65+.26*groove+.23*cut+.15*abs(d-b);
        vec3 col=c*(v*diff*strata*face);
        col+=c*(.33*diff*smoothstep(.86,.99,groove)*d);
        if(type>.5 && type<1.5)col=c*(.55+.82*d)*(.82+.35*N.y);
        if(type>1.5 && type<3.5){
          bool hot=type>2.5;
          vec2 stream=vec2((pos.x+pos.z)*.45,(pos.y+clock*(hot?15.:57.))*.064);
          float flow=grain(stream)+.39*grain(stream*3.2);
          col=hot?mix(vec3(.34,.008,.001),vec3(1.85,.71,.032),flow):
            mix(vec3(.02,.33,.47),vec3(.94,1.32,1.29),flow);
        }
        if(type>3.5 && type<4.5)col=c*1.42;
        if(type>4.5 && type<5.5){
          vec2 plate=vec2(pos.x-.62*pos.z,pos.y+.75*pos.z);
          float iron=grain(plate*.12+b)+.33*grain(plate*.8);
          float pit=smoothstep(.24,.49,iron);
          float edge=smoothstep(.5,.81,iron);
          float light=max(0.,dot(N,vec3(-.54,.69,-.48)));
          float amber=pow(max(0.,dot(N,vec3(.67,.61,-.42))),4.);
          float frost=pow(1.-abs(N.z),3.);
          col=mix(vec3(.012,.014,.041),c,.12+.25*edge);
          col=col*vec3(.58,.66,.85)*(.17+pit)*(.44+.44*d);
          col+=c*(.08+.86*light+.31*frost)*(.19+.77*iron);
          col+=vec3(.78,.36,.135)*amber*(.16+.64*edge);
        }
        if(type>5.5)col=mix(vec3(.036,.57,.53),vec3(1.02,1.28,1.36),grain(uv+clock*1.6)+d*.42);
        float depth=gl_FragCoord.z/gl_FragCoord.w;
        col=mix(col,fogTint,smoothstep(190.,fogEnd,depth)*.97);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  m.uniforms.fogTint={value:C(0x6096ba)};m.uniforms.fogEnd={value:1580};
  m.userData.shared=true;
  return m;
}

export function frontierFloor(zone,clock) {
  const m=new T.ShaderMaterial({
    uniforms:{clock,tint:{value:C(zone.fog.color)}},
    defines:{LAND:zone.id==='jade'?1:zone.id==='mesa'?2:3},
    vertexShader:`
      varying vec2 coord; varying vec3 eye; uniform float clock;
      void main(){
        coord=vec2(position.x,uv.y);
        vec3 p=position;
        #if LAND==1
          p.z+=.19*sin(clock*1.4+coord.y*.21+p.x*.085);
        #endif
        eye=cameraPosition-(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      ${noise}
      varying vec3 eye; uniform vec3 tint; uniform float clock;
      varying vec2 coord;
      void main() {
        vec2 q=coord*.068;
        float b=grain(q*.3);
        float d=grain(q*2.1+2.*b);
        vec3 col;
        #if LAND==1
          float r=grain(vec2(q.x,q.y*3.+clock*.91)+b*4.);
          float l=grain(vec2(q.x*.85,q.y*7.-clock*1.7)+2.*r);
          vec3 N=normalize(vec3((r-.5)*.42,1.,(l-.5)*.36+.07*sin(q.y*1.2+clock)));
          vec3 V=normalize(eye), R=reflect(-V,N);
          float fresnel=.028+.97*pow(1.-max(0.,dot(V,N)),5.);
          vec3 canopy=mix(vec3(.016,.083,.049),vec3(.5,.9,.95),smoothstep(.14,.49,abs(R.y)+.2*d));
          float shoal=smoothstep(55.,176.,abs(coord.x))*.26;
          col=mix(vec3(.002,.048,.109),vec3(.016,.53,.44),b*.4+r*.24+d*.19+shoal);
          col=mix(col,canopy,fresnel*.71);
          col+=vec3(1.,.97,.83)*pow(max(0.,dot(R,normalize(vec3(.26,.27,-1.)))),97.);
          col+=vec3(.54,.97,.94)*smoothstep(.67,.91,l*.52+r*.31+d*.17)*.64;
        #elif LAND==2
          float line=sin(q.y*7.+14.*b+3.2*d);
          col=mix(vec3(.14,.044,.063),vec3(.73,.32,.12),b*.63+d*.3+.07*line);
          col+=.066*grain(q*17.);
        #else
          vec2 p=q*.61+.29*vec2(b,d)+.03*vec2(sin(clock),clock);
          float r1=2.,r2=2.;
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
            vec2 k=vec2(float(i),float(j));
            vec2 v=k+.19+.62*vec2(hsh(floor(p)+k),hsh(floor(p)+k+5.8))-fract(p);
            float u=dot(v,v);
            if(u<r1){r2=r1;r1=u;}else r2=min(r2,u);
          }
          float seam=sqrt(r2)-sqrt(r1);
          float heat=.54+.28*sin(clock+4.*q.x+d)+.15*b;
          col=mix(vec3(.024,.008,.023),vec3(.21,.033,.023),d);
          col+=mix(vec3(.89,.025,.001),vec3(1.5,.52,.019),heat)*(1.-smoothstep(.021,.12,seam));
        #endif
        col=mix(col,tint,smoothstep(90.,980.,gl_FragCoord.z/gl_FragCoord.w));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  m.userData.shared=true;
  return m;
}

export function buildFrontier(chunk,zone,ordinal,wave,collide,material,floor) {
  const space=wave>=25,jade=wave===22,mesa=wave===23;
  const g=new Landscape(ordinal*1927+wave*473);
  const rand=g.rand;
  if(!space){
    const tile=new T.Mesh(new T.PlaneGeometry(1650,300,44,18),floor);
    const {position,uv}=tile.geometry.attributes;
    for(let i=0;i<uv.count;i++)uv.setY(i,position.getY(i)+ordinal*300+150);
    tile.rotation.x=-Math.PI/2;tile.position.z=-150;
    tile.userData.noCollide=true;
    chunk.add(tile);
  }
  for(const s of [-1,1]){
    if(space){
      const tint=C(zone.rock.rim),base=C(zone.rock.base);
      // A skewed orbital belt with a high debris lane over the chase
      // camera. Collision volumes are sliced through each near ellipsoid.
      for(let i=0;i<(wave===26?19:28);i++){
        const close=i<3;
        const r=close?18+rand()*21:2+rand()**3*28;
        const x=s*(close?(wave===26?233:142)+rand()*39:251+rand()*378);
        const z=close?-48-i*100:-300*rand();
        const y=close?rand()*115:-64+rand()*249-.29*x;
        const c=base.clone().lerp(tint,.09+rand()*.49);
        g.put(close?'crag':r>10?'boulder':'bush',x,y,z,r,r*(close?.78:.46+rand()*.74),
          r*(close?.96:.65+rand()*.5),c,5,rand()*.42,rand()*6.28,rand()*(close?.4:3.14));
        if(close&&wave===25)for(let j=-2;j<3;j++)
          collide(x,y+r*.312*j,z,r*Math.sqrt(1-(j*.39)**2)*.97,r*.158,15);
      }
      if(ordinal%3===0){
        for(let i=0;i<4;i++) {
          g.put('hoop',s*364,78,-184-9*i,162,162,107,C(i===3?zone.rock.rim:0x5e526f),i===3?4:0,.67,s*.86,.22);
        }
      }
    }else{
      const lava=wave===24;
      for(let i=0;i<9;i++){
        const close=i<3;
        const z=close?-52-i*99:-rand()*300;
        const x=close?156+rand()*27:271+rand()*350;
        const r=close?33+rand()*18:56+rand()*61;
        const height=close?63+rand()*70:94+rand()*220;
        if(lava && !close && i%2===0) {
          g.colonnade(s*x,z,height,zone);
          continue;
        }
        g.pillar(s*x,z,height,r,zone,close?collide:null);
        if(jade){
          for(let j=0;j<(close?5:2);j++) {
            const a=j*TAU/5;
            g.tree(s*x+Math.cos(a)*r*.29,height-1,z+Math.sin(a)*r*.29,5+rand()*10);
          }
          for(let j=0;j<16;j++) {
            const a=j*TAU/16;
            const l=8+rand()*17;
            g.put('leaf',x*s+r*.61*Math.cos(a),height-l*.53,z+r*.61*Math.sin(a),
              2.4,l,2.3,C(j%3?0x498627:0x287559),1,.12,a,.11);
          }
        }
        if(close && (i+ordinal+(s>0?1:0))%2===0 && !mesa)
          g.spill(x-r*(lava?.38:.74),height,z,s,lava);
        if(mesa)for(let j=0;j<3;j++){
          const color=C(j===1?0xd9884d:0x683343);
          g.put('boulder',s*x,height+j*2,z,r*(.75-j*.12),4,r*(.62-j*.11),color,0,0,j);
        }
      }
    }
  }
  for(const trap of hazardPlan(wave,ordinal))if(trap.kind==='rock')g.bridge(-trap.s,zone.rock);
  g.finish(chunk,material);
}

// The original routes retain their combat geometry. Repeating headlands
// acquire different silhouettes, skyline depth and rhythmic landmarks.
export function distantLandmarks(chunk,zone,ordinal,wave,material) {
  const g=new Landscape(wave*823+ordinal*4951);
  const variant=wave%3,night=wave>=13;
  const s=(ordinal+wave)%2?-1:1;
  const x=s*(270+g.rand()*98), z=-145;
  const rock=C(zone.rock.base),rim=C(zone.rock.rim),lamp=C(night?0x70fffe:0xffdb81);
  for(const trap of hazardPlan(wave,ordinal))if(trap.kind==='rock'){
    g.bridge(-trap.s,zone.rock);
    for(const side of [-1,1])g.pillar(side*225,-trap.s,161,57,zone,null);
  }
  if(zone.id==='sea'){
    g.pillar(x,z,34,48,zone,null);
    for(let i=0;i<3+variant;i++){
      const h=16+i*19;
      g.put('box',x,37+h*.5,z,h*.34+14,h,18,rock,0,0,.31);
      g.put('box',x,37+h,z,21+h*.36,2,22,rim,0,0,.31);
      g.put('box',x-s*11,36+h,z+12,8,1.1,9,lamp,4);
    }
    g.put('hoop',x,136,z,42+variant*9,42+variant*9,54,rim,0,0,.47);
  } else if(zone.id==='gorge'){
    g.pillar(x,z,132,63,zone,null);
    for(let j=0;j<6;j++)g.tree(x+(j-3)*12,129,z+32*Math.sin(j),7+variant*3);
    g.spill(Math.abs(x)-46,128,z,s,false);
  } else if(zone.id==='ember'){
    for(let j=0;j<5;j++){
      const h=66+g.rand()*136;
      g.pillar(x+s*27*j,z+(j-2)*35,h,33,zone,null);
      if(j%2===0)g.spill(Math.abs(x)+27*j-17,h,z+(j-2)*35,s,true);
    }
  } else if(zone.id==='dune'){
    for(let j=0;j<5;j++){
      const h=70+variant*13+38*Math.sin(j*.82);
      g.put('box',x+j*22*s,h*.45,z+j*29,19,h,21,rock,0,.21,.67,s*.22);
      g.put('box',x+j*22*s,h*.92,z+j*29,25,6,27,rim,0,.21,.67,s*.22);
      g.put('box',x+j*22*s,h*.87,z+j*29,21,1.66,23,lamp,4,.21,.67,s*.22);
    }
  } else {
    for(let j=0;j<13;j++){
      const h=50+g.rand()*103;
      g.put('leaf',x+g.rand()*74*s,h*.69,z+(j-6)*14,19,h,22,
        rim.clone().lerp(rock,.27+.56*g.rand()),0,.14,j,s*(.05+variant*.08));
    }
    if(wave%2===0)g.put('hoop',x,183,z,96,96,114,lamp,4,.87,s*.3,.35);
  }
  g.finish(chunk,material);
}
