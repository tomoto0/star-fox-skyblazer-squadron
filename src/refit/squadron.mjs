import * as T from 'three';
import { interceptor, wingDesign } from './interceptor.mjs';
import { assembly, casting, liftRotor } from './workshop.mjs';
import { buildThrusterPlume } from './plume.js';
import { scanBar } from '../world/relay.mjs';

const dark=0x111d31,steel=0x556579,edge=0xb7c9d1,gold=0xe5a347;
const tau=Math.PI*2,sides=[-1,1];
const observers={
  scout:{paint:0xda3946,metal:0x624f6e},
  relaydrone:{paint:0xcf457d,metal:0x644672},
};
export function isFighter(type){return Object.hasOwn(observers,type)||!!wingDesign(type);}


// Positions are expressed at a twenty-unit wingspan. The same outer
// transform scales the wing stations, thrust sockets, wingtips and lights.
// The gun doors and two dorsal speed brakes share a draw. Each target
// moves disjoint vertices, so banking never bends a moving gun fairing.
function shutters(type,spec,eye,gunZ){
  const heavy=type==='bomber'||type==='strafer';
  const rail=type==='sniper'||type==='lancer';
  const span=type==='bomber'?5.868:4.549;
  const length=rail?1.45:heavy?.768:1.08;
  const hinge=gunZ+length*2.72;
  const x=eye?2.184:span+.606;
  const fast=rail||type==='harrier'||type==='skytalon'||type==='seeker';
  const blade=casting(type==='bomber'?'Armoured brake':fast?'Fork brake':'Kite brake',spec.paint,spec.metal);
  const ax=eye?3.16:2.27, ay=eye?1.53:1.39, az=eye?-.48:1.21;
  const g=assembly(type+' articulated covers',spec.paint,spec.metal,({fit,stamp})=>{
    for(const s of sides){
      if(eye){
        fit('Finder',x*s,1.883,-3.776,s*1.161,1.114,1.344,0,Math.PI);
      }else{
        const a=spec.stations[1],b=spec.stations[2];
        const w=T.MathUtils.clamp((span/20-a[0])/(b[0]-a[0]),0,1);
        const y=20*(a[3]+w*(b[3]-a[3]))-1.28;
        fit('Shroud',s*x,y,hinge,s*(heavy?1.36:1),heavy?1.36:1.18,length);
      }
    }
    for(const s of sides)stamp(blade,s*ax,ay,az,s*(eye?1.63:1.32),1.25,fast?3.97:heavy?2.86:3.34);
  });
  const geo=g.geometry;
  if(!geo.morphAttributes.position){
    const open=geo.attributes.position.clone();
    const a=eye?.48:rail?.44:heavy?.52:.657;
    const c=Math.cos(a),d=Math.sin(a);
    const count=blade.attributes.position.count;
    const first=open.count-2*count;
    for(let i=0;i<first;i++){
      const s=Math.sign(open.getX(i));
      const u=s*open.getX(i)-x;
      if(eye){
        const v=open.getY(i)-1.883;
        open.setXYZ(i,s*(x+u*c-v*d+.38),1.883+v*c+u*d+.45,open.getZ(i)-.22);
      }else{
        const z=open.getZ(i)-hinge;
        open.setXYZ(i,s*(x+c*u-d*z),open.getY(i),hinge+d*u+c*z);
      }
    }
    const poses=[open];
    for(const offset of [first,first+count]){
      const pose=geo.attributes.position.clone();
      const angle=fast?1.12:eye?.82:.99;
      const C=Math.cos(angle),S=Math.sin(angle);
      for(let i=offset;i<offset+count;i++){
        const y=pose.getY(i)-ay, z=pose.getZ(i)-az;
        pose.setXYZ(i,pose.getX(i),ay+y*C+z*S,az+z*C-y*S);
      }
      poses.push(pose);
    }
    geo.morphAttributes.position=poses;
    geo.morphAttributes.normal=poses.map(position=>{
      const pose=new T.BufferGeometry();
      pose.setAttribute('position',position);
      pose.computeVertexNormals();
      return pose.attributes.normal;
    });
  }
  g.updateMorphTargets();
  g.name='Deployable covers';
  return g;
}

// A roll opens the inner panel first. On attack both rise before the
// muzzle lights, then bleed off at a slower rate as the ship accelerates.
export function trimBrakes(weights,bank,attack,holding,evading,dt){
  const turn=Math.sin(bank)*.83;
  const trim=.055+(holding?.25:0)+(evading?.13:0)+.57*attack;
  for(let i=1;i<=2;i++){
    const goal=T.MathUtils.clamp(trim+(i===1?turn:-turn),0,1);
    weights[i]=T.MathUtils.damp(weights[i],goal,goal>weights[i]?10:5.6,dt);
  }
}

function glassFrames({pipe,cable},paint){
  const hoops=[[-3.92,1.24,.76,1.34],[-1.84,1.64,1.22,1.68],[-.4,1.78,1.3,1.66],[.96,1.48,1.06,1.6]];
  for(const i of [0,2,3]){
    const [z,w,h,y]=hoops[i],path=[];
    for(let j=0;j<=14;j++)path.push([w*Math.cos(j*Math.PI/14),y+h*Math.sin(j*Math.PI/14),z]);
    cable(i===3?paint:steel,path,i===2 ? .067 : .095,6);
  }
  for(const s of sides){
    const rail=[[-5.67,.353,.944],...hoops.map(([z,w,,y])=>[z,w,y]),[2.17,.848,1.58]];
    cable(dark,rail.map(([z,w,y])=>[w*s,y,z]),.128,7);
    cable(edge,rail.map(([z,w,y])=>[w*s,y+.077,z]),.063,6);
    pipe(steel,[s*1.843,1.13,-2.16],[s*1.12,.462,-5.35],.136,7,.055);
  }
}

function fuselage(type,shape,gunZ){
  const {paint,metal,stations}=shape;
  const long=type==='lancer'||type==='harrier'||type==='sniper';
  const manta=type==='ray'||type==='phantom';
  const bomber=type==='bomber';
  return assembly(type+' armour',paint,metal,m=>{
    const {cable,pipe,deck,fit,hoop}=m;
    glassFrames(m,paint);
    fit('Louvre',0,1.463,3.323,1.77,1.14,1.18);
    deck(steel,0,-1.148,-1.164,3.715,1.271,8.098,.517);
    deck(dark,0,-1.341,-4.867,2.523,1.442,4.581,.54);
    fit('Optic',0,-1.374,-6.792,.967,.967,1.023,0,Math.PI);
    for(const s of sides){
      const x=s*3.3;
      fit('Iris',x,-.32,7.322,1.23,1.23,1.72);
      // Clamp the cannon to the lower wing spar, clear of the intake.
      const u=s*(bomber?5.868:4.549),z=gunZ+1.376;
      const a=stations[1],b=stations[2];
      const k=T.MathUtils.clamp((Math.abs(u)/20-a[0])/(b[0]-a[0]),0,1);
      const base=(a[3]+(b[3]-a[3])*k)*20;
      const y=base-1.28;
      deck(dark,u,base-.647,.636,1.326,1.485,4.22,.32);
      deck(metal,u,y,-.913,1.471,1.525,5.971,.42);
      deck(paint,u,y-.047,-2.201,1.493,1.592,1.4,.206);
      pipe(steel,[u,y,-3.394],[u,y,z],.463,12,.322);
      pipe(dark,[u,y,z+.387],[u,y,z-1.04],.301,12,.279);
      fit('Muzzle',u,y,gunZ+.287,.688,.688,.75,0,Math.PI);
      for(let j=0;j<4;j++)hoop(j===0?gold:steel,u,y,-3.982-.29*j,.439,.12,.122,8);
      // Two hydraulics running along the fairing and recessed afterbody.
      cable(steel,[[s*2.05,1.099,-2.435],[s*2.164,1.341,.097],[s*2.18,.78,3.244],[x,.57,5.48]],.115,7);
      cable(gold,[[s*.95,1.388,2.261],[s*1.052,1.361,3.887],[s*1.533,.617,4.521],[s*2.48,.124,5.216]],.077);
      deck(steel,s*2.25,-.38,4.879,1.43,1.481,4.44,.27);
      pipe(paint,[s*1.68,-.21,6.347],[x,-.34,6.796],.226,8);
      if(long){
        // Lance roots meet the tapered nose rather than a separate
        // floating target ring in front of it.
        pipe(steel,[s*.78,.31,-6.218],[s*.459,.238,-8.992],.165,8,.071);
        pipe(gold,[s*1.611,.582,-4.823],[s*2.552,.58,-6.344],.139,7,.04);
      }
      if(type==='seeker'||type==='fighter'||type==='harrier'){
        fit('Rake',s*1.677,.406,-4.179,s*1.28,1.9,1.12,0,0,s*.162);
      }
      if(manta){
        pipe(edge,[s*1.755,-.26,-7.385],[s*3.418,-.018,-4.675],.119,7,.226);
        cable(steel,[[s*2.531,.626,-5.886],[s*4.62,1.011,-3.341],[s*5.91,1.264,-2.394]],.119,7);
        fit('Duct',s*5.693,1.783,.166,1.019,1.019,1.631,-Math.PI/2);
      }
      if(type==='strafer'||bomber){
        const v=s*6.714;
        deck(steel,v,.074,.471,2.038,2.439,6.99,.491);
        deck(paint,v,1.083,.186,1.857,.455,4.917,.271);
        fit('Louvre',v,1.267,-.108,1.024,1.117,1.349);
        fit('Iris',v,0,3.63,.89,.89,1.346);
        for(const j of sides){
          const x=v+j*.39;
          pipe(dark,[x,-.417,-2.782],[x,-.417,-3.73],.345,10);
          pipe(gold,[x,-.417,-3.688],[x,-.417,-4.27],.239,10,.081);
        }
      }
      if(type==='sniper'){
        const rail=x*.517;
        pipe(dark,[rail,-1.08,-2.441],[rail,-1.12,-10.511],.388,10,.293);
        for(let j=0;j<6;j++)hoop(j%3===0?gold:edge,rail,-1.119,-7.667-.366*j,.344,.112,.146,12);
        fit('Muzzle',rail,-1.12,-11.036,.738,.738,.96,0,Math.PI);
      }
      if(type==='skytalon'){
        fit('Rake',s*3.91,-.671,2.791,s*1.08,1.73,1.32,0,0,-s*1.113);
      }
    }
    if(type==='sniper')pipe(edge,[0,-.21,-8.322],[0,-.214,-12.189],.172,12,.047);
    if(bomber)deck(steel,0,2.07,3.121,2.641,1.47,3.46,.47);
  });
}

// Separate scout and relay silhouettes, built around a large moving iris.
// Side ducts, vanes and camera pod all attach to the central pressure shell.
function observer(type,shape){
  const {paint,metal}=shape,relay=type==='relaydrone';
  return assembly(type+' airframe',paint,metal,({deck,fit,pipe,hoop,box,cable})=>{
    pipe(steel,[0,0,-3.97],[0,0,1.451],3.126,20,3.918);
    pipe(dark,[0,0,1.45],[0,0,5.511],3.907,20,1.217);
    fit('Optic',0,0,-3.973,3.587,3.587,2.834,0,Math.PI);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      hoop(i%3?metal:paint,0,0,-1.411,3.547,.466,4.128,3,a+.037,.454);
      const c=Math.cos(a),s=Math.sin(a);
      pipe(edge,[3.687*c,3.687*s,.412],[2.091*c,2.091*s,4.54],.143,7);
    }
    for(const s of sides){
      const x=s*6.522;
      deck(steel,s*3.497,.136,.319,1.696,1.569,3.638,.37);
      deck(dark,s*3.369,-.082,4.011,2.736,2.225,6.674,.41);
      fit('Iris',s*3.3,-.32,7.322,1.23,1.23,1.72);
      fit('Duct',x,.186,.015,2.69,2.69,2.334,-Math.PI/2);
      fit('Louvre',s*3.207,1.267,3.215,1.827,1.462,1.583);
      if(relay){
        pipe(steel,[s*3.017,1.787,1.114],[s*4.731,5.386,.774],.312,8,.122);
        box(paint,s*4.741,5.383,.794,.417,.572,.459);
      }else{
        cable(paint,[[x,-.541,-2.319],[s*5.345,-1.546,-3.737],[s*4.258,-2.7,-4.31]],.212,8);
        fit('Muzzle',s*4.24,-2.678,-4.992,.86,.86,1.18,0,Math.PI);
      }
    }
  });
}


// Object3D.lookAt faces +Z. Keep modelling coordinates nose-first along
// -Z and turn the complete assembly, including its weapon and thrust cues.
export function flightEnemy(type,def,sprite){
  const root=new T.Group(),frame=new T.Group();
  root.userData.fighter=true;
  frame.name='combatFrame';
  frame.rotation.y=Math.PI;
  frame.scale.setScalar(def.size/20);
  root.add(frame);
  const spec=observers[type]??wingDesign(type),eye=!!observers[type];
  const gunZ=type==='lancer'||type==='sniper' ? -8.41 : type==='bomber' ? -6.206 : -6.851;
  const flare=(name,x,y,z,size)=>{
    const light=sprite(def.glow,size,.77);
    light.name=name;light.position.set(x,y,z);frame.add(light);
  };
  if(eye){
    frame.add(observer(type,spec));
    for(const s of sides)frame.add(liftRotor(s*6.522,.186,.015,2.69,2.334));
    flare('combatWeaponGlow',0,0,-5.153,3.939);
  }else{
    frame.add(interceptor(type,20),fuselage(type,spec,gunZ));
    if(type==='ray'||type==='phantom'){
      for(const s of sides)frame.add(liftRotor(s*5.693,1.783,.166,1.019,1.631));
    }
    const [span,front,back,height]=spec.stations.at(-1);
    for(const s of sides){
      const tip=assembly(type+' movable tips',spec.paint,spec.metal,({fit})=>{
        fit('Rake',0,0,0);
        const swept=type==='lancer'||type==='sniper'||type==='harrier';
        const low=type==='ray'||type==='phantom'||type==='seeker';
        // Mount the rudder in the thick, inboard part of the winglet.
        // The whole assembly still banks about its original hinge.
        fit('Rudder',.752,low?-.043:.083,.359,1.1,low?-.94:swept?1.54:1.173,
          swept?-.87:.811,0,0,low?.47:-.36);
      });
      tip.name=s===1?'combatWingL':'combatWingR';
      const prev=spec.stations.at(-2);
      const seam=.043;
      tip.position.set(s*20*(span+seam*(prev[0]-span)),20*(height+seam*(prev[3]-height)),
        10*((1-seam)*(front+back)+seam*(prev[1]+prev[2])));
      tip.scale.set(s*(type==='ray'?1.661:1.19),1.517,Math.max(.732,(back-front)*11));
      frame.add(tip);
      const inner=spec.stations[1],outer=spec.stations[2];
      const x=type==='bomber'?5.868:4.549;
      const f=T.MathUtils.clamp((x/20-inner[0])/(outer[0]-inner[0]),0,1);
      flare('combatWeaponGlow',s*x,20*(inner[3]+f*(outer[3]-inner[3]))-1.28,gunZ-.126,2.238);
    }
  }
  frame.add(shutters(type,spec,eye,gunZ));
  const detail=skinDetail(type,spec,eye);
  detail.name='Near-field fittings';
  frame.add(detail);
  const radius=eye?2.51:.623;
  const dial=assembly('Reticle '+type,spec.paint,spec.metal,({hoop,box,slab,pipe})=>{
    // A mechanical iris turns with the warning ring. Each leaf overlaps
    // its neighbour in projection while the centre stays open to the lens.
    const polar=(a,r)=>[radius*r*Math.cos(a),radius*r*Math.sin(a)];
    const count=eye?12:8;
    for(let j=0;j<count;j++){
      const a=tau*j/count,b=a+tau/count;
      slab(j%2?steel:dark,[polar(a,.99),polar(b,.99),polar(b+.48,.57),polar(a+.46,.57)],
        -.048*radius,.098*radius,.16);
      if(eye)pipe(gold,[...polar(a,.84),-.15*radius],[...polar(a,.84),0],radius*.045,6);
    }
    for(let j=0;j<6;j++){
      const a=tau*j/6;
      hoop(def.glow,0,0,0,radius,.104*radius,.131*radius,6,a+.091,.884);
      box(edge,radius*Math.cos(a),radius*Math.sin(a),0,.279*radius,.091*radius,.188*radius,a);
    }
  });
  dial.material=new T.MeshStandardMaterial({vertexColors:true,emissive:def.glow,emissiveIntensity:.48,side:T.DoubleSide});
  dial.position.set(0,eye?0:-1.374,eye?-4.749:-7.174);
  dial.name='combatSensorRing';
  frame.add(dial);
  for(const s of sides){
    const x=s*3.3;
    const rotor=assembly('Exhaust vanes '+type,spec.paint,spec.metal,({hoop,box})=>{
      hoop(steel,0,0,0,.643,.097,.144,24);
      for(let i=0;i<12;i++){
        const a=tau*i/12;
        box(i%2?gold:edge,.412*Math.cos(a),.412*Math.sin(a),0,.465,.112,.084,a+.52);
      }
    });
    rotor.position.set(x,-.32,7.643);
    rotor.name='combatEngineCollar';
    frame.add(rotor);
    const jet=buildThrusterPlume(def.glow,.666,5.613,'combatEnginePlume');
    jet.position.set(x,-.32,7.874);
    frame.add(jet);
    flare('combatEngineGlow',x,-.32,7.973,2.872);
    flare('combatWarningLight',x,.42,1.959,2.357);
  }
  if(type==='bomber'||type==='relaydrone'){
    const antenna=scanBar();
    antenna.scale.setScalar(type==='bomber'?1.28:1.64);
    antenna.position.set(0,eye?3.497:2.781,eye ? .067 : 3.114);
    frame.add(antenna);
  }
  return root;
}

// One optional draw for close passes. All coordinates on the tapering
// nose and wing follow the same station data used by the pressure hull.
function skinDetail(type,spec,eye){
  return assembly(type+' surface equipment',spec.paint,spec.metal,m=>{
    const {pipe,hoop,fit,box,deck,cable}=m;
    for(const s of sides){
      const x=s*3.3;
      for(let j=0;j<12;j++){
        const a=j*tau/12;
        hoop(j%3===0?gold:steel,x,-.32,6.571,1.163,.195,.513,2,a+.034,.416);
        const u=x+1.021*Math.cos(a),v=-.32+1.021*Math.sin(a);
        pipe(dark,[u,v,6.276],[u,v,6.478],.078,5,.078,false);
      }
      if(eye){
        // Restricted to the near detail pass, above the edge of the
        // optical housing and clear of the rotating central reticle.
        fit('Parallax',s*2.12,2.32,-3.837,s*1.22,1.03,.91,0,Math.PI,s*.69);
        fit('Bleed',x,1.02,5.04,s*.846,.96,.84);
        const u=s*6.522;
        // An external fork supports the duct on a gimbal, with a vented
        // collar and counterweights. The rotor still clears the inner lip.
        for(const t of sides){
          const z=t*2.51;
          pipe(steel,[u,.17,z*.88],[u,.17,z*1.16],.518,10,.375);
          pipe(gold,[u,.17,z*1.16],[u,.17,z*1.21],.192,8);
          cable(spec.metal,[[s*3.47,.51,z*.53],[s*4.72,.18,z],[u,.17,z]],.22);
          for(let i=0;i<3;i++)box(edge,s*(4.69+i*.52),.38,z,.213,.111,.216);
        }
        pipe(dark,[s*1.027,2.987,-2.426],[s*1.846,1.81,-4.445],.157,7);
        cable(gold,[[x,-.95,3.497],[x,-1.25,4.17],[x,-1.259,6.491]],.095);
        for(let j=0;j<8;j++){
          const a=tau*j/8;
          const p=[u+2.316*Math.cos(a),.87,2.316*Math.sin(a)];
          pipe(steel,[u+2.184*Math.cos(a),.433,2.184*Math.sin(a)],p,.146,6,.098);
        }
        continue;
      }

      const nose=spec.nose;
      const point=(row,angle,offset=0)=>{
        const [z,w,h,y]=row;
        return [s*(20*w+offset)*Math.cos(angle)**.78,
          20*y+(20*h+offset)*Math.sin(angle)**.78,z*20];
      };
      // Recess line and thin shoulder strip, with inspection fasteners.
      for(const a of [.303,.776]){
        const path=nose.slice(1).map(r=>point(r,a,.043));
        cable(a>.35?dark:edge,path,.042,6);
        for(let j=1;j<3;j++)pipe(steel,point(nose[j],a,-.031),point(nose[j],a,.114),.066,6);
      }
      const trim=[];
      for(let j=0;j<=9;j++)trim.push(point(nose[2],.018+j*.169,.042));
      cable(steel,trim,.05,5);

      // The camera faces forward (-Z). Mount the saddle on the tapered
      // forward part of each nacelle, ahead of its existing vent stack.
      fit('Parallax',x,1.084,-3.296,s*.956,.785,1.02,0,Math.PI);
      fit('Bleed',x,1.162,-1.912,s*1.094,1.07,1.08,-.079);
      // Lower cowling hinges and service grilles for the gun pack.
      const u=s*(type==='bomber'?5.868:4.549);
      const a=spec.stations[1],b=spec.stations[2];
      const fraction=(Math.abs(u)/20-a[0])/(b[0]-a[0]);
      const y=(a[3]+(b[3]-a[3])*fraction)*20-1.28;
      for(let i=0;i<5;i++)box(i===0?spec.paint:steel,u+s*.713,y,-1.092+i*.391,.127,.748,.166,-s*.1);
      pipe(gold,[u+s*.51,y-.55,-2.731],[u+s*.51,y-.556,-.193],.075,6);
      // Flange sits on the engine nacelle, recessed below the leading lip.
      for(let j=0;j<8;j++){
        const angle=j*tau/8;
        hoop(j%2===0?spec.paint:steel,x,.14,-4.191,1.058,.146,.323,3,angle+.044,.691);
      }
      // A pair of swept splitters and an offset pitot on each intake.
      for(const sign of sides){
        const dx=sign*.678;
        pipe(steel,[x+dx,.103,-4.32],[x+dx*.49,.14,-5.24],.086,6,.037,false);
      }
      pipe(gold,[x+s*.85,.61,-4.013],[x+s*.84,.603,-5.679],.084,6,.019);
      // Profiled hinge and bolt pads follow the outer tapered wing.
      const stations=spec.stations;
      for(let i=2;i<stations.length;i++){
        const q=stations[i],p=stations[i-1];
        const edgeAt=(k,t,h=0)=>[s*k[0]*20,(k[3]+k[4]*h)*20,(k[1]+t*(k[2]-k[1]))*20];
        const A=edgeAt(p,.793,.46),B=edgeAt(q,.793,.46);
        pipe(steel,A,B,.084,7,.054);
        // Reinforced leading edge with a swept, chamfered ice guard.
        // Use the real chord rather than a rectangular patch at the tip.
        const seat=(u,h)=>{
          const rib=p.map((v,k)=>v+u*(q[k]-v));
          return edgeAt(rib,.067,h);
        };
        const l=seat(.12,.62),r=seat(.84,.62);
        pipe(i===2?edge:spec.paint,l,r,.103,6,.073,false);
        const F=edgeAt(p,.025,.254),G=edgeAt(q,.025,.254);
        pipe(i===3?spec.paint:steel,F,G,.062,7,.051,false);
        for(const t of [.13,.72]){
          const r=p.map((v,j)=>v+t*(q[j]-v));
          pipe(gold,edgeAt(r,.793,.18),edgeAt(r,.793,.631),.096,6,.075);
        }
      }
      const t=spec.stations.at(-1);
      const pos=[s*t[0]*20,t[3]*20,10*(t[1]+t[2])];
      const r=Math.min(.695,(t[2]-t[1])*6);
      pipe(steel,[pos[0],pos[1],pos[2]-r],[pos[0],pos[1],pos[2]+r],.149,10,.127);
      pipe(spec.paint,[pos[0],pos[1],pos[2]-r*.57],[pos[0],pos[1],pos[2]+r*.316],.175,10);
      if(type==='sniper'||type==='harrier'){
        deck(dark,s*1.039,1.091,-4.242,.636,.368,1.271,.48);
      }
    }
    if(eye)fit('Louvre',0,3.311,-1.729,1.61,1.3,1.59);
    else fit('Hub',0,-.164,6.779,.896,.915,1.428);
  });
}
