import * as T from 'three';
import { assembly } from '../refit/workshop.mjs';
import { machine } from '../refit/machining.mjs';

const dark=0x101a29,steel=0x42546a,pewter=0x8594a1,bone=0xe2dccb,
  glass=0x164c63,brass=0xce863d,rust=0xb84d2b,cyan=0x97eeff;
const lamp=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
lamp.userData.shared=true;
const tau=2*Math.PI;

function park(name,hull,lights,heightRatio,widthRatio=1){
  const root=new T.Group();
  root.name=name;
  lights.material=lamp;
  const station=new T.Group();
  station.add(hull,lights);
  root.add(station);
  // The holder is normalised by Props. Preserve the original footprint
  // and relative height used by its auto-fit collision tiers.
  const bounds=new T.Box3().setFromObject(station);
  const size=bounds.getSize(new T.Vector3());
  station.scale.x=size.z*widthRatio/size.x;
  station.scale.y=size.z*heightRatio/size.y;
  station.position.y=-bounds.min.y*station.scale.y;
  return root;
}

// The hub is modelled around local Z. Each balcony sector has a glazed
// inner wall, a deep sill, slotted screen and overlapping storm shutters.
export function observatory(){
  const hull=machine('Rim observatory shell',({hoop,box,pipe,pin})=>{
    pin(dark,0,0,0,8.61,2.1,48);
    hoop(steel,0,0,1.46,9.07,3.6,1.41,64);
    hoop(pewter,0,0,2.11,10.55,1.31,.38,64);
    hoop(dark,0,0,3.14,9.18,3.54,1.84,64);
    hoop(glass,0,0,3.31,10.94,.23,1.11,64);
    hoop(steel,0,0,4.09,8.44,4.77,.49,64);
    hoop(pewter,0,0,4.22,6.81,1.62,.67,64);
    hoop(brass,0,0,4.57,7.63,.12,.16,64);
    // A sunken landing pad with three concentric inlaid guide marks.
    pin(steel,0,0,2.01,6.47,.56,48);
    hoop(bone,0,0,2.57,4.93,.23,.041,40);
    hoop(brass,0,0,2.584,4.44,.11,.052,40);
    hoop(dark,0,0,2.61,3.38,.14,.04,40);
    for(const s of [-1,1])box(bone,s*1.21,0,2.62,.48,3.93,.061);
    box(bone,0,0,2.62,2.41,.51,.061);
    for(let i=0;i<20;i++){
      const a=i*tau/20,b=(i+1)*tau/20;
      const at=(r,z,t=a)=>[r*Math.cos(t),r*Math.sin(t),z];
      const plate=(c,r,z,w,h,d,t=a)=>box(c,...at(r,z,t),w,h,d,t);
      hoop(i%5===0?rust:i%2?pewter:bone,0,0,4.48,9.43,3.28,.47,4,a+.009,b-a-.018);
      plate(dark,10.15,4.74,1.42,1.53,.16,a+.145);
      for(let j=0;j<5;j++)plate(steel,9.63+j*.245,4.86,.095,1.36,.115,a+.145);
      plate(steel,11.17,3.19,.51,.42,2.08);
      plate(i%5?pewter:rust,11.27,3.32,.54,.32,1.71);
      plate(dark,11.05,3.14,.27,.12,1.45,a+.15);
      plate(steel,9.94,.65,2.39,.91,1.3);
      pipe(pewter,at(8.51,.47,a-.097),at(11.45,2.19),.16,5);
      pipe(steel,at(8.51,.47,a+.097),at(11.45,2.19),.16,5);
      if(i%5===0){
        plate(dark,8.57,5.01,1.9,1.31,.68);
        pin(bone,...at(8.42,5.16),.24,1.41);
        pin(steel,...at(8.42,6.56),.106,.89);
      }
    }
  });
  const lights=machine('Rim observatory glazing',({hoop,pin})=>{
    for(let i=0;i<20;i++){
      const a=i*tau/20;
      for(let j=0;j<3;j++){
        hoop((j+i)%7?0x48a5bc:0xffb956,0,0,3.43,11.09,.074,.41,3,a+j*.089+.031,.06);
      }
      hoop(i%5?cyan:0xffb139,0,0,4.65,6.15,.19,.17,2,a+.12,.056);
      if(i%5===0)pin(0xff7937,8.42*Math.cos(a),8.42*Math.sin(a),7.42,.171,.21);
    }
  });
  hull.rotation.x=lights.rotation.x=-Math.PI/2;
  return park('Landing apron and observation gallery',hull,lights,3.06/10.23);
}

export function surveyCraft(miner){
  const paint=miner?0xd59339:0x50979e;
  const key=miner?'Core sampler':'Survey cutter';
  const hull=assembly(key,paint,pewter,({deck,box,hoop,pipe,pin,fit,skin,cover})=>{
    deck(dark,0,2.53,0,9.1,2.54,15);
    deck(paint,0,3.74,.76,8.36,2.4,14.26);
    deck(steel,0,4.93,3.4,6.7,1.13,7.9);
    deck(glass,0,5.7,3.24,5.94,1.68,6.44,.27,.66);
    deck(bone,0,6.56,2.76,4.63,.29,4.33);
    for(const s of [-1,1]){
      const x=miner?5.59:6.61;
      if(miner){
        // Enclosed drill transmission and the cable reel above each track.
        deck(steel,x*s,4.91,-.71,3.11,1.88,8.47);
        deck(paint,x*s,5.91,-.63,3.14,.86,7.61);
        for(let k=0;k<4;k++)deck(dark,x*s,6.34,-3.48+k*1.72,3.36,.26,.27);
        for(let k=0;k<3;k++)hoop(brass,x*s,4.79,3.12+k*.45,1.01,.24,.35,14);
        pipe(steel,[x*s,4.79,2.91],[x*s,4.79,4.36],.89,12);
      }else{
        // Outboard sensor awnings taper to a swept tail.
        deck(steel,x*s,3.06,-3.74,2.66,1.94,10.6);
        const fin=(t,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[
          s*(7.22+t*.79)+a*d,4.21+t*2.67,-5.85-1.88*t+b*(2.32-1.38*t)]);
        const rows=[fin(0,.66),fin(.19,.4),fin(.77,.26),fin(.89,.21),fin(1,.19)];
        for(let j=1;j<rows.length;j++)skin(rows[j-1],rows[j],[dark,bone,paint,rust,pewter][j]);
        cover(rows[4],bone);
      }
      deck(steel,x*s,2.41,-1,3.94,3.36,11.56);
      deck(paint,x*s,3.34,-1,3.99,1.86,9.4);
      deck(bone,x*s,4.24,-1.23,3.3,.51,7.24);
      deck(dark,s*3.17,.36,.39,1.38,.72,11.83);
      for(const z of [-3.66,4.7])pipe(pewter,[s*3.17,.61,z],[s*2.17,2.13,z],.34,7);
      pipe(pewter,[s*1.68,6.45,4.74],[s*2.58,5.11,5.87],.11,6);
      for(let k=0;k<6;k++){
        deck(k%2?dark:steel,s*x,4.47,-4.17+.52*k,2.43,.21,.4);
        box(steel,s*(x+1.91),2.62,-3.29+k*1.34,.29,1.56,.69);
      }
      for(const dir of [-1,1]){
        const z=dir>0?4.21:-6.23;
        pipe(dark,[x*s,2.59,z],[x*s,2.59,z+dir*1.71],1.47,15,1.23);
        hoop(pewter,x*s,2.59,z+dir*1.69,1.15,.27,.41,18);
        hoop(brass,x*s,2.59,z+dir*1.91,.88,.149,.099,18);
      }
      if(miner){
        // Narrow coring arms extend below the glazing on either side.
        pipe(steel,[s*2.64,2.67,5.54],[s*2.64,2.67,10.68],.96,12,.77);
        for(let k=0;k<4;k++)hoop(k%2?brass:dark,s*2.64,2.67,8.45+.52*k,.91,.21,.29,14);
        pipe(pewter,[s*2.64,2.67,10.65],[s*2.64,2.67,12.12],.97,10,.08);
      }else{
        fit('Manifold',s*4.14,3.85,-1.43,.87,.69,1.21);
        pin(bone,s*1.96,2.54,7.19,.74,1.31,14);
      }
    }
    deck(dark,0,4.63,-3.56,5.9,1.43,5.61);
    for(let j=0;j<6;j++)deck(j%3?steel:rust,0,5.44,-5.61+j*.69,4.91,.42,.52);
  });
  const lights=machine(key+' strobes',({pin,hoop})=>{
    for(const s of [-1,1]){
      const x=s*(miner?5.59:6.61);
      hoop(cyan,x,2.59,6.19,.72,.11,.1,14);
      hoop(0xff9331,x,2.59,-8.18,.76,.13,.1,14);
      pin(cyan,s*1.44,3.47,7.8,.28,.21);
    }
  });
  return park(key+' berth',hull,lights,miner?.7/2.6:.8/2.1,miner?1.8/2.6:2/2.1);
}
