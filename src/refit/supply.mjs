import { machine } from './machining.mjs';

const tau=2*Math.PI, ink=0x12243c, steel=0x526a7a, plate=0xc6d3d6;
const bronze=0xc17b27, gold=0xffc334, enamel=0xeff5fa, ice=0x2889c4, rose=0xdb294b;

// Keep the rotating power bus and the two emissive tracks separate
// from the solid chassis. Finale colours can change without recolouring
// the fasteners or allocating another set of parts.
export function inductionRing(){
  const body=machine('Induction gate',({hoop,box,pin})=>{
    hoop(ink,0,0,0,6.09,1.28,.84,72);
    hoop(bronze,0,0,.075,6.62,.27,.985,72);
    hoop(plate,0,0,.43,5.58,.16,.34,72);
    for(let i=0;i<12;i++){
      const a=tau*i/12,c=Math.cos(a),s=Math.sin(a);
      hoop(i%3?gold:bronze,0,0,.451,6.4,.53,.218,6,a+.027,tau/12-.054);
      hoop(steel,0,0,.513,5.78,.27,.185,6,a+.02,tau/12-.04);
      const major=i%3===0;
      box(major?steel:ink,6.22*c,6.22*s,.11,major?1.64:1.09,major?1.26:.25,1.29,a);
      if(!major)continue;
      box(ink,6.26*c,6.26*s,.785,1.27,.95,.319,a);
      box(plate,6.78*c,6.78*s,.86,.25,.83,.32,a);
      for(const k of [-1,1]){
        pin(bronze,6.77*c-.237*k*s,6.77*s+.237*k*c,1,.085,.074,6);
        box(gold,6.18*c-.553*k*s,6.18*s+.553*k*c,.785,1.22,.117,.16,a);
      }
    }
  });
  const track=machine('Amber conductors',({hoop,box})=>{
    for(let i=0;i<4;i++){
      const a=i*tau/4;
      hoop(gold,0,0,.609,6.05,.414,.244,18,a+.118,tau/4-.236);
      hoop(gold,0,0,.578,6.542,.123,.124,18,a+.096,tau/4-.192);
      for(let j=0;j<3;j++){
        const u=5.848+.221*j;
        box(enamel,u*Math.cos(a),u*Math.sin(a),.968,.105,.531,.075,a);
      }
    }
  });
  const rotor=machine('Rotating power bus',({hoop,box})=>{
    for(let i=0;i<4;i++){
      const a=i*tau/4;
      hoop(plate,0,0,.033,5.125,.242,.286,19,a+.08,tau/4-.16);
      for(const s of [-1,1]){
        const u=a+s*.044;
        box(enamel,5.174*Math.cos(u),5.174*Math.sin(u),.12,.288,.57,.32,u+s*.68);
      }
    }
  });
  return {frame:body.geometry,track:track.geometry,rotor:rotor.geometry,alloy:body.material};
}

function laser({slab,pipe,box,pin},lit){
  for(const s of [-1,1]){
    if(lit){
      slab(gold,[[s*.21,-.49],[s*1.86,.97],[s*1.64,.28],[s*.38,-1.07]],.502,.104);
      pipe(gold,[s*.83,1.65,.026],[s*.83,1.912,.026],.178,10,.112);
    }else{
      slab(bronze,[[0,-1.53],[s*1.98,.038],[s*2.13,1.31],[s*.35,.017]],0,.68);
      slab(ink,[[s*.23,-1.31],[s*1.85,.137],[s*2.02,1.21],[s*.2,-.39]],.347,.158);
      pipe(steel,[s*.83,-.17,.011],[s*.83,1.62,.011],.264,12,.184);
      for(let j=0;j<4;j++){
        const y=.44+j*.32;
        pipe(j===3?ink:plate,[s*.83,y,.011],[s*.83,y+.144,.011],.28-j*.014,10);
      }
      box(bronze,s*.83,1.581,.011,.517,.18,.49);
      pin(plate,s*1.76,.097,.33,.086,.108,6);
    }
  }
  const h=lit?.64:1;
  slab(lit?gold:steel,[[0,-1.26*h],[.63*h,-.09],[0,1.32*h],[-.63*h,-.09]],lit?.669:.354,lit?.31:.53,.19);
}

function bomb({pipe,slab,hoop,box},lit){
  if(lit){
    pipe(ice,[0,-.12,0],[0,.105,0],1.39,32);
    pipe(enamel,[0,1.52,0],[0,1.876,0],.483,16,.133);
    hoop(ice,0,0,1.44,.253,.158,.113,24);
    for(const s of [-1,1])box(ice,s*1.315,-1.22,0,.152,.758,.396,-s*.24);
    return;
  }
  const profile=[[-1.71,.63],[-1.53,.91],[-1.346,.856],[-1.21,1],[-.75,1.27],[-.194,1.334],
    [-.106,1.37],[.094,1.357],[.16,1.372],[.284,1.341],[.83,1.137],[1.19,.828],[1.29,.6],[1.53,.51]];
  const paints=[0,steel,ink,plate,ink,steel,plate,ink,plate,ice,steel,ink,plate,ice];
  for(let j=1;j<profile.length;j++){
    const [a,r]=profile[j-1],[b,R]=profile[j];
    pipe(paints[j],[0,a,0],[0,b,0],r,24,R);
  }
  for(const s of [-1,1]){
    slab(ice,[[s*.75,-1.39],[s*1.51,-1.73],[s*1.48,-.9],[s*1.04,-.45]],0,.36);
    pipe(plate,[s*.591,-1.23,.812],[s*.872,-.25,1.018],.075,7);
  }
  pipe(ink,[0,0,1.202],[0,0,1.441],.479,16,.371);
}

function repair({slab,pin,box},lit){
  if(lit){
    const a=.391,b=1.322;
    slab(enamel,[[-a,b],[a,b],[a,a],[b,a],[b,-a],[a,-a],[a,-b],
      [-a,-b],[-a,-a],[-b,-a],[-b,a],[-a,a]],.57,.314,.096);
    for(const s of [-1,1])box(rose,s*1.45,-1.18,.35,.187,.78,.188,-s*.74);
    return;
  }
  const path=[[-1.896,.928],[-1.17,1.819],[1.17,1.819],[1.896,.928],[1.71,-.87],[0,-2.118],[-1.71,-.87]];
  for(const [scale,z,c] of [[1,0,plate],[.897,.154,rose],[.774,.266,ink]]){
    slab(c,path.map(([x,y])=>[x*scale,y*scale]),z,.336,.052);
  }
  for(const s of [-1,1]){
    for(const [x,y] of [[1.589,.891],[1.53,-.61],[.92,1.567]])pin(steel,s*x,y,.184,.091,.173,6);
    box(plate,s*1.187,.192,.338,.897,.274,.227,s*.11);
  }
}

export function capsule(kind){
  const build=({laser,bomb,health:repair})[kind]??repair;
  return {
    casework:machine('Supply casing '+kind,m=>build(m,false)),
    light:machine('Supply lens '+kind,m=>build(m,true)).geometry
  };
}

export function gimbal(r,w,count){
  return machine('Containment '+r,({hoop,box})=>{
    for(let i=0;i<count;i++){
      const a=tau*i/count;
      hoop(enamel,0,0,0,r,w,w,Math.ceil(64/count),a+.073,tau/count-.146);
      box(plate,r*Math.cos(a),r*Math.sin(a),0,w*1.56,w*1.9,w*1.85,a);
    }
  }).geometry;
}
