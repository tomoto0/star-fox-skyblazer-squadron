import { cliffGarden } from './botany.mjs';
import { squall, lavaFountain, meteorTrains, flowVertex, flowFragment } from './flow.mjs';
import { deposit } from './landforms.mjs';
import { columns, desertShelf, drift, lavaChute, rockBridge } from './geology.mjs';
import { beacon, aqueduct, chimneys, sunGate, gantry, iceSpurs } from './monuments.mjs';
import { skyline, specimen } from './outcrops.mjs';
import { waterBindings, mirrorGLSL } from './waterMirror.mjs';
import { sprigAtlas } from './sprigs.mjs';
import { coastalStation } from './airfield.mjs';
import { formation, weathering, mineralGLSL, reliefMap } from './bedrock.mjs';
import * as T from 'three';
import { hazardPlan } from './hazardPath.mjs';
import { meadow, scatter, cataract, riverShelf, skerries } from './ecology.mjs';
import { stratovolcano, clinkerField, lavaGLSL } from './volcano.mjs';

const TAU=2*Math.PI;
const C=n=>new T.Color(n);
const facets=new Map();
function template(type) {
  fullGame: if(type==='Iron'||type==='Breccia')return specimen(type).attributes.position;
  if(!facets.has(type)){
    const geo=type==='leaf'?new T.OctahedronGeometry(1,0):
      type==='crag'?new T.IcosahedronGeometry(1,7):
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
// 4 = self-lit detail, 5 = pitted orbital iron, 6 = whitewater, 7 = volcanic ash, 8 = scoria, 9 = surf.
// 10 = machined metal, 11 = beacon or illuminated inlay, 12 = ice. Positions are local to avoid swimming textures.
export class Landscape {
  constructor(seed) {
    this.rand=scatter(seed);this.detail=scatter(seed^0x7849ab);this.xyz=[];this.rgb=[];this.kind=[];this.index=[];this.local=[];this.detailRuns=[];
    this.m=new T.Matrix4();this.v=new T.Vector3();this.q=new T.Quaternion();
  }
  add(x,y,z,c,k=0,light=1,u=-2,v=0) {
    this.local.push(u,v);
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
    // Retain the baked strata and mineral seams in Blender's orbital
    // specimens instead of replacing every face with a single tint.
    let mineral=null;
    fullGame: if(type==='Iron'||type==='Breccia')mineral=specimen(type).attributes.color;
    this.q.setFromEuler(new T.Euler(rx,ry,rz));
    this.m.compose(v.set(x,y,z),this.q,new T.Vector3(w,h,d));
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      if(k===7) v.multiplyScalar(1+.18*Math.sin(7*v.x+z)*Math.sin(6*v.y+x)*Math.cos(v.z*8));
      if(k===5&&type!=='Iron'&&type!=='Breccia'){
        // A smooth field sampled at shared vertices keeps cracks closed
        // even on the unindexed, flat-shaded iron faces.
        const q=v.x*4+v.z*2+x*.51, latitude=v.y*5+z*.07;
        const rough=.128*Math.sin(q)*Math.sin(latitude)+.054*Math.cos(q*2.9-latitude*1.81);
        // Two shallow bowls and their uplifted impact rims rotate with the rock.
        const crater=Math.min(Math.hypot(v.x-.46,v.y-.38,v.z-.80),
          Math.hypot(v.x+.71,v.y+.52,v.z-.47)*1.26);
        const pit=.124*Math.exp(-crater*crater*12);
        const rim=.062*Math.exp(-((crater-.37)**2)*90);
        const chips=.031*Math.sin(16*v.x+z)*Math.cos(v.y*17+v.z*8);
        v.multiplyScalar(.972+rough+rim-pit+chips);
      }
      v.applyMatrix4(this.m);
      const albedo=mineral ? .74+.46*mineral.getX(i)+.67*mineral.getY(i) : 1;
      this.index.push(this.add(v.x,v.y,v.z,c,k,albedo));
    }
  }
  // Layered rock contours with undercuts. Match each collider to the
  // adjacent pair of radial sections rather than the full pillar base.
  pillar(x,z,height,r,zone,collide,rows=null) {
    const jade=zone.id==='jade'||zone.id==='gorge';
    const mesa=zone.id==='mesa'||zone.id==='dune',lava=zone.id==='rift';
    const base=C(zone.rock.base), top=C(zone.rock.top),hi=C(zone.rock.rim);
    const sides=collide?48:32, teeth=this.rand()*19, twist=this.rand()*.41;
    const type=formation(zone.id,teeth);
    const rings=jade?[1,.89,.83,.84,.74,.67,.72,.68,.62,.64,.69,.72,.64]:
      mesa?[1,.86,.69,.68,.72,.53,.54,.49,.52,.59,.56,.7,.73,.62]:
      [1,.79,.66,.57,.41,.37,.31,.25];
    const firstRow=this.kind.length;
    let last=-1,y0=-5;
    for (let i=0;i<rings.length;i++) {
      const t=i/(rings.length-1);
      const y=-5+(height+5)*t;
      const color=base.clone().lerp(top,.18+.75*t);
      if(jade) {
        const limestone=C(0x948370);
        const exposed=.24+.19*Math.sin(teeth+5*t)+.17*Math.cos(teeth*4+t*12);
        color.lerp(limestone,Math.max(0,exposed));
      }
      if(mesa && [4,7,11,12].includes(i))color.lerp(hi,.44);
      if(jade && i>=rings.length-2)color.lerp(C(0x608436),.78);
      if(lava && i===rings.length-1)color.copy(hi);
      const start=this.kind.length;
      if(rows)rows.push({start,sides,spin:twist*t});
      for(let j=0;j<sides;j++){
        const angle=j*TAU/sides, a=angle+twist*t;
        const ridge=1+.043*Math.sin(11*angle+teeth+t*.9)+.082*Math.sin(4*angle+teeth)+.065*Math.cos(5*angle+teeth+t*4);
        const joint=.068*Math.cos(7*angle+teeth+t*2.7)+.047*Math.sin(angle*14-t*7.1);
        const wear=.086*(this.detail()-.5);
        const relief=weathering(type,teeth,angle,t)*(collide?.49:.87);
        const R=r*rings[i]*(ridge+joint*.72+wear+relief);
        const bed=(.45+1.54*Math.sin(3*a+teeth)+.83*Math.cos(7*a+3*t)+wear*41)*Math.sin(t*Math.PI);
        this.add(x+R*Math.cos(a),y+bed+Math.sin(2*angle+teeth+1.31*t)*1.65,z+R*Math.sin(a),
          color,0,(.78+.32*this.rand()+joint*1.1+relief*.82)*(i%4===2?.78:1));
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
    const pole=this.add(x,height+1,z,jade?C(0x708938):top,0);
    for(let j=0;j<sides;j++)this.index.push(last+j,pole,last+(j+1)%sides);
    if(jade && collide){
      // Exposed shelves on the channel side of a limestone tower.
      // Wait for the last ring so the pillar's topology stays contiguous.
      for(let i=0;i<9;i++){
        const row=[1,3,6,9,11][i%5];
        const azimuth=(x>0?Math.PI:0)+1.17*Math.sin(i*2.4+teeth);
        const column=(Math.round(azimuth*sides/TAU)+sides)%sides;
        const at=(firstRow+row*sides+column)*3;
        const px=this.xyz[at],py=this.xyz[at+1],pz=this.xyz[at+2];
        if(py>5 && Math.abs(px)>101)
          cliffGarden(this,px,py,pz,Math.atan2(pz-z,px-x),r*(.079+.038*Math.sin(teeth+i)**2),true);
      }
    }
  }
  colonnade(x,z,height,zone) { columns(this,x,z,height,zone); }
  bridge(z,rock) { rockBridge(this,z,rock); }
  // Detail runs do not overlap. Persist the base first so changing LOD
  // only adjusts the index count of one draw, without rebuilding a chunk.
  nearOnly(start) {
    if(this.index.length>start)this.detailRuns.push([start,this.index.length]);
  }
  finish(group,material) {
    if(!this.index.length)return;
    if(this.vapour?.length)(group.userData.vapour??=[]).push(...this.vapour);
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',this.xyz,3],['color',this.rgb,3],['nature',this.local,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    // Material selectors are small integer IDs. Leave the values
    // unnormalised, including the four channels of the leaf atlas.
    g.setAttribute('kind',new T.Uint8BufferAttribute(this.kind,1));
    const tint=g.attributes.color.array;
    // A two-byte attribute stores the amplitude and phase at each leaf.
    // Compute it once from the rooted rest shape, before the LOD split.
    const wind=new Uint8Array(this.kind.length*2);
    for(const {first,last,x,y,z,h,pine} of this.trees??[]){
      const phase=Math.round(127+125*Math.sin(x*.048+z*.021));
      for(let j=first;j<last;j++){
        const v=Math.min(1.12,Math.max(0,(this.xyz[3*j+1]-y)/h));
        wind[j*2]=Math.min(255,Math.round(v*v*h*(pine?5.1:7.8)));
        wind[j*2+1]=phase;
        // Soft canopy occlusion uses the rest height. A low spreading
        // branch keeps its cool undersides as the tree sways.
        const shade=.47+.53*Math.min(1,v*v*1.24);
        tint[j*3]*=shade;
        tint[j*3+1]*=.08+.92*shade;
        tint[j*3+2]*=.25+.75*shade;
      }
    }
    g.setAttribute('bend',new T.BufferAttribute(wind,2,true));
    if(this.detailRuns.length){
      const Index=this.kind.length>65535?Uint32Array:Uint16Array;
      const indices=new Index(this.index.length);
      let skip=0,write=0;
      for(const [first,last] of this.detailRuns){
        while(skip<first)indices[write++]=this.index[skip++];
        skip=last;
      }
      while(skip<this.index.length)indices[write++]=this.index[skip++];
      g.userData.distant=write;
      for(const [first,last] of this.detailRuns)
        for(let i=first;i<last;i++)indices[write++]=this.index[i];
      g.setIndex(new T.BufferAttribute(indices,1));
    }else g.setIndex(this.index);
    g.computeVertexNormals();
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

const sprigs={value:sprigAtlas()};
export function vistaMaterial(clock) {
  const m=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,uniforms:{clock,mineral:reliefMap,sprigs,
      leafSun:{value:new T.Vector3(-.45,.74,.5).normalize()}},
    vertexShader:`
      attribute float kind;
      attribute vec2 nature, bend;
      uniform float clock;
      varying vec3 pos,n,c,toEye;
      varying float type;
      varying vec2 coord;
      void main(){
        pos=position;c=color;n=normal;type=kind;coord=nature;
        toEye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
        if(kind==1. && bend.y>0.){
          float t=clock*1.49+bend.y*5.1;
          float surge=.46+.41*sin(.52*t)+.18*sin(1.51*t-.68*bend.x);
          float arc=bend.x*surge;
          pos.x+=arc*(1.53+.34*sin(t*2.3));
          pos.y-=.12*arc*arc;
          pos.z+=arc*(.54+.34*cos(t*1.79));
          n.xz-=vec2(.098,.059)*arc*n.y;
          if(nature.x> -5.5){
            float flutter=sin(7.3*t+1.1*position.x-.52*position.z)
              +.44*cos(10.7*t+.67*position.y);
            float tip=bend.x*clamp(nature.y,0.,1.);
            pos.xyz+=tip*vec3(.119*flutter,.22*flutter,.102*cos(8.1*t+position.x));
            n.y+=tip*flutter*.37;
          }
        }else if(kind==1. && nature.x> -6.) {
          // A gust travels over the slope. Rigid roots, stronger curvature
          // near the tip, and a smaller second wave through the grass heads.
          float t=clamp(nature.y,0.,1.);
          float a=.083*position.z+.119*position.x-1.76*clock;
          float w=t*t*(.35+.65*t);
          float wave=sin(a)+.42*sin(2.41*a-.71*clock+.23*position.y);
          float sweep=w*(.14+.25*wave);
          pos.x+=sweep;
          pos.y-=sweep*sweep*.41;
          pos.z+=w*.104*cos(1.65*a+clock);
          n.x-=sweep*.43;
        }
        if(kind==2.){
          float tumble=clock*3.18-nature.y*13.4;
          float jet=nature.y*(1.41-.62*nature.y);
          pos.x+=jet*(.52*sin(tumble+pos.z*.38)+.27*cos(2.8*tumble+pos.z));
          pos.z+=jet*(.51*sin(.54*pos.z+tumble)+.23*sin(2.1*pos.z+tumble*.74));
        }
        if(kind==6.) {
          if(nature.x>=0.) {
            float t=fract(clock*(.69+.37*abs(nature.y))+nature.x);
            pos.x+=nature.y*14.*t;
            pos.y+=(8.+36.*nature.x)*t*(1.-t);
            pos.z+=sin(nature.x*83.)*t*4.;
          } else if(nature.x< -3.) {
            pos.z+=nature.y*2.36*sin(.1*pos.z+clock*1.85);
            pos.y+=nature.y*1.58*cos(clock*2.61-pos.x*.33);
          } else pos.y+=.42*sin(.71*pos.z+clock*3.9+.38*pos.x);
        }
        if(kind==4.&&nature.x>=0.){
          float t=fract(nature.x+clock*(.33+.19*abs(nature.y)));
          pos.x+=t*(36.*nature.y+9.);
          pos.y+=t*(1.-t)*(76.+222.*nature.x)-4.;
          pos.z+=cos(nature.x*81.68)*t*36.;
        }
        if(kind==9.) {
          pos.y+=.35*sin(clock*1.72+pos.x*.21+pos.z*.12);
          pos.x+=nature.y*.82*sin(clock*1.85+pos.z*.27);
        }
        if(kind==8.) {
          pos.y+=.13*sin(clock*1.29+nature.x+pos.z*.18);
        }
        if(kind==7.) {
          pos.x+=5.6*sin(.031*pos.y+clock*.46+pos.z*.012);
          pos.y+=3.4*cos(.064*pos.z+clock*.69+pos.x*.017);
        }
        if(kind>12.5) { ${flowVertex} }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        // Leaf texture and bark stay attached to the rest mesh in a gust.
        if(kind==1.)pos=position;
      }`,
    fragmentShader:`
      ${noise}
      uniform float clock;
      ${mineralGLSL}
      uniform sampler2D sprigs;
      uniform vec3 leafSun;
      uniform float fogEnd;uniform vec3 fogTint;
      varying vec3 pos,n,c,toEye;
      varying float type;
      varying vec2 coord;
      // Leaf transmission, twigs, bark and the meadow floor have no use
      // for the ridged mineral field evaluated on the surrounding cliffs.
      vec3 plantColour(vec3 N,float depth) {
        vec2 plane=vec2(pos.x*.76+pos.z*.59,pos.y+.26*pos.x-.23*pos.z);
        vec4 canopy=texture2D(mineral,pos.xz*.036+pos.y*vec2(.012,-.007));
        vec4 flecks=texture2D(mineral,plane*.157+.053*canopy.rb);
        float dapple=smoothstep(.29,.71,.57*canopy.b+.27*canopy.r+.19*flecks.b);
        float sky=clamp(.54+.43*N.y+.18*dot(N,leafSun),.12,1.);
        float veil=pow(max(0.,dot(normalize(toEye),-leafSun)),3.);
        float sun=(.26+.74*dapple)*(.37+.63*sky);
        vec3 light=mix(vec3(.52,.67,.78),vec3(1.32,1.19,.88),sun);
        float detail=1.-smoothstep(90.,325.,depth);
        if(coord.x>11.)return c*(.82+.41*sun);
        if(coord.x>=-1.1){
          // Local u offsets 0/3/6/9 pick one silhouette in the shared atlas.
          float ch=floor((coord.x+1.5)/3.);
          vec2 at=vec2(.5+.5*(coord.x-ch*3.),coord.y);
          vec4 ink=texture2D(sprigs,at);
          float mask=ch<.5?ink.r:ch<1.5?ink.g:ch<2.5?ink.b:ink.a;
          float edge=mix(.171,.26,detail);
          if(mask<edge)discard;
          float tip=smoothstep(.12,.97,at.y);
          float glow=(.078+.31*veil)*(.25+.75*dapple)*(.37+.63*tip);
          vec3 blade=c*(.47+1.1*mask+.23*tip)*light;
          blade+=vec3(.19,.205,.037)*glow*(.6+mask);
          return blade*(.85+.39*flecks.b);
        }
        if(coord.x< -12.){
          vec4 tuft=texture2D(mineral,pos.xz*.18+flecks.rb*.047);
          float sod=smoothstep(.28,.69,tuft.b+.19*(tuft.a-.5));
          float bareSoil=smoothstep(.49,.76,canopy.r+.29*(tuft.r-.5));
          vec3 soil=mix(vec3(.037,.019,.012),vec3(.109,.068,.031),tuft.a);
          vec3 turf=c*(.58+.65*tuft.r+.49*sod);
          turf=mix(turf,soil,bareSoil*(1.-.68*sod));
          turf+=vec3(.043,.058,.003)*sod*sun;
          // Broken grass lip over reddish roots and damp earth. The
          // vertical part of the mound no longer reads as a lawn.
          float bank=smoothstep(.04,.41,coord.y+.34*(tuft.b-.51)+.25*(canopy.a-.5));
          vec3 earth=soil*(.81+.77*flecks.r);
          return mix(turf,earth,bank)*light;
        }
        if(coord.x< -10.){
          // Fine holes in the canopy break up the outline against the sky.
          float pine=coord.y;
          float cover=.69*flecks.b+.21*flecks.a+.23*canopy.b;
          if(cover<.427+.028*pine+.069*detail)discard;
          float edge=smoothstep(.43,.8,cover);
          vec3 bounce=mix(vec3(.09,.104,.016),vec3(.047,.09,.043),pine);
          return c*light*(.51+.87*edge)+bounce*sun*(.18+edge*.54+.47*veil);
        }
        if(coord.x< -8.){
          vec4 wood=texture2D(mineral,vec2(plane.x+.11*canopy.r,pos.y*.091)*.31);
          float groove=smoothstep(.007,.14,wood.g+.023*(flecks.r-.5));
          float lichens=smoothstep(.61,.85,.65*wood.r+.49*flecks.b)*detail;
          vec3 bark=c*(.37+wood.b*.69+.43*groove);
          return mix(bark,vec3(.092,.13,.057),.59*lichens)*light;
        }
        if(coord.x< -6.){
          // A porous fringe hides the continuous polygon at the edge of
          // each moss cushion. coord.y runs from the crown to the rim.
          float cushion=.49*flecks.r+.24*canopy.b+.32*flecks.b;
          if(coord.y>.48+.74*cushion)discard;
          float fuzz=smoothstep(.31,.71,cushion);
          vec3 velvet=c*(.52+.91*fuzz)+vec3(.051,.061,.004)*dapple;
          return velvet*(1.-.34*coord.y)*light;
        }
        if(coord.x<=-2.99){
          float vein=abs(coord.x+4.);
          float rib=1.-smoothstep(.018,.11+fwidth(vein),vein);
          float thread=.5+.5*sin(55.*coord.y-16.*vein);
          return c*light*(.85+rib*.26+.17*thread+.26*flecks.b);
        }
        return c*light*(.68+.57*flecks.b+.35*canopy.r);
      }
      void main() {
        vec3 N=n*inversesqrt(max(.0001,dot(n,n)));
        float depth=gl_FragCoord.z/gl_FragCoord.w;
        if(type<1.5 && (type>.5 || coord.x< -12.)){
          vec3 colour=plantColour(N,depth);
          gl_FragColor=vec4(mix(colour,fogTint,smoothstep(190.,fogEnd,depth)*.97),1.);
          #include <colorspace_fragment>
          return;
        }
        // Two oblique projections keep strata continuous on vertical faces.
        vec2 uv=vec2(pos.x*.61+pos.z*.78,pos.y+.22*pos.x-.11*pos.z)*.16;
        vec2 warp=vec2(grain(uv*.41),grain(uv.yx*.33+7.));
        float b=warp.x;
        vec2 rock=uv+warp*1.8;
        float d=grain(rock*3.8);
        float fine=grain(rock*10.9+.36*d);
        float bed=pos.y*.14+warp.y*.72+.21*b+.08*d;
        float strata=.66+.34*smoothstep(.01,.14,abs(fract(bed)-.5));
        float diff=.58+.76*max(0.,dot(N,vec3(-.52,.68,.49)));
        float groove=grain(vec2(rock.x*2.7,rock.y*.35)+.33*d);
        float cut=smoothstep(.02,.132,abs(groove-.41+.12*d+.051*fine));
        float shade=(.64+.43*d+.29*fine)*(.39+.33*groove+.46*cut+.43*(b-.5));
        vec3 col=c*(diff*strata*shade);
        col+=c*.23*smoothstep(.57,.95,groove)*d;
        if(type<.5 && coord.x> -12.){
          float wet=smoothstep(.8,1.4,c.g/max(.01,c.r));
          col=bedColour(col,pos,N,.53*wet,0.,gl_FragCoord.z/gl_FragCoord.w);
        }
        if(type>1.5 && type<3.5){
          bool hot=type>2.5;
          float streamY=pos.y+clock*(hot?11.:59.);
          if(!hot)streamY=clock*54.-coord.y*107.+3.6*sin(pos.z*1.73+coord.y*6.);
          vec2 stream=vec2(pos.z*.31+.073*pos.x,streamY*(hot?.081:.028));
          float braid=grain(stream*.83);
          float flow=grain(stream*vec2(4.7,2.8)+braid*1.7);
          float streak=grain(stream*vec2(10.4,3.9)+flow);
          if(hot) {
            float heat=smoothstep(.21,.72,braid*.61+flow*.31+streak*.25);
            col=mix(vec3(.19,.007,.002),vec3(1.69,.13,.003),heat);
            vec4 shell=texture2D(mineral,stream*vec2(.17,.28)+.031*flow);
            float bank=smoothstep(.41,.81,shell.r+.34*shell.g-.14*streak);
            col+=vec3(1.,.67,.06)*pow(heat,5.)*streak;
            col=mix(col,vec3(.031,.009,.016)+.15*col,bank);
            col+=vec3(.62,.19,.01)*smoothstep(.52,.78,shell.b)*heat;
            if(coord.x>=-1.01){
              float edge=smoothstep(.41,.99,abs(coord.x)+.15*shell.g);
              float tube=smoothstep(.27,.83,heat+.15*shell.b);
              float jet=sin(21.*coord.y-clock*3.+shell.r+2.*flow);
              col+=vec3(1.21,.44,.063)*tube*(.48+.34*jet);
              col=mix(col,vec3(.114,.027,.018)*(.61+.78*shell.r),.84*edge);
            }
          } else {
            // Falling water separates into streaks, turbulent pockets of
            // air and finally white spray. Advect all three with the jet.
            float t=coord.y,edge=abs(coord.x);
            vec4 lace=texture2D(mineral,vec2(stream.x*.39,stream.y*.32)+flow*.036);
            vec4 plume=texture2D(mineral,vec2(pos.z*.27+braid*.09,stream.y*.094));
            vec4 spray=texture2D(mineral,vec2(pos.z*.137+plume.b*.051,streamY*.007));
            vec4 thread=texture2D(mineral,vec2(stream.x*.77+braid*.06,streamY*.018));
            float curl=sin(14.*stream.y+8.*plume.r+6.*spray.b)*.046;
            float bubble=smoothstep(.28,.72,.34*lace.b+.45*thread.r+.22*flow+curl);
            float finger=smoothstep(.28,.78,plume.r*.62+.38*lace.r+.14*(streak-.5));
            float splits=edge*(.28+.33*t)+.29*t;
            float cover=.49*finger+.24*streak+.52*spray.r+.19*thread.b;
            if(cover<splits || edge>.64+.37*lace.r+.17*flow)discard;
            float foam=smoothstep(.36,.89,.43*bubble+.34*spray.b+.19*flow+.18*t);
            float apron=1.-smoothstep(1.,12.,pos.y+4.*thread.r);
            float glint=pow(max(0.,1.-abs(dot(N,normalize(toEye)))),3.);
            float glimmer=smoothstep(.49,.89,thread.b+.29*spray.b)*(.45+.55*glint);
            vec3 shade=mix(vec3(.015,.113,.176),vec3(.21,.52,.58),finger);
            vec3 froth=mix(vec3(.52,.77,.82),vec3(.94,1.05,1.07),bubble);
            col=mix(shade,froth,min(1.,.18+.62*foam+.35*apron));
            col*=.63+.32*c.b+.16*plume.b;
            col+=vec3(.24,.29,.32)*glimmer*(.24+.63*foam+.33*apron);
          }
        }
        if(type>3.5 && type<4.5)col=c*1.42;
        if(type>4.5 && type<5.5){
          vec2 plate=vec2(pos.x-.62*pos.z,pos.y+.75*pos.z);
          float footprint=length(fwidth(plate));
          float detailMask=1.-smoothstep(.27,1.44,footprint);
          float regolith=mix(.48,grain(plate*1.73+vec2(d,warp.y)),detailMask);
          float iron=grain(plate*.12+b)+.21*mix(.5,grain(plate*.8),detailMask)+.19*regolith;
          vec4 ore=texture2D(mineral,plate*.138+warp*.062);
          float fracture=smoothstep(.018,.146,ore.g+.043*ore.a);
          float facet=ore.b-.58*ore.g+.36*ore.r;
          float rim=clamp(dot(vec2(dFdx(facet),dFdy(facet)),vec2(-.62,.73)),-.43,.43);
          float pit=smoothstep(.24,.49,iron+.12*(ore.r-.5));
          float edge=smoothstep(.5,.81,iron);
          float light=max(0.,dot(N,vec3(-.54,.69,-.48)));
          float amber=pow(max(0.,dot(N,vec3(.67,.61,-.42))),4.);
          float frost=pow(1.-abs(N.z),3.);
          col=mix(vec3(.012,.014,.041),c,.12+.25*edge);
          col=col*vec3(.58,.66,.85)*(.17+pit)*(.44+.44*d);
          col+=c*(.08+.86*light+.31*frost)*(.19+.77*iron);
          col+=vec3(.78,.36,.135)*amber*(.16+.64*edge);
          col*=.56+.68*regolith+.34*mix(.42,cut,detailMask);
          col+=vec3(.13,.17,.22)*smoothstep(.78,.97,regolith)*frost;
          float seam=(1.-smoothstep(.006,.066,abs(.42-d+.08*regolith)))*detailMask;
          float metal=smoothstep(.65,.87,iron)*seam;
          col*=.81+.28*pit+.15*amber;
          col*=mix(1.,(.56+.44*fracture)*(1.+.78*rim+.17*(ore.a-.5)),detailMask);
          col+=vec3(.24,.21,.19)*max(0.,rim)*edge*detailMask*(.32+.7*light);
          col+=metal*(vec3(.17,.064,.029)+vec3(.46,.31,.18)*light);
          col+=vec3(.11,.24,.42)*pow(clamp(1.-abs(N.z),0.,1.),4.)*edge;
          #ifdef DUEL_REGOLITH
            // Pitted, silvery facets on the sunward side and cold occlusion
            // in the bowls. Break up the long striations on small moons.
            vec3 surface=bedColour(c*(.29+.57*light)*shade,pos,N,0.,0.,depth);
            col=mix(col,surface,.54)+c*.046*regolith;
          #endif
        }
        if(type>5.5 && type<6.5){
          vec4 mist=texture2D(mineral,uv*.72-vec2(.19,.38)*clock);
          if(coord.x< -3.) {
            float fade=.54*coord.y+.27*abs(coord.x+4.);
            float veil=mist.r*.51+mist.b*.38+mist.a*.23;
            if(veil<.17+fade)discard;
            col=mix(vec3(.27,.65,.77),vec3(.89,1.15,1.23),smoothstep(.28,.89,veil+.16*coord.y));
          } else {
            if(coord.x<0. && mist.r+.49*mist.a<.32) discard;
            if(coord.x< -1.5 && mist.b+.44*mist.a<.34+.16*coord.y)discard;
            col=mix(vec3(.036,.26,.32),vec3(.89,1.12,1.2),smoothstep(.33,.89,mist.b*.73+fine*.56));
          }
        }
        ${flowFragment}if(type>11.5){
          vec3 viewDir=normalize(toEye);
          float fresnel=pow(max(0.,1.-abs(dot(viewDir,N))),3.);
          float frost=smoothstep(.51,.8,d*.41+fine*.29+warp.x*.42);
          float rift=1.-smoothstep(.01,.06,abs(.58-d-.151*warp.y));
          col=c*(.61+.31*diff+.44*frost)+vec3(.18,.35,.47)*fresnel;
          col+=vec3(.22,.33,.41)*rift*(.34+.46*fine);
        }else if(type>10.5){
          float sweep=pow(max(0.,cos(2.3*clock-coord.x)),12.);
          float pulse=.85+2.1*sweep;
          if(coord.y>1.)pulse=1.35+.72*sin(pos.y*.1-clock*4.)+.62*fine;
          col=c*pulse;
        }else if(type>9.5){
          float patina=.81+.13*warp.x+.12*fine;
          float glint=pow(abs(dot(N,normalize(vec3(.35,.63,.65)))),8.);
          col=c*patina*(.53+.59*diff)+.36*vec3(.54,.69,.81)*glint;
        }else if(type>8.5){
          vec2 coast=pos.xz*.103+vec2(.03,-.08)*clock;
          vec4 lip=texture2D(mineral,coast*.52+.064*warp);
          vec4 bubbles=texture2D(mineral,coast*vec2(1.91,1.18)+.16*lip.rb);
          float ridge=.5+.5*cos(14.*coord.y-clock*2.19+lip.b*6.);
          float froth=.26*ridge+.56*bubbles.r+.36*lip.b-.28*coord.y;
          if(froth<.42+.29*coord.y || abs(coord.x-.5)>.38+.19*bubbles.r)discard;
          col=mix(vec3(.047,.255,.267),vec3(.85,1.13,1.19),smoothstep(.39,.79,froth));
        }else if(type>7.5){
          vec4 crust=texture2D(mineral,pos.xz*.126);
          float embers=smoothstep(.49,.73,crust.r+.29*crust.b);
          float fire=coord.y*(.41+.42*embers+.17*sin(clock*2.1+coord.x));
          col=vec3(.037,.027,.038)*(.23+diff)*(.15+crust.r+.72*fine);
          #ifdef DUEL_BASALT
            // The lava tube is visible from below as well as overhead.
            // Project narrow fissures along vertical faces, with cooler
            // rims and a warm bounce from the surface of the caldera.
            vec2 stone=vec2(pos.x+.69*pos.z,pos.y+.32*pos.z)*.047;
            vec4 flakes=texture2D(mineral,stone+.089*warp);
            float cracks=1.-smoothstep(.015,.096,abs(flakes.r+.21*flakes.b-.55));
            float flow=.65+.35*cos(.21*pos.y+clock*3.2+flakes.b*5.);
            float light=1.-smoothstep(0.,104.,pos.y);
            vec3 column=vec3(.15,.093,.081)*strata*shade*(.24+.59*diff);
            col=.37*col+bedColour(column,pos,N,0.,0.,depth);
            col+=vec3(.49,.061,.004)*light*(.26+.48*flakes.b+.32*cracks);
            fire*=.55+.69*cracks+.45*flow;
          #endif
          col+=mix(vec3(.39,.024,.001),vec3(1.16,.18,.017),embers)*fire*fire;
        }else if(type>6.5){
          float plume=grain(uv*.27-vec2(.28,.93)*clock)+.44*grain(uv*.86-.84*clock);
          float ash=grain(uv*.91+warp-clock*.64);
          vec4 billow=texture2D(mineral,uv*.16-clock*vec2(.029,.106));
          if(billow.r*.7+plume*.3+.12*ash<.292) discard;
          plume*=.57+.79*billow.r;
          col=c*(.29+.74*plume)*(.74+.37*N.y)+vec3(.069,.037,.054)*plume*ash;
          col+=vec3(.18,.042,.008)*smoothstep(.58,.93,ash)*(.3+.7*N.y);
        }
        col=mix(col,fogTint,smoothstep(190.,fogEnd,depth)*.97);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  m.uniforms.fogTint={value:C(0x6096ba)};m.uniforms.fogEnd={value:1580};
  m.userData.shared=true;
  return m;
}

export function frontierFloor(zone,clock,sun={value:new T.Vector3(.26,.27,-1).normalize()}) {
  const m=new T.ShaderMaterial({
    uniforms:{clock,sun,...waterBindings(),tint:{value:C(zone.fog.color)},mineral:reliefMap},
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
      varying vec3 eye; uniform vec3 tint,sun; uniform float clock;uniform sampler2D mineral;
      ${lavaGLSL}
      ${mirrorGLSL}
      varying vec2 coord;
      void main() {
        vec2 q=coord*.068;
        float b=grain(q*.3);
        float d=grain(q*2.1+2.*b);
        vec3 col;
        #if LAND==1
          float r=grain(vec2(q.x,q.y*2.+clock*.69)+b*3.+.45*d);
          float l=grain(vec2(q.x*2.1,q.y*6.-clock*1.7)+2.*r+1.2*d);
          vec4 rip=texture2D(mineral,q*vec2(.51,.96)+.047*r+clock*vec2(.012,.11));
          vec3 N=normalize(vec3((r-.5)*.42,1.,(l-.5)*.36+.07*sin(q.y*1.2+clock)));
          N=normalize(N+vec3(rip.r-.5,.0,rip.b-.5)*.32);
          vec3 V=normalize(eye), R=reflect(-V,N);
          float fresnel=.028+.97*pow(1.-max(0.,dot(V,N)),5.);
          vec3 canopy=mix(vec3(.016,.083,.049),vec3(.5,.9,.95),smoothstep(.14,.49,abs(R.y)+.2*d));
          float shoal=smoothstep(55.,176.,abs(coord.x))*.26;
          col=mix(vec3(.002,.048,.109),vec3(.016,.53,.44),b*.4+r*.24+d*.19+shoal);
          col=mix(col,canopy,fresnel*(.6+.19*d));
          col*=.52+.24*grain(q*vec2(5.,11.)+r);
          col=banksInWater(col,cameraPosition-eye,N,fresnel,rip.b,.03);
          col+=vec3(.013,.068,.073)*smoothstep(.53,.79,rip.b)*r;
          float sparkle=clamp(dot(R,sun),0.,1.);
          float exposed=smoothstep(.24,.81,.42*rip.b+.42*r+.25*d);
          float glint=pow(sparkle,32.)*.15+pow(sparkle,188.)*(.31+1.12*exposed);
          col+=vec3(1.,.88,.63)*glint;
          col+=vec3(.54,.97,.94)*smoothstep(.67,.91,l*.52+r*.31+d*.17)*.41*rip.r;
          float bank=smoothstep(66.,145.,abs(coord.x)+19.*(d-.51)+8.*r);
          float occlusion=smoothstep(.32,.89,.61*b+.28*d+.31*l);
          col=mix(col,col*vec3(.18,.45,.33)+vec3(.014,.065,.06),bank*(.57+.39*occlusion));
          col+=vec3(.26,.61,.55)*bank*pow(l,6.)*r;
          vec4 rapid=texture2D(mineral,q*vec2(.71,.22)+.166*rip.rb+clock*vec2(.021,.16));
          float curling=1.-smoothstep(.013,.081,rapid.g+.029*(d-.45));
          float ribbon=smoothstep(.51,.83,.47*rapid.r+.36*rip.b+.24*r);
          col+=vec3(.41,.62,.53)*ribbon*(.22+.52*curling)*(.56+bank);
          // Narrow backlit ripples and calmer deep slots between shoals.
          float riffle=smoothstep(.26,.76,rapid.b+.22*rip.r)*(.28+.72*bank);
          col*=1.-.19*(1.-riffle)*smoothstep(.36,.87,b);
          col+=vec3(.083,.16,.116)*riffle*curling*exposed;
        #elif LAND==2
          float wind=q.y+.28*q.x+b*2.+.17*d;
          float line=sin(wind*7.);
          float ripple=.5+.5*sin(wind*35.+grain(q*3.)*2.);
          float crest=smoothstep(.64,.92,ripple)*smoothstep(.3,.75,b);
          col=mix(vec3(.14,.044,.063),vec3(.73,.32,.12),b*.63+d*.3+.07*line);
          float slip=abs(normalize(cross(dFdx(eye),dFdy(eye))).y);
          vec4 patina=texture2D(mineral,.061*q);
          vec4 sand=texture2D(mineral,vec2(.31,.85)*q+.097*patina.bg);
          float grainMask=1.-smoothstep(.37,2.3,fwidth(wind)*28.);
          float leeward=sin(4.3*wind+patina.g+.31*sand.b);
          col+=.024*grain(q*17.)+vec3(.16,.086,.037)*crest*grainMask;
          col*=.68+.29*patina.g+.29*sand.a+.13*leeward;
          col*=.52+.53*slip;
          col=mix(col,vec3(.31,.142,.081),.46*smoothstep(.58,.92,patina.g*sand.r));
        #else
          vec2 crust=vec2(grain(q*.85+d*.27),grain(q*1.03+b));
          vec2 fault=vec2(grain(q*2.2+b),grain(q*3.1+d*1.31));
          vec2 p=q*.44+.57*vec2(b,d)+.48*crust+.16*fault+.016*vec2(sin(clock),clock);
          float r1=2.,r2=2.;
          for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
            vec2 k=vec2(float(i),float(j));
            vec2 v=k+.19+.62*vec2(hsh(floor(p)+k),hsh(floor(p)+k+5.8))-fract(p);
            float u=dot(v,v);
            if(u<r1){r2=r1;r1=u;}else r2=min(r2,u);
          }
          float seam=sqrt(r2)-sqrt(r1);
          float heat=.36+.23*sin(clock+q.x+d*4.)+.27*b;
          float melt=grain(q*.87+crust+.04*clock);
          seam*=.28+1.56*melt;
          col=mix(vec3(.024,.008,.023),vec3(.21,.033,.023),d);
          col*=.28+.79*crust.x+.29*grain(q*13.);
          col=meltField(q*.84,clock,col);
          col+=vec3(.54,.031,.002)*exp(-seam*9.)*(.09+melt);
          col+=mix(vec3(.89,.025,.001),vec3(1.91,.68,.026),heat)*(1.-smoothstep(.004,.062,seam))*(.45+.82*melt);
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
  const layout=scatter(ordinal*1927+wave*473);
  const side=ordinal%2?1:-1, weather=scatter(ordinal*1987+wave*169);
  if (space) meteorTrains(g,side,weather);
  if (mesa) squall(g,side*214,2,-87-102*weather(),false,weather()*TAU);
  if (wave===24) lavaFountain(g,side*105,-64-139*weather(),weather()*TAU);
  if(wave===24)clinkerField(g,scatter(371+ordinal*97),0);
  if(wave===24 && ordinal%4===1) {
    stratovolcano(g,g.detail,ordinal%8===1 ? -356:356,-193,196,235,wave);
  }
  if(!space){
    const sand=zone.id==='mesa';
    const tile=new T.Mesh(new T.PlaneGeometry(1650,300,sand?137:44,sand?52:18),floor);
    const {position,uv}=tile.geometry.attributes;
    for(let i=0;i<uv.count;i++){
      const station=position.getY(i)+ordinal*300+150;
      uv.setY(i,station);
      if(sand)position.setZ(i,drift(position.getX(i),station));
    }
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
        const ry=r*(close?.78:.46+rand()*.74),rz=r*(close?.96:.65+rand()*.5);
        const pitch=rand()*.42,yaw=rand()*6.28,roll=rand()*(close?.4:3.14);
        if((close && (i+ordinal+(s>0?1:0))%3===1) || (!close && r>11 && (i+ordinal)%5===1)){
          const towards=-s*(.78+.19*Math.sin(roll+ordinal));
          deposit(g,'Impact','nickel',x,y,z,r*.92,rz*.99,ry,towards,5,1.12+pitch);
        }else g.put(close?'Iron':r>10?'Breccia':'boulder',x,y,z,r,ry,rz,c,5,pitch,yaw,roll);
        if(close&&wave===25)for(let j=-2;j<3;j++)
          collide(x,y+r*.312*j,z,r*Math.sqrt(1-(j*.39)**2)*.97,r*.158,15);
      }
      if(ordinal%3===0){
        if(s===(wave===26?-1:1))gantry(g,s*402,86,-155,122,s,ordinal*.74+wave,true);
        else for(let i=0;i<4;i++) {
          g.put('hoop',s*364,78,-184-9*i,162,162,107,C(i===3?zone.rock.rim:0x5e526f),i===3?4:0,.67,s*.86,.22);
        }
      }
    }else{
      const lava=wave===24;
      for(let i=0;i<9;i++){
        const close=i<3;
        const z=close?-52-i*99:-layout()*300;
        const x=close?156+layout()*27:271+layout()*350;
        const r=close?33+layout()*18:56+layout()*61;
        const height=close?63+layout()*70:94+layout()*220;
        if(lava && !close && i%2===0) {
          g.colonnade(s*x,z,height,zone);
          continue;
        }
        // Back-light a broken spine behind the taller mesa walls.
        // Layout and collision RNG stay independent of the sculpt.
        if(i===5||i===7)skyline(g,i===5?'Horn':'Jointed',s*(x+47),z,r*.91,height*1.24,ordinal*.94+i,zone);
        const runoff=lava && close && (i+ordinal)%2===0 ? [] : null;
        g.pillar(s*x,z,height,r,zone,close?collide:null,runoff);
        if(i===3 && ordinal%3===2 && s===(ordinal%2?1:-1)){
          if(jade)aqueduct(g,s*x,height-2,z,s);
          if(mesa)sunGate(g,s*x,height-1,z,s,ordinal);
          if(lava)chimneys(g,s*x,height-3,z,s,ordinal);
        }
        if(jade) {
          if(close){
            riverShelf(g,s*x,z,r,s,ordinal*1919+137*i+287*s);
            skerries(g,s*x,z,r,s,true);
          }
          meadow(g,g.detail,s*x,height-.41,z,r*.63,wave,close?4:1,close);
          if(close && (i+ordinal+(s>0?1:0))%2===0)
            cataract(g,g.detail,s*(x-r*.48),height+1,z,s,r*.51,r*.58);
        }
        if(runoff){
          lavaChute(g,s*x,z,r,runoff,ordinal*.79+i+s);
        }
        if(mesa)desertShelf(g,s*x,z,r,height,s*1.15+i*2.74+ordinal,close);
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
  const lamp=C(night?0x70fffe:0xffdb81);
  const weather=scatter(ordinal*117+wave*549);
  if(zone.id==='ember') lavaFountain(g,s*107,-56-164*weather(),weather()*TAU);
  if(zone.id==='ice' || zone.id==='dune'){
    const ice=zone.id==='ice';
    squall(g,s*(ice?162:208),ice?90:3,-54-158*weather(),ice,weather()*TAU);
  }
  for(const trap of hazardPlan(wave,ordinal))if(trap.kind==='rock'){
    g.bridge(-trap.s,zone.rock);
    for(const side of [-1,1])g.pillar(side*225,-trap.s,161,57,zone,null);
  }
  if(!zone.frontier){
    const high=zone.id==='gorge'||zone.id==='ice';
    const type=(wave+ordinal)%3===0?'Jointed':'Horn';
    const yaw=wave*.74+ordinal*1.63;
    // Vary the negative space between peaks. These distant shoulders
    // start beyond the outer flight limit and never close the valley.
    skyline(g,type,-s*(345+66*Math.cos(yaw)),-137,62+21*Math.cos(yaw*.7),
      (high?191:128)+65*Math.sin(yaw),yaw,zone);
    if(ordinal%3!==1)skyline(g,'Horn',s*447,-241,112,
      (high?266:191)+65*Math.cos(yaw*2),yaw+2.9,zone);
  }
  if(zone.id==='sea'){
    const rise=ordinal%2?94:52;
    // Footings sink into a stepped headland outside the playable bounds.
    g.pillar(x,z,rise,76,zone,null);
    g.pillar(x-33,z-22,rise-7,41,zone,null);
    g.pillar(x+32,z+23,rise-5,44,zone,null);
    if(ordinal%3===2)beacon(g,x,rise-1,z,wave+ordinal*.3);
    else{
      const station=coastalStation((ordinal+variant)%3);
      station.position.set(x,rise-1,z);
      station.rotation.y=-s*.62;
      station.scale.setScalar(1.32);
      chunk.add(station);
    }
  } else if(zone.id==='gorge'){
    const r=65+8*variant, h=92+27*variant+g.detail()*46;
    g.pillar(x,z,h,r,zone,null);
    meadow(g,g.detail,x,h-.6,z,r*.63,wave,7);
    if(ordinal%3===2)aqueduct(g,x-s*13,h-2,z,s);
    cataract(g,g.detail,x-s*r*.45,h+2,z,s,r*.53,r*.61);
  } else if(zone.id==='ember'){
    clinkerField(g,scatter(822+ordinal*41),-1);
    if(ordinal%4===1){
      const h=168+(wave%5)*14;
      stratovolcano(g,g.detail,s*324,-181,191,h,wave);
    }else {
      g.colonnade(x,z,74+g.detail()*81,zone);
      const rise=142+g.detail()*65;
      g.pillar(x+s*87,z-91,rise,67,zone,null);
      if(ordinal%2===0)chimneys(g,x+s*87,rise-3,z-91,s,wave+ordinal);
    }
  } else if(zone.id==='dune'){
    g.pillar(x+s*62,z-63,99+variant*34,104,zone,null);
    const site=s*Math.max(318,Math.abs(x));
    if(ordinal%3===2)sunGate(g,site,0,z+59,s,ordinal+wave);
    else g.colonnade(site,z+72,68+14*variant,zone);
  } else {
    fullGame: if(ordinal%3===2){
      const center=s*378;
      iceSpurs(g,center,0,z,wave+ordinal);
      gantry(g,center,193,z,97,s,ordinal*.7+wave,false);
    }else if(wave%2===0)g.put('hoop',x,183,z,96,96,114,lamp,4,.87,s*.3,.35);
  }
  g.finish(chunk,material);
}
