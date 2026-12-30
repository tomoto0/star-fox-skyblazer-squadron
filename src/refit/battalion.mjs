import * as T from 'three';
import { assembly, liftRotor } from './workshop.mjs';
import { perimeter, radarDish, scanBar } from '../world/relay.mjs';

const ink=0x101b2b,iron=0x283544,steel=0x566d80,silver=0xb1c3ca,brass=0xc78337;
const tau=Math.PI*2,sides=[-1,1];

// Dimensions are relative to the existing scroll anchors. Only the upper
// works slew. In particular, the chassis never turns as part of aiming.
const vehicles={
  hovertank:  {paint:0xd48039,hull:0x758990,pivot:4.38,spacing:1.83,reach:7.76},
  quadtank:   {paint:0xda5035,hull:0x897361,pivot:5.42,spacing:2.37,reach:8.57},
  cannon:     {paint:0xe6a440,hull:0x5f7768,pivot:5.03,spacing:0,reach:8.66},
  shorecannon:{paint:0xcc3e25,hull:0x7a929e,pivot:5.15,spacing:0,reach:8.04},
  trilobite:  {paint:0xb94367,hull:0x645672,pivot:5.7,spacing:2.62,reach:7.32},
  launcher:   {paint:0xe9b34c,hull:0x607a69,pivot:5.67,spacing:2.24,reach:3.52},
  aabattery:  {paint:0xdc6236,hull:0x687b8c,pivot:10.31,spacing:2.85,reach:9.2}
};

function crawler(m,paint,hull){
  const {pipe,fit,deck}=m;
  for(const s of sides){
    const x=s*4.58;
    // Continuous belt, recessed road wheels and separate tread shoes.
    pipe(ink,[x,1.21,-4.11],[x,1.21,4.11],1.14,8);
    deck(ink,x,1.38,0,2.45,2.59,10.96,.24);
    for(let j=-2;j<=2;j++){
      fit('Hub',s*5.72,1.36,j*2.033,1.085,1.085,.77,0,s*Math.PI/2);
      if(j===2)continue;
      pipe(steel,[s*5.89,2.39,j*2.03+.86],[s*5.89,1.08,j*2.03+.17],.126,7);
    }
    for(const k of sides){
      const z=k*4.14;
      for(let j=-4;j<=4;j++){
        const a=j*Math.PI/9;
        fit('Tread',x,1.41+1.26*Math.sin(a),z+k*1.33*Math.cos(a),1.26,.792,k*1.18,-k*a);
      }
    }
    deck(hull,x,2.84,0,3.25,.78,12.53,.18);
    // Spare track shoes strapped onto the forward mudguards.
    fit('Track return',x,3.194,3.742,1.278,1.969,1.21,-Math.PI/2);
    for(const z of [2.736,4.742]){
      deck(steel,x,3.467,z,2.617,.141,.203,.15);
      for(const d of sides)pipe(iron,[x+d*1.249,3.464,z],[x+d*1.411,3.034,z],.083,6);
    }
    for(let j=-2;j<=2;j++){
      const z=j*2.14;
      deck(iron,s*5.82,2.55,z,.56,1.49,2.05,.24);
      fit('Skirt',s*6.074,2.55,z,1.054,1.101,1,0,s*Math.PI/2);
      for(const d of sides)pipe(silver,[s*6.05,2.81,z+d*.62],[s*6.17,2.81,z+d*.62],.108,6);
    }
  }
}

function walkers(m,paint,hull,six){
  const {deck,pipe,fit,box,drum}=m;
  for(const s of sides)for(const k of (six?[-1,0,1]:sides)){
    const z=k*(six?4.96:4.43),x=s*(k===0?8.51:7.46);
    const y=six?1.04:-.56;
    const hip=[s*3.58,2.77,z*.51],knee=[x,3.9,z],ankle=[x+s*1.21,y,z*1.27];
    pipe(iron,hip,knee,1.4,8,1.03);
    pipe(hull,knee,ankle,1.22,8,.688);
    deck(hull,x,4.27,z,3.7,1.49,3.32,.48);
    deck(paint,x,5.01,z,2.34,.247,2.48,.53);
    const reach=k===0?1:k;
    fit('Damping shoe',x,4.176,z+reach*1.556,1.094,.792,reach*1.24);
    drum(iron,x,5.166,z,.754,.172,12);
    drum(steel,x,5.255,z,.563,.18,10);
    for(const d of sides){
      drum(silver,x+d*.95,5.093,z,.115,.18,6);
      pipe(iron,[x+d*.98,4.76,z-.726],[x+d*.98,4.76,z+.726],.119,7);
    }
    fit('Hub',x+s*1.069,3.75,z,1.027,1.027,1,0,s*Math.PI/2);
    for(const d of sides){
      const lug=[s*4.21,3.36,z*.52+d*.92];
      const shaft=[x-s*1.14,4.03,z+d*.82];
      pipe(steel,lug,shaft,.317,8,.217);
      pipe(silver,shaft,[x,4.32,z+d*.76],.154,8);
      pipe(brass,[x-s*.67,3.41,z+d*.93],[x+s*.78,y+.167,z*1.27+d*.6],.142,7);
    }
    // Align the shin guard with the sloping link in the YZ plane.
    // The contact pad and the ankle pin retain the original footprint.
    const [u,v,w]=ankle;
    const slope=Math.atan2(z-w,3.9-v);
    const length=Math.hypot(z-w,3.9-v);
    fit('Greave',x+s*1.483,.5*(3.9+v),.5*(z+w),1.18,.404*length,1,slope,s*Math.PI/2);
    deck(iron,u,v-.39,w,3.14,1.32,3.53,.46);
    deck(hull,u,v+.34,w,2.62,.87,2.7,.31);
    drum(steel,u,v+.75,w,.882,.41,10);
    for(const d of sides)box(iron,u+d*1.169,v-.061,w,.291,.653,1.669);
    for(const j of sides)box(steel,u+j*.71,v-.48,w+1.36,.86,.82,1.72);
  }
}

function skids(m,paint,hull){
  const {deck,fit,box,pipe}=m;
  for(const s of sides){
    const x=s*5.86;
    deck(iron,x,.56,0,4.22,2.22,13.88,.31);
    deck(hull,x,1.65,-.28,4.43,1.35,13.69,.32,.73);
    deck(paint,x,2.343,0,2.34,.273,4.52,.32);
    for(const d of sides){
      const z=d*4.03;
      fit('Duct',x,2.812,z,1.83,1.83,1.4,-Math.PI*.5);
      pipe(ink,[x,.04,z],[x,-.734,z],1.39,16,1.12);
      for(let i=-1;i<=1;i++){
        box(steel,x+s*1.963,1.01,z+i*.69,.38,1.32,.34,-s*.15);
      }
    }
    fit('Louvre',x,2.55,0,2.07,.98,1.87);
    for(let i=-2;i<=2;i++)
      fit('Skirt',x+s*1.975,1.32,i*2.11,1.07,1.39,1.22,0,s*Math.PI/2);
    fit('Stereo',x,1.019,6.757,1.35,.86,.75);
    fit('Damping shoe',x,1.431,-6.76,1.571,.906,-1.146);
    for(let i=-1;i<=1;i++)deck(i?steel:brass,x+s*2.07,.527,i*.82,.65,.83,.65,.18);
  }
}

function foundation(m,paint,hull,aa){
  const {drum,box,pipe,cable,fit}=m;
  const top=aa?7.18:2.78;
  if(aa){
    drum(iron,0,1.63,0,10.51,3.26,24,8.8);
    drum(hull,0,4.53,0,8.73,2.96,24,7.35);
    drum(steel,0,6.52,0,7.71,1.32,24,6.52);
  }else{
    drum(iron,0,.92,0,7.55,1.84,32,6.41);
    drum(hull,0,2.18,0,6.35,.83,32,5.91);
    drum(steel,0,top-.267,0,5.98,.53,32);
  }
  for(let i=0;i<16;i++){
    const a=i*tau/16,dx=Math.cos(a),dz=Math.sin(a);
    const y=aa?6.5:1.13,r=aa?7.08:6.7;
    // The AA variant's outer wall already encloses these recesses.
    if(!aa && i%4===1)fit('Capacitor bay',dx*7.43,1.16,dz*7.43,1.34,1.03,1.59,0,Math.PI/2-a);
    if(i%2===0)fit('Abutment',dx*(aa?8.81:6.91),aa?3.4:1.29,dz*(aa?8.81:6.91),
      aa?2.42:1.74,aa?2.99:1.26,aa?2.19:1.59,0,Math.PI/2-a);
    box(i%4?hull:paint,r*dx,y,r*dz,1.32,aa?1.28:2,1.73);
    pipe(steel,[r*dx,y+.46,r*dz],[(r-.84)*dx,top+.15,(r-.84)*dz],.26,7);
    drum(brass,(r-1.04)*dx,top,(r-1.04)*dz,.198,.57,6);
    if(i%2===0){
      const path=[];
      for(let j=0;j<=4;j++){
        const t=a+j*.184;
        path.push([(r-.25)*Math.cos(t),top+.881,(r-.25)*Math.sin(t)]);
      }
      for(const j of [0,4])pipe(iron,[path[j][0],top-.714,path[j][2]],path[j],.084,6);
      cable(silver,path,.071,6);
    }
  }
}

function hullMesh(type,spec){
  const {paint,hull,pivot}=spec;
  const aa=type==='aabattery',fort=type==='shorecannon'||aa,launcher=type==='launcher';
  return assembly(type+' running gear',paint,hull,m=>{
    const {drum,deck,box,fit,pipe,cable,hoop}=m;
    if(fort)foundation(m,paint,hull,aa);
    else{
      if(type==='hovertank')skids(m,paint,hull);
      else if(type==='cannon')crawler(m,paint,hull);
      else if(launcher)foundation(m,paint,hull,false);
      else walkers(m,paint,hull,type==='trilobite');
      const y=pivot-3.18;
      fit('Bogie',0,y+.317,6.252,1.694,1.151,.997);
      deck(iron,0,y,0,9.14,2.39,12.04,.39,.8);
      deck(hull,0,y+.97,0,9.65,1.446,12.87,.36);
      deck(paint,0,y+1.652,4.77,5.74,.351,2.28,.54);
      deck(iron,0,y+1.84,4.736,2.86,.295,1.538,.23);
      for(let j=-2;j<=2;j++)box(steel,j*.487,y+1.986,4.743,.236,.138,1.144);
      for(const s of sides){
        fit('Glacis',s*3.178,y+1.61,4.343,s*1.186,1.458,1.243,-Math.PI/2);
        pipe(steel,[s*2.48,y+1.721,3.785],[s*2.31,y+1.823,5.249],.11,7);
        hoop(brass,s*1.276,y+.322,6.213,.374,.137,.206,12);
        box(steel,s*1.276,y+.547,6.012,.472,.262,.68);
        deck(iron,s*2.27,y+.72,6.224,1.152,.704,.681,.28);
        box(silver,s*2.27,y+.82,6.537,.828,.148,.073);
        fit('Louvre',s*2.15,y+1.715,-4.697,2.08,1.12,1.26);
        box(ink,s*2.897,y+.767,5.876,1.78,.67,.89);
        for(let j=0;j<3;j++)box(j===2?brass:silver,s*(2.49+.46*j),y+.79,6.33,.312,.254,.076);
        cable(brass,[[s*3.36,y+1.18,-4.8],[s*3.11,y+1.63,-5.85],[s*2.86,y+.816,-6.396],[s*.967,y+.681,-6.35],[s*.81,y+.139,-5.421]],.126,6);
        pipe(iron,[s*3.192,y+1.32,-4.3],[s*3.604,y+1.829,-5.53],.304,8);
      }
    }
    drum(iron,0,pivot-2.24,0,4.37,1.82,32,3.885);
    drum(paint,0,pivot-1.65,0,4.04,.284,32);
    drum(steel,0,pivot-1.39,0,3.85,.32,32);
    fit('Traverse',0,pivot-1.255,0,3.979,3.979,1.347,-Math.PI/2);
    if(aa)fit('Bogie',0,4.1,8.161,2.19,2.341,1.355);
  });
}

function housing(type,{paint,hull,spacing}){
  const width=spacing+.96;
  return assembly(type+' turret',paint,hull,({deck,fit,box,pipe,drum})=>{
    deck(iron,0,-.546,-.534,2*width+1.47,1.51,6.47,.41);
    deck(hull,0,.072,-1.18,2*width+1.45,2.4,5.77,.39,.78);
    deck(paint,0,1.14,-1.261,2*width+.37,.362,4.46,.29);
    box(ink,0,.145,-4.046,width*1.38,1.307,.642);
    for(let k=-3;k<=3;k++)box(steel,k*width*.169,.126,-4.36,.122,.918,.122);
    for(const s of sides){
      for(let j=0;j<3;j++){
        const x=s*(width-.38);
        pipe(j===2?brass:iron,[x,.48,-2.86+j*.421],[x+s*.79,1.083,-3.332+j*.421],.173,8);
      }
      if(spacing>1)deck(silver,s*width*.62,1.33,-.913,.587,.142,2.604,.28);
    }
    drum(ink,0,1.389,-1.873,1.137,.447,16);
    for(const s of sides){
      // These cheek plates travel with the yaw saddle, never with recoil.
      fit('Skirt',s*(width+.933),.088,-1.884,1.228,1.86,.869,0,s*Math.PI/2);
    }
    drum(silver,0,1.647,-1.873,.856,.166,16);
    if(type!=='aabattery')fit('Azimuth gear',0,1.713,-1.873,1.044,1.044,1.036,-Math.PI/2);
    for(const s of sides){
      const x=s*(width+.46);
      fit('Hub',x,0,.324,1.133,1.133,.95,0,s*Math.PI/2);
      deck(hull,x,.017,-1.923,1.034,2.767,2.618,.37);
      fit('Louvre',x,1.363,-1.877,.865,.68,1.062);
      pipe(steel,[x+s*.172,.924,-3],[s*width,.907,-3.984],.125,6);
      for(let j=0;j<3;j++)box(j===2?paint:steel,s*(width+.17),.65-j*.496,-3.199,.811,.214,.18);
    }
    if(type==='aabattery'){
      // Rear saddle is on the yaw bearing. The mast stays vertical as
      // the gun elevates and the dish can scan independently of both.
      deck(steel,0,.187,-3.72,3.3,2.43,3.6,.4);
      drum(ink,0,1.34,-4.277,1.12,.785);
    }else{
      const x=width*.675;
      pipe(iron,[x,1.05,-2.062],[x,3.394,-2.142],.085,6,.021);
      pipe(brass,[x,1.07,-2.062],[x,1.841,-2.083],.15,7,.096);
    }
  });
}

function cluster(type,spec){
  if(type==='launcher'){
    const tubes=[];
    for(const s of sides)for(let j=0;j<4;j++)tubes.push([s*(spec.spacing+(j%2-.5)*1.547),j<2?-.696:.796]);
    return tubes;
  }
  if(type==='trilobite')return [[-spec.spacing,0],[spec.spacing,0],[0,.784]];
  return spec.spacing?sides.map(s=>[s*spec.spacing,0]):[[0,0]];
}

function armament(type,{paint,hull,reach,spacing},centres){
  const rack=type==='launcher',size=spacing===0?1.51:1;
  const y=spacing===0?1.615:1.16;
  const cradle=assembly(type+' breech',paint,hull,({deck,box,fit,pipe})=>{
    deck(iron,0,0,.98,spacing*2+2.3,2.19,2.73,.28);
    if(rack){
      for(const s of sides){
        const x=s*spacing;
        deck(hull,x,.133,.47,3.54,3.79,5.53,.18);
        box(ink,x,.066,3.038,3.42,3.167,.324);
        for(const z of [-1.06,1.9])deck(paint,x,.135,z,3.7,3.94,.388,.13);
        fit('Louvre',x,2.055,.358,2.15,.94,1.51);
      }
      for(const [x,v] of centres)fit('Dog',x,v,3.196,1.068,1.068,1.84);
    }else{
      for(const [x,v] of centres){
        fit('Mantlet',x,v,2.519,size,size,1.55);
        for(const s of sides)pipe(steel,[x+s*size*.779,v,2.57],[x+s*size*.641,v,3.86],.135,7);
      }
    }
    const sensorX=type==='trilobite'?1.345:0;
    deck(steel,sensorX,y,1.792,1.89,.708,1.563,.288);
    fit('Rangefinder',sensorX,y+.362,2.478,1.028,.866,1.071);
  });
  const barrels=assembly(type+' slides',paint,hull,({pipe,fit})=>{
    for(const [x,v] of centres){
      const tube=(c,start,end,r,R=r)=>pipe(c,[x,v,start],[x,v,end],r,16,R);
      if(rack){
        tube(ink,2.841,3.453,.492);
        tube(paint,3.45,reach+.045,.392,.244);
        continue;
      }
      const end=reach-.46*size;
      tube(iron,1.47,end-.42,.53*size,.39*size);
      tube(steel,2.649,3.731,.587*size,.616*size);
      const length=(end-4.13)*.5;
      fit('Jacket',x,v,3.704+length,size,size,length);
      fit('Recoil guide',x,v,3.704+length,size,size,length);
      tube(hull,4.774,end-.65,.507*size,.437*size);
      fit('Muzzle',x,v,end,size);
    }
  });
  const lenses=assembly(type+' signals',paint,hull,({pin,hoop})=>{
    for(const [x,v] of centres){
      if(rack)pin(0xff971c,x,v,reach+.012,.209,.106);
      else hoop(0xff8426,x,v,reach-.248*size,.548*size,.055,.112,16);
    }
  });
  // Each firing unit owns its brightness, even when its geometry is shared.
  lenses.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  return {cradle,barrels,lenses};
}

export function platform(type){
  const spec=vehicles[type],centres=cluster(type,spec);
  const unit=new T.Group(),yaw=new T.Group(),elevation=new T.Group(),slide=new T.Group();
  unit.name=type+' • ground unit';
  yaw.name='Turntable';elevation.name='Elevation';slide.name='Recoil';
  yaw.position.y=spec.pivot;
  unit.add(hullMesh(type,spec),yaw);
  yaw.add(housing(type,spec),elevation);
  if(type==='hovertank'){
    for(const s of sides)for(const d of sides)unit.add(liftRotor(s*5.86,2.812,d*4.03,1.83,1.4));
  }
  const {cradle,barrels,lenses}=armament(type,spec,centres);
  elevation.add(cradle,slide);
  slide.add(barrels,lenses);
  if(type==='aabattery'){
    unit.add(perimeter());
    const radar=new T.Group(),dish=radarDish();
    radar.name='combatRadar';radar.position.set(0,1.42,-4.277);
    const mast=assembly('Search mast',spec.paint,spec.hull,({drum,pipe})=>{
      drum(steel,0,2.04,0,.46,4.38,12,.32);
      for(const side of sides)pipe(iron,[side*.84,0,0],[side*.27,3.68,0],.154,7);
      for(const k of [0,1,3])drum(k===1?brass:iron,0,k+.18,0,.592,.249,12);
    });
    dish.position.y=4.28;dish.scale.setScalar(.889);
    radar.add(mast,dish);yaw.add(radar);
  }else if(type!=='launcher'){
    const radar=scanBar();radar.position.set(0,1.732,-1.873);yaw.add(radar);
  }
  const aim=new T.Vector3(),out=new T.Vector3();
  const ports=centres.map(([x,y])=>{
    const p=new T.Object3D();
    p.name='Muzzle';p.position.set(x,y,spec.reach+.146);slide.add(p);
    return p;
  });
  let next=0,kick=0;
  unit.userData.gunnery={
    track(dt,target,wind){
      // Aim in the banked vehicle's own coordinates, including its scale.
      unit.worldToLocal(aim.copy(target)).sub(yaw.position);
      const da=Math.atan2(aim.x,aim.z)-yaw.rotation.y;
      const pitch=-Math.atan2(aim.y,Math.hypot(aim.x,aim.z));
      const k=1-Math.exp(-dt*9.5);
      yaw.rotation.y+=Math.atan2(Math.sin(da),Math.cos(da))*k;
      elevation.rotation.x+=(T.MathUtils.clamp(pitch,-1.089,.109)-elevation.rotation.x)*k;
      kick=Math.max(0,kick-dt*5.37);
      slide.position.z=-(type==='launcher' ? .092 : .563)*kick*kick;
      lenses.material.color.setScalar(.74+wind*1.79+kick*2.57);
    },
    sight(){return ports[next].getWorldPosition(out);},
    recoil(){next=(next+1)%ports.length;kick=1;}
  };
  return unit;
}
