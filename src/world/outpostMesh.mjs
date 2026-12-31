import * as T from 'three';
import { assembly } from '../refit/workshop.mjs';
import { formation, weathering } from './bedrock.mjs';
import { Landscape } from './frontier.mjs';
import { meadow } from './ecology.mjs';
import { facilities } from './outpostPlan.mjs';

const black=0x101826,steel=0x36475b,alloy=0x839ba7,white=0xe4dfce;
const red=0xcc3120,brass=0xe49438,tau=Math.PI*2,sides=[-1,1];
const lamps=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide});
const cast=(name,design)=>assembly('Redoubt / '+name,red,steel,design);

// The footing, severed conduits and blackened turntable stay on the rock
// when a hit removes the upper works. Positive Z looks back up the rail.
function caisson(){
  return cast('anchor piles',({deck,drum,pipe,box})=>{
    deck(steel,0,-1.3,0,24,2.9,21,.39,.92);
    deck(alloy,0,-.32,0,23,1.1,20,.39,.93);
    drum(black,0,.2,0,8,.55,24);
    drum(steel,0,.5,0,6.5,.4,20);
    drum(black,0,.73,0,5.8,.18,20);
    for(let i=0;i<12;i++){
      const a=tau*i/12,x=Math.sin(a),z=Math.cos(a);
      pipe(i%3?steel:brass,[x*4,.7,z*4],[x*5.6,1.2+(i%4)*.55,z*5.6],.42,6,.3);
      drum(black,x*9.4,.2,z*9.4,.39,.6,6);
    }
    for(const s of sides)for(let j=0;j<3;j++){
      const x=s*(3.1+j*2.2);
      box(black,x,-2.6,8.2,1.68,4.4,2.7);
      box(j===2?red:alloy,x,-2.3,9.45,1.2,3.9,.67);
      box(black,x,-2,9.81,.72,.98,.2);
    }
  });
}

// An inset amber diamond and a bank of slit lights identify live targets.
// These are physical lamps, dimmed as a single draw when the bus is hit.
function commandBlock(type) {
  return cast(type+' citadel',({deck,box,pipe,pin,drum,slab})=>{
    deck(black,0,2.2,0,20,4.35,17,.38);
    deck(steel,0,3.9,0,19.7,5.2,16.7,.3);
    deck(black,0,5.43,0,19.8,1.7,16.92,.31);
    deck(white,0,6.2,0,20.8,1,17.4,.32,.92);
    box(black,0,3.55,8.55,5.7,5.9,.84,Math.PI/4);
    box(red,0,3.55,9.05,4.63,4.63,.6,Math.PI/4);
    box(black,0,3.55,9.38,3.37,3.37,.4,Math.PI/4);
    for(const s of sides){
      slab(red,[[6.6*s,.5],[9.35*s,.5],[10.25*s,4.8],[8.3*s,6.44],[7.17*s,5.8]],6.32,3.4);
      for(let i=0;i<4;i++) {
        const x=s*(3.3+i*.92);
        box(steel,x,1.9,8.35,.72,2.77,.58);
        box(i%2?brass:black,x,1.31,8.7,.94,.43,.15,s*.5);
        pin(alloy,s*8.45,1.37+i*1.33,8.03,.2,.18);
        box(black,9.6*s,3.3,i*2.19-4.3,1.37,4.12,1.9);
        box(i===2?red:alloy,10.2*s,3.6,i*2.19-4.4,.67,3.84,1.58);
      }
      for(let i=0;i<2;i++) {
        const x=s*(6.5+i*1.45);
        drum(black,x,3.48,-6.6,.92,6.57,10);
        drum(i?white:red,x,4,-6.6,.99,3.89,10);
        pipe(brass,[x,6.4,-6.6],[x,7.5,-5],.24,6);
      }
      drum(steel,s*9,7.16,3,.52,2.75,8);
      drum(white,s*9,8.3,3,.29,2.4,8);
    }
    if(type==='depot')return;
    drum(black,0,6.86,0,6.7,1.24,32);
    drum(red,0,7.4,0,6.4,.7,32);
    drum(alloy,0,7.92,0,5.9,.55,32);
    if(type==='relay') {
      drum(steel,0,9.3,0,3.7,2.65,12,2.54);
      drum(white,0,10.65,0,2.7,.62,16);
      for(const s of sides)pipe(red,[s*4,8,0],[s*2,13.45,0],.68,8);
    }
  });
}

function signal(type) {
  const light=cast(type+' power bus',({box,drum})=>{
    box(0xffb31c,0,3.55,9.68,2.68,2.68,.25,Math.PI/4);
    box(0xfffbd9,0,3.55,9.84,1.42,1.42,.16,Math.PI/4);
    for(const s of sides){
      drum(0xff3826,s*9,9.64,3,.4,.66,8);
      for(let j=0;j<5;j++)box(facilities[type].tint,s*(2.98+j*.83),5.21,8.51,.65,.67,.16);
      for(let j=0;j<5;j++)box(0xffc255,s*9.97,5.34,-4+j*1.75,.2,.52,1.11);
    }
  });
  light.material=lamps;
  return light;
}

// The reflector is a dished shell with seams between petals, radial
// stiffeners underneath and a receiver on four converging feed struts.
function reflector() {
  return cast('petal aperture',({pipe,hoop,pin,skin,box})=>{
    const point=(a,r,depth=0)=>[Math.cos(a)*r,Math.sin(a)*r,.054*r*r+depth];
    for(let i=0;i<20;i++){
      const a=tau*i/20;
      const band=(r,z)=>[point(a+.008,r,z),point(a+tau/40,r,z),point(a+tau/20-.008,r,z)];
      for(let j=0;j<4;j++){
        const r=.8+j*1.44;
        const profile=t=>[...band(t,0),...band(t,-.21).reverse()];
        skin(profile(r),profile(r+1.44),i%5===0&&j===3?red:i%2?0xadc6d4:white);
      }
      pipe(steel,point(a,.58,-.55),point(a,6.5,-.15),.21,5,.085);
      if(i%5===0)pipe(steel,point(a,6.4),[0,0,5.35],.133,7);
    }
    hoop(black,0,0,2.28,6.59,.32,.36,60);
    hoop(brass,0,0,2.49,6.52,.15,.16,60);
    pin(steel,0,0,-1.12,1.55,1.5,16);
    pin(red,0,0,4.8,.79,1.1,12);
    pin(brass,0,0,5.89,.47,.34);
    box(steel,0,0,-1.35,4,2.6,1.63);
  });
}

function battery() {
  return cast('duplex long gun',({deck,pipe,pin,box,hoop})=>{
    deck(steel,0,0,-1,13.8,4.45,10,.37,.68);
    deck(white,0,1.37,-1,11.47,2.6,8.5);
    deck(red,0,2.17,-1,5.4,1.7,7.8);
    for(const s of sides){
      const x=s*3.37;
      box(black,x,.04,3.19,4.68,4.32,3.9);
      for(let j=0;j<7;j++)box(steel,s*6.4,.52,-4.02+j*.87,1.39,2.32,.46);
      pipe(alloy,[x,0,4],[x,0,14],1.17,14,.77);
      for(let j=0;j<6;j++)pin(j===4?red:steel,x,0,4.95+j*.47,1.55-j*.036,.32,12);
      for(const v of sides)pipe(black,[x+v*1.18,-.6,5],[x+v*.73,-.42,12],.21,7);
      pin(steel,x,0,12.7,1.25,1.86,14);
      hoop(red,x,0,14.42,1.13,.28,.63,20);
      pin(black,x,0,14.61,.91,.19,14);
      pin(0xff6225,x,0,14.8,.48,.12,14);
      box(red,s*6,1.01,3.85,1.05,3.6,3.21,s*-.24);
    }
  });
}

// Three blast compartments, twin racks of sealed rounds, six roof vents
// and a yellow overhead transfer beam carrying the loading chain.
function magazine() {
  return cast('armored cells',({deck,pipe,box,pin,hoop,drum,drive})=>{
    for(let bay=-1;bay<=1;bay++){
      const x=bay*6.18, y=bay===0?10:9.05;
      deck(black,x,y-.3,-.25,5.97,5.6,14.5);
      deck(bay===0?white:red,x,y+1.45,-.25,6.17,3.8,14.74,.14);
      for(const s of sides){
        const u=x+s*1.35;
        pin(black,u,y-.29,6.31,1.39,1.02,12);
        hoop(alloy,u,y-.29,7.38,1.27,.25,.42,16);
        pin(brass,u,y-.29,7.43,1.03,.33,12);
        pin(red,u,y-.29,7.7,.62,.25,8);
        const z=s*3.23;
        drum(black,x,y+3.42,z,2.22,.38,16);
        drive(x,z,2.4*s,()=>{
          for(let j=0;j<6;j++){
            const a=tau*j/6;
            pipe(alloy,[x,y+3.63,z],[x+Math.cos(a)*1.9,y+3.66,z+Math.sin(a)*1.9],.23,5,.42);
          }
        });
      }
      for(let i=-2;i<=2;i++)box(alloy,x+i*.93,y+2.16,6.94,.56,.64,.48);
    }
    for(const s of sides){
      box(steel,s*9.67,10,1,.96,8.3,2.31);
      pipe(steel,[s*10,6,4],[s*9.67,13.95,1],.39,8);
    }
    box(brass,0,14.2,1,20.46,1.09,1.77);
    for(let j=-8;j<=8;j++)box(black,j*1.12,14.2,1.92,.43,1.04,.06,-.42);
  });
}

// The shelf and its silhouette use the same profiles as the collision
// cylinders. Keep a gap on the inner side to expose the hot bus on approach.
function shelf(slot,zone,solids,mesh,material){
  const g=new Landscape(8743*slot.wave+459*slot.section+slot.side),indices=g.index;
  const wet=['sea','gorge','jade'].includes(zone.id);
  const {side,deck,section,wave}=slot,space=zone.id==='belt'||zone.id==='syzygy';
  const bottom=space?-17:-deck-6;
  const dark=new T.Color(zone.rock.base),rim=new T.Color(zone.rock.top);
  function stack(x,z,r,h,flat=false){
    const seed=.31*wave+section+x*.7;
    const rock=formation(zone.id,seed);
    const rings=flat?[.78,1,.96,1,.93,.97,.92]:[.89,1,.89,.93,.75,.79,.5];
    const segments=40;
    for(let k=0;k<rings.length;k++){
      const t=k/(rings.length-1),y=bottom+(h-bottom)*t;
      const color=dark.clone().lerp(rim,.12+t*.77);
      if(k===5 && !wet)color.lerp(new T.Color(zone.rock.rim),.37);
      if(k===6 && wet && !flat)color.lerp(new T.Color(0x5c812c),.61);
      if(k){
        const half=(h-bottom)/(rings.length-1)*.5;
        solids.push({x,y:y-half-8,z,r:r*(rings[k]+rings[k-1])*.483,h:half+.04});
      }
      for(let j=0;j<segments;j++){
        const a=tau*j/segments,relief=weathering(rock,seed,a,t);
        const radius=r*rings[k]*(1+.71*relief+.039*Math.sin(13*a+seed+t));
        const i=g.kind.length,n=j===segments-1?i-segments+1:i+1;
        const tilt=flat&&k===6?0:r*.092*Math.sin(a*3+seed+t*1.1);
        const l=.98+.21*Math.sin(k*5.2+seed)+relief*.81+.19*g.rand();
        g.add(x+Math.cos(a)*radius,deck+y+tilt,z+Math.sin(a)*radius,
          color,space?5:zone.id==='ice'?12:0,l);
        if(k)indices.push(i,n,n-segments,i,n-segments,i-segments);
      }
    }
    const last=g.kind.length-segments;
    for(let i=1;i<segments-1;i++){
      const first=last-segments*6;
      indices.push(last,last+i+1,last+i,first,first+i,first+i+1);
    }
  }
  stack(0,0,13.7,-1.25,true);
  const crest=24+(wave+section)%5*3;
  const shoulder=12+wave%4*2.4, lip=3+(wave+section)%3;
  stack(side*14,-23,16,crest);
  stack(side*21,1,10,shoulder);
  stack(-side*16,14,7,lip);
  if(wet){
    meadow(g,g.detail,side*14,deck+crest-.65,-23,7,wave,1,false);
    meadow(g,g.detail,side*21,deck+shoulder-.45,1,4.8,wave,0,false);
    meadow(g,g.detail,-side*16,deck+lip-.6,14,3.45,wave,0,false);
  }
  const detail=indices.length;
  // Broken edges catch the light and bridge the bedrock to the waterline.
  for(let i=0;i<33;i++){
    const a=i*2.4,r=1+g.detail()*2.6;
    const y=space?deck-15+g.detail()*11:g.detail()*4;
    g.put('boulder',13*Math.cos(a),y,13*Math.sin(a),r*1.1,r*.95,r,
      dark.clone().lerp(rim,g.detail()*.63),space?5:0,g.detail(),a);
  }
  g.nearOnly(detail);
  g.finish(mesh,material);
  const bank=mesh.children[0];
  bank.name=space?'Captured asteroid':'Notched headland';
  bank.position.y=-deck-8;
  return bank;
}

export function buildOutpost(slot,zone,material) {
  const mesh=new T.Group(), hull=new T.Group(), solids=[];
  const rock=shelf(slot,zone,solids,mesh,material);
  const footing=caisson();
  const lamp=signal(slot.type);
  mesh.name=facilities[slot.type].name;
  mesh.add(footing,hull);
  hull.position.y=footing.position.y=-8;
  hull.rotation.y=footing.rotation.y=-slot.side*.46;
  hull.add(commandBlock(slot.type),lamp);
  let head;
  if(slot.type==='relay'){
    head=reflector();
    head.position.set(0,14.7,0);
    head.rotation.order='YXZ';
    head.rotation.x=-.35;
  }else if(slot.type==='battery'){
    head=battery();
    head.position.set(0,10.4,0);
    head.rotation.order='YXZ';
  }else head=magazine();
  hull.add(head);
  hull.traverse(o=>o.layers.enable(1));
  // One shared material for the steady lamps, a per-site dimmer for damage.
  lamp.material=lamps.clone();
  return {mesh,hull,head,lamp,rock,solids,dispose(){
    mesh.removeFromParent();
    rock.geometry.dispose();
    lamp.material.dispose();
  }};
}
