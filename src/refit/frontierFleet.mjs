import {shell,mount} from './polarFleet.mjs';

const alloy=0x90acbd,white=0xf5eacc,ink=0x11192e,oil=0x233758,gold=0xeb9842;
const teal=0x009789,leaf=0x7ad739,yellow=0xffcb41,cyan=0x35fafa,ember=0xff5835;
const violet=0x692dad,lilac=0xca81ff,rose=0xda295b;
const sides=[-1,1], tau=2*Math.PI;

// Recessed optics, vaned intake, heat strips and a barrel lip. Geometry
// for each colour is baked into the structural part, including its lights.
function socket({port,panel,trim},x,y,z,r,color,direction=1) {
  port(oil,x,y,z,r,.6*r);
  trim(gold,x,y,z+.3*r*direction,r,.64*r);
  port(ink,x,y,z+.35*r*direction,r*.82,r*.18);
  for(let i=0;i<12;i++) {
    const a=tau*i/12;
    panel(i%3?alloy:white,x+r*.71*Math.cos(a),y+r*.71*Math.sin(a),z+.48*r*direction,
      r*.3,r*.114,r*.12,a+.24);
  }
  port(color,x,y,z+.52*r*direction,r*.53,r*.22,true);
  port(white,x,y,z+.66*r*direction,r*.25,r*.12,true);
}

// Matched to the imported combat frames' normalized wingspan. The
// receiver, vent louvers and battery casing add just two draws per ship.
// Use the same sockets on the older fleet, whose nose points down -Z.
export function combatPlates(type,role,accent,size) {
  const parts=shell('Airframe • '+type,kit=>{
    const {stamp,panel,neon,port,trim}=kit;
    const heavy=role==='heavy', tech=role==='tech';
    const scale=heavy?1:.8;
    for(const s of sides){
      const x=s*.145*scale,y=.01*scale;
      for(let j=-2;j<=2;j++){
        panel(j===0?alloy:ink,x+j*.011*scale,y,-.226,.004*scale,.039*scale,.009,.12*s);
      }
      const station=heavy?.31:.24;
      port(oil,s*station,-.055*scale,-.338,.025*scale,.07);
      for(let j=0;j<3;j++)trim(j===1?gold:alloy,s*station,-.055*scale,-.322-j*.016,.025*scale,.023);
      if(tech){
        // Long knife-like phase vanes taper out of the gyro housing.
        stamp('sail',oil,s*.125,.016,.048,s*.037,.024,.054,s*.54);
        stamp('sail',alloy,s*.136,.036,.041,s*.034,.021,.047,s*.54);
        for(let j=0;j<5;j++)neon(accent,s*(.18+j*.018),.083+.011*j,.014,.012,.01,.065,s*.54);
      }else if(heavy){
        for(let j=0;j<4;j++){
          stamp('talon',j===0?alloy:oil,s*.126,.054,.24-.057*j,s*.016,.016,.009,-s*.1);
          neon(j===0?white:accent,.318*s,.068,.239-.057*j,.085,.011,.011,-s*.1);
        }
      }else{
        // Raked pinions blend the split tip actuators into the existing
        // moving outboard stabilizers instead of leaving a free-floating cap.
        const long=type==='lancer'||type==='strafer';
        stamp('pinion',oil,s*.153,.006,-.078,s*.033,.024,long?-.044:-.032,-.04*s);
        stamp('pinion',alloy,s*.171,.016,-.071,s*.031,.022,long?-.041:-.029,-.04*s);
        stamp('pinion',ink,s*.176,.021,-.062,s*.029,.022,long?-.038:-.026,-.04*s);
        for(let j=0;j<4;j++){
          const t=.202+.029*j;
          panel(alloy,s*t,.049,-.04+.018*j,.018,.009,.119,0,0,-s*.24);
          neon(j===3?white:accent,s*t,.055,-.067+.018*j,.01,.006,.037,0,0,-s*.24);
        }
      }
    }
  });
  parts.scale.setScalar(size);
  return parts;
}

// Segmented focusing vanes travel with the moving barrels and contract
// just before the flash. The ring is a single instanced design per colour.
function iris(parent,x,y,z,r,color) {
  const rotor=shell('Focusing ring • '+color,({neon})=>{
    for(let j=0;j<10;j++) {
      const a=j*tau/10;
      neon(j%5?color:white,Math.cos(a),Math.sin(a),0,.27,.39,.1,a+.43);
    }
  });
  rotor.position.set(x,y,z);
  parent.add(rotor);
  return (t,charge)=>{
    rotor.visible=charge>.08;
    const d=r*(2.68-charge*1.68);
    rotor.scale.set(d,d,charge*r);
    rotor.rotation.z=t*2.18+charge*1.51;
  };
}

export function kestrel() {
  const body=shell('Kestrel • keel',kit=>{
    const {stamp,panel,neon}=kit;
    stamp('keel',oil,0,0,0,.31,.34,.29);
    stamp('keel',teal,0,.55,-.32,.29,.32,.27);
    stamp('hood',white,0,1.42,.48,.53,.46,.52);
    stamp('hood',ink,0,1.63,.64,.48,.48,.49);
    stamp('hood',0x11acce,0,1.82,.69,.39,.46,.41);
    for(const s of sides){
      stamp('pinion',gold,.87*s,.4,-2.4,s*.49,.66,.62,s*1.04);
      stamp('pinion',ink,1.24*s,-.16,-1.62,s*.43,.49,.72,-s*.42);
      for(let i=0;i<6;i++)panel(i%2?ink:leaf,s*1.79,1.36,-2.8+.47*i,.63,.27,.23,-.35*s);
      neon(yellow,s*.84,.22,4,.28,.34,2.9,0,0,-s*.18);
      socket(kit,s*1.22,.28,-4.27,.93,cyan,-1);
    }
    socket(kit,0,-.47,5.35,.72,ember);
  });
  const foils=sides.map(s=>mount(body,shell('Kestrel • raked pinion',kit=>{
    const {stamp,panel,neon}=kit;
    stamp('pinion',ink,0,0,0);
    stamp('pinion',teal,.12,.27,.2,.98,.94,.99);
    stamp('pinion',white,.24,.55,.6,.86,.71,.8);
    stamp('pinion',leaf,.09,.64,.81,.67,.7,.73);
    for(let i=0;i<4;i++){
      stamp('pinion',i%2?ink:teal,.3+i*.76,-.31,-1.23-i*.72,.5,.7,.78,-.18,0,.18);
      panel(oil,2.07+i*.65,1.5+i*.15,-1-i*.39,.22,.23,1.78,.15,0,-.41);
    }
    neon(ember,3.3,.78,.82,.32,.32,1.55,0,0,-.24);
    // A ventral pylon carries the gun from the recessed wing spar.
    stamp('carapace',oil,3,.58,-.15,.22,.29,.29);
    panel(gold,3,.79,.47,.82,.49,1.63);
    for(let j=0;j<4;j++){
      panel(ink,3,.96,-.58+.31*j,1.02,.26,.12);
      panel(oil,4.51+j*.61,1.07,-1.82-j*.69,.3,.26,1.32,.1,0,-.56);
    }
    socket(kit,3,.6,1.27,.59,ember);
  }),s*1.54,.1,.6,s));
  const lenses=foils.map(f=>iris(f,3,.6,1.74,.67,cyan));
  body.userData.hardpoints=foils;
  body.userData.articulate=(time,wind)=>{
    foils.forEach((f,i)=>{
      const s=i?1:-1;
      f.rotation.z=s*(.07+.22*Math.sin(time*5.8)-wind*.68);
      f.rotation.y=s*(.06+.25*wind);
      lenses[i](time,wind);
    });
  };
  return body;
}

export function scarab() {
  const body=shell('Scarab • ventral cannon',kit=>{
    const {stamp,panel,neon}=kit;
    stamp('carapace',ink,0,-.56,0,1.34,1.25,1.16);
    stamp('carapace',0xb63419,0,.32,-.62,1.21,1.24,1.15);
    stamp('carapace',gold,0,1.02,-1.44,1.06,1,1.04);
    stamp('hood',oil,0,2.34,.11,.63,.8,.74);
    stamp('hood',0x0d182d,0,2.58,.53,.47,.74,.63);
    stamp('hood',0x357586,0,2.92,.61,.37,.7,.51);
    for(const s of sides){
      for(let j=0;j<4;j++){
        panel(ink,s*(1.45+.24*j),1.94-.21*j,2.12-.11*j,.56,.14,2.48,-s*.74,-.31,-s*.19);
        neon(yellow,s*(1.49+.24*j),2.01-.21*j,2.12-.11*j,.16,.12,2.13,-s*.74,-.31,-s*.19);
      }
    }
    socket(kit,0,-.48,5.14,1.87,ember);
    socket(kit,0,0,-6.12,2.11,yellow,-1);
    for(const s of sides)for(let i=0;i<5;i++){
      panel(oil,s*2.07,2.28,-3.9+.83*i,1.3,.71,.32,-s*.57);
      neon(yellow,s*2.23,2.54,-3.9+.83*i,1.12,.33,.19,-s*.57);
    }
  });
  const claws=sides.map(s=>mount(body,shell('Scarab • jaw',kit=>{
    const {stamp,neon}=kit;
    stamp('mandible',ink,0,0,0,1,.95,.93);
    stamp('mandible',0x9a243b,.21,.51,-.17,.99,1,.98);
    stamp('mandible',gold,.24,1,-.15,.95,.8,.92);
    stamp('mandible',white,.19,1.32,-.21,.86,.64,.77);
    for(let i=0;i<4;i++){
      stamp('talon',i%2?gold:oil,2+i*.35,-.92,i*1.38,.34,.62,-.39,-.36);
      neon(ember,3+i*.48,2.42-i*.06,.4+i*.77,1.57,.29,.22,-.25);
    }
    socket(kit,4.26,.18,5.54,.92,ember);
  }),s*2.22,-.51,-.44,s));
  const lenses=claws.map(c=>iris(c,4.26,.18,6.26,.94,yellow));
  body.userData.hardpoints=claws;
  body.userData.articulate=(t,w)=>{
    for(const [i,arm] of claws.entries()){
      arm.rotation.z=(i?1:-1)*(.1*Math.cos(3*t)-.53*w);
      arm.rotation.y=(i?1:-1)*(-.26+.45*w);
      arm.position.z=1.27*w-.44;
      lenses[i](t,w);
    }
  };
  return body;
}

export function nautilus() {
  const body=shell('Nautilus • helm',kit=>{
    const {stamp,trim,port}=kit;
    stamp('carapace',violet,0,0,0,.94,1,1.13);
    stamp('carapace',oil,0,-.44,0,.87,1,1.12);
    port(ink,0,0,.4,3.25,3.4);
    trim(lilac,0,0,1.81,3.21,1,true);
    trim(gold,0,0,-1.3,3.18,1);
    socket(kit,0,0,4.78,1.85,cyan);
    socket(kit,0,0,-4.21,1.92,lilac,-1);
    for(const s of sides) stamp('sail',violet,1.6*s,0,-1.86,.48*s,.76,.9,-.82*s);
  });
  const wheel=mount(body,shell('Nautilus • turbine',({stamp,neon,trim})=>{
    trim(gold,0,0,0,4.29,1.39);
    for(let j=0;j<6;j++) {
      const a=j*tau/6,x=Math.cos(a),y=Math.sin(a);
      stamp('sail',ink,2.9*x,2.9*y,0,.99,.8,.96,a);
      stamp('sail',j%2?violet:alloy,3*x,3*y,.51,.98,.84,.91,a);
      stamp('sail',j%2?lilac:white,3.23*x,3.23*y,.91,.91,.67,.84,a);
      for(let k=0;k<4;k++){
        const d=4.4+k*.52;
        stamp('box',k%2?oil:gold,x*d,y*d,2.37-k*.18,.24,1.87-k*.2,.71,a+.29);
      }
      neon(cyan,4.15*x,4.15*y,3.52,1.97,.28,.56,a);
    }
  }),0,0,0);
  const lens=iris(body,0,0,6.18,1.84,lilac);
  body.userData.articulate=(t,w)=>{
    lens(t,w);
    wheel.rotation.z=t*1.74+w*1.55;
    wheel.scale.x=wheel.scale.y=.94+.16*w;
    wheel.position.z=.28+1.3*w;
  };
  return body;
}

// The Ark opens its two feather fans when the outboard reactors go
// dark. Only the vanes move. The weak points stay on the fixed spars.
export function zenithArk() {
  const body=shell('Zenith Ark • sanctuary',kit=>{
    const {stamp,port,panel,neon,trim}=kit;
    // The keel mesh extends 24 units along +Z. End the overlapping
    // armour behind the reactor socket even when the wings retract.
    stamp('carapace',ink,0,.3,-2,5.3,6.35,3.74);
    stamp('keel',oil,0,3,-3,2.21,2.9,.91);
    stamp('keel',white,0,6,-5,1.8,2.65,.96);
    stamp('hood',violet,0,14,-4,2.2,2.14,2.6);
    socket(kit,0,0,17.34,9.43,rose);
    port(ink,0,0,10,10.3,12);
    trim(gold,0,0,14.8,10.6,6);
    for(const s of sides){
      stamp('sail',gold,6*s,8,-13,3.7*s,3.2,3.5,s*.99);
      stamp('sail',oil,6*s,6,-11,3.51*s,3,3.22,s*1.03);
      stamp('sail',violet,6*s,-4,-12,4.1*s,2.8,3,s*-1.43);
      for(const y of [-3,3]){
        panel(ink,s*30,y,-3,43,6.5,11,s*y*.012);
        panel(alloy,s*30,y,2.4,39,3.9,2,s*y*.012);
        neon(lilac,s*29,y,3.7,39,.78,.78,s*y*.012);
      }
      for(let j=0;j<8;j++){
        const x=s*(13+j*2);
        panel(j%2?gold:oil,x,0,4.6,1.43,11.4,4.2,-s*.18);
        neon(ember,x,0,6.85,.5,6.13,.34,-s*.18);
      }
      stamp('carapace',rose,34*s,0,-5,3.42,4.7,4.2);
      stamp('carapace',ink,34*s,2,-5,3.13,4.26,4);
      socket(kit,34*s,0,10,8.33,cyan);
      socket(kit,34*s,0,-22,6.31,violet,-1);
    }
  });
  const fans=[];
  for(const s of sides)for(const j of [-1,1]) {
    const fan=mount(body,shell('Zenith Ark • eclipse vanes',({stamp,neon,panel})=>{
      for(let k=0;k<6;k++){
        const a=k*.212-.07,x=4*k,y=6.4-k*1.15,z=-k*3.72;
        stamp('pinion',ink,x,y,z,3.39,3.83,2.46,a);
        stamp('pinion',k%2?gold:alloy,x,y+1,z+2,3.27,3.1,2.37,a);
        stamp('pinion',k%2?rose:violet,x,y+1.84,z+2.91,3.07,2.78,2.06,a);
        panel(oil,x+7,y+1.7+7*a,z+6,12,2.7,3.9,a);
        neon(k%2?yellow:lilac,x+7,y+1.7+7*a,z+8.16,10,.63,.68,a);
      }
    }),s*23,j*3,-8,s);
    fan.scale.y=j;
    fans.push({fan,s,j});
  }
  return {body,fans,animate(t,open,power){
    for(const {fan,s,j} of fans){
      fan.rotation.z=s*j*(.08+.44*open+.18*power+.08*Math.sin(1.46*t));
      fan.rotation.y=s*(.29-.28*open+.13*Math.sin(t));
    }
  }};
}
